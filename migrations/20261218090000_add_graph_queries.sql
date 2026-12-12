-- Week 2: queries for the ecosystem map (case 5) and the expert finder (case 3), and the
-- functions that store what Bedrock says about each service and business feature.

-- ---------------------------------------------------------------- case 5: shared database
-- Tables that two or more repos read or write. A table some service reaches without owning it
-- is "direct" (amber in the map); one whose owner is unknown is "no_owner" (blue).
create view public.shared_tables with (security_invoker = true) as
  select a.workspace_id, a.table_id, t.name,
         (array_agg(a.owner_repo) filter (where a.owner_repo is not null))[1] as owner_repo,
         count(distinct a.accessor_repo)::int as repos,
         count(distinct a.accessor_repo) filter (where a.access = 'writes')::int as writer_repos,
         count(distinct a.service_id) filter (where a.is_direct)::int as direct_services,
         count(distinct a.accessor_repo) filter (where a.is_direct and a.access = 'writes')::int as direct_writer_repos,
         case when bool_or(a.is_direct) then 'direct'
              when bool_or(a.is_direct is null) then 'no_owner'
              else 'shared' end as state
  from public.table_access a
  join public.nodes t on t.id = a.table_id
  group by a.workspace_id, a.table_id, t.name
  having count(distinct a.accessor_repo) >= 2;

-- ---------------------------------------------------------------- case 3: experts
-- Who knows a node. A repo is known through its service, a feature through the services that
-- implement it, and a domain through its features. Bots are already out of expertise.
create function public.experts(p_node_id uuid, p_limit int default 5)
  returns table (person_id uuid, name text, score real, commits int, reviews int,
                 last_at timestamptz, active boolean, via text[])
  language sql stable set search_path = ''
  as $$
    with recursive targets as (
      select p_node_id as node_id, 0 as hops
      union
      select case when e.kind = 'contains' then e.dst_id else e.src_id end, t.hops + 1
      from targets t
      join public.edges e
        on (e.kind = 'contains' and e.src_id = t.node_id)
        or (e.kind in ('implements', 'part_of') and e.dst_id = t.node_id)
      where t.hops < 2
    )
    select x.person_id, p.name, sum(x.score)::real, sum(x.commits)::int, sum(x.reviews)::int,
           max(x.last_at), bool_or(x.active),
           array_agg(distinct n.name order by n.name)
    from (select distinct node_id from targets) t
    join public.expertise x on x.node_id = t.node_id
    join public.nodes p on p.id = x.person_id
    join public.nodes n on n.id = x.node_id
    group by x.person_id, p.name
    order by sum(x.score) desc, sum(x.commits) desc, p.name
    limit least(greatest(p_limit, 1), 50)
  $$;
grant execute on function public.experts(uuid, int) to anon, authenticated;

-- ---------------------------------------------------------------- case 3: knowledge risk
-- Bus factor: how many people hold half of the (time-decayed) knowledge of a service or feature.
-- The main author is whoever made the most commits ever; when they stopped 180 days ago, the
-- knowledge is walking out of the door.
-- risk: high = one person holds it and the main author left, or nobody active knows it;
--       medium = one person holds it, or the main author left; low = otherwise.
create view public.knowledge_risk with (security_invoker = true) as
  with per_person as (
    select x.workspace_id, x.node_id, x.person_id, x.score, x.commits, x.active, x.last_at
    from public.expertise x
    union all
    select e.workspace_id, e.dst_id, x.person_id, sum(x.score), sum(x.commits)::int,
           bool_or(x.active), max(x.last_at)
    from public.edges e
    join public.expertise x on x.node_id = e.src_id
    where e.kind = 'implements'
    group by e.workspace_id, e.dst_id, x.person_id
  ), ranked as (
    select p.*,
           row_number() over (partition by p.node_id order by p.score desc, p.person_id) as rn,
           row_number() over (partition by p.node_id order by p.commits desc, p.last_at desc, p.person_id) as rn_all_time,
           sum(p.score) over (partition by p.node_id order by p.score desc, p.person_id rows unbounded preceding) as running,
           sum(p.score) over (partition by p.node_id) as total
    from per_person p
  ), summed as (
    select r.workspace_id, r.node_id,
           min(r.rn) filter (where r.running >= 0.5 * r.total)::int as bus_factor,
           (array_agg(r.person_id) filter (where r.rn = 1))[1] as top_person_id,
           (array_agg(r.person_id) filter (where r.rn_all_time = 1))[1] as main_person_id,
           bool_or(r.active) filter (where r.rn_all_time = 1) as main_active,
           bool_or(r.active) as anyone_active,
           count(*)::int as people,
           max(r.last_at) as last_activity
    from ranked r
    group by r.workspace_id, r.node_id
  )
  select s.workspace_id, s.node_id, n.kind, n.layer, n.name, s.bus_factor, s.top_person_id,
         s.main_person_id, s.main_active, s.anyone_active, s.people, s.last_activity,
         case when not s.anyone_active or (s.bus_factor = 1 and not s.main_active) then 'high'
              when s.bus_factor = 1 or not s.main_active then 'medium'
              else 'low' end as risk
  from summed s
  join public.nodes n on n.id = s.node_id;

grant select on public.shared_tables, public.knowledge_risk to anon, authenticated;

-- ---------------------------------------------------------------- summaries from Bedrock
-- Stores what the model said about one scanned repo: the summary of its service (or of the repo
-- when it has no code), the business features it implements and their domains.
-- Model edges have no repo_id, so the next rule scan of the repo leaves them alone. They go
-- away with their service, or when the next summary of that service replaces them.
create function public.apply_summaries(p_scan_id bigint, p_result jsonb) returns jsonb
  language plpgsql security invoker set search_path = ''
  as $$
  declare ws uuid; repo uuid; self uuid; n_features int;
  begin
    select s.workspace_id, s.repo_id into ws, repo from public.scans s where s.id = p_scan_id;
    if ws is null or repo is null then raise exception 'scan_not_found'; end if;
    perform pg_advisory_xact_lock(hashtextextended(ws::text, 1));

    select n.id into self from public.nodes n
      where n.workspace_id = ws and n.repo_id = repo
        and n.kind = p_result->'node'->>'kind' and n.key = p_result->'node'->>'key';
    if self is null then raise exception 'node_not_found'; end if;
    update public.nodes n set summary = coalesce(p_result->'summary', '{}'), updated_at = now() where n.id = self;

    insert into public.nodes as n (workspace_id, kind, key, name, confidence, props)
      select distinct on (x.domain_key) ws, 'domain', x.domain_key, x.domain, 0.7, '{"method": "llm"}'
      from jsonb_to_recordset(coalesce(p_result->'features', '[]')) as x(domain_key text, domain text)
      where x.domain_key is not null
    on conflict (workspace_id, kind, key) do nothing;

    insert into public.nodes as n (workspace_id, kind, key, name, summary, confidence, props)
      select ws, 'feature', x.key, x.name, coalesce(x.summary, '{}'), x.confidence, '{"method": "llm"}'
      from jsonb_to_recordset(coalesce(p_result->'features', '[]'))
        as x(key text, name text, summary jsonb, confidence real)
    on conflict (workspace_id, kind, key) do update set
      confidence = greatest(n.confidence, excluded.confidence),
      -- The first summary stays until the feature summary pass rewrites it with every service.
      summary    = case when n.summary = '{}' then excluded.summary else n.summary end,
      updated_at = now();
    get diagnostics n_features = row_count;

    delete from public.edges e where e.workspace_id = ws and e.src_id = self and e.kind = 'implements' and e.method = 'llm';
    insert into public.edges (workspace_id, src_id, dst_id, kind, confidence, method, props, last_scan_id)
      select ws, self, f.id, 'implements', x.confidence, 'llm', jsonb_build_object('repo_id', repo), p_scan_id
      from jsonb_to_recordset(coalesce(p_result->'features', '[]')) as x(key text, confidence real)
      join public.nodes f on f.workspace_id = ws and f.kind = 'feature' and f.key = x.key
    on conflict (workspace_id, src_id, dst_id, kind) do nothing;

    -- A feature belongs to one domain: the latest answer wins.
    delete from public.edges e using public.nodes f
      where e.workspace_id = ws and e.kind = 'part_of' and e.method = 'llm' and f.id = e.src_id
        and f.key in (select x.key from jsonb_to_recordset(coalesce(p_result->'features', '[]')) as x(key text, domain_key text)
                      where x.domain_key is not null);
    insert into public.edges (workspace_id, src_id, dst_id, kind, confidence, method, props, last_scan_id)
      select ws, f.id, d.id, 'part_of', 0.7, 'llm', '{}', p_scan_id
      from jsonb_to_recordset(coalesce(p_result->'features', '[]')) as x(key text, domain_key text)
      join public.nodes f on f.workspace_id = ws and f.kind = 'feature' and f.key = x.key
      join public.nodes d on d.workspace_id = ws and d.kind = 'domain' and d.key = x.domain_key
    on conflict (workspace_id, src_id, dst_id, kind) do nothing;

    -- Features no service implements any more, then domains left without features.
    delete from public.nodes n where n.workspace_id = ws and n.kind = 'feature'
      and not exists (select 1 from public.edges e where e.dst_id = n.id and e.kind = 'implements');
    delete from public.nodes n where n.workspace_id = ws and n.kind = 'domain'
      and not exists (select 1 from public.edges e where e.dst_id = n.id and e.kind = 'part_of');

    insert into public.model_usage (workspace_id, source, scan_id, model_id, input_tokens, output_tokens, cost_usd)
      select ws, 'scan', p_scan_id, p_result->'usage'->>'model_id',
             coalesce((p_result->'usage'->>'input_tokens')::int, 0),
             coalesce((p_result->'usage'->>'output_tokens')::int, 0),
             coalesce((p_result->'usage'->>'cost_usd')::numeric, 0)
      where p_result->'usage' is not null;
    return jsonb_build_object('features', n_features);
  end $$;
revoke execute on function public.apply_summaries(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.apply_summaries(bigint, jsonb) to service_role;

-- Rewrites the summary of features from every service that implements them.
-- p_result: {"features": [{"key": "feature:checkout", "summary": {"en": "...", "es": "..."}}], "usage": {...}}
create function public.apply_feature_summaries(p_scan_id bigint, p_result jsonb) returns int
  language plpgsql security invoker set search_path = ''
  as $$
  declare ws uuid; n int;
  begin
    select s.workspace_id into ws from public.scans s where s.id = p_scan_id;
    if ws is null then raise exception 'scan_not_found'; end if;
    update public.nodes n set summary = x.summary, updated_at = now()
      from jsonb_to_recordset(coalesce(p_result->'features', '[]')) as x(key text, summary jsonb)
      where n.workspace_id = ws and n.kind = 'feature' and n.key = x.key;
    get diagnostics n = row_count;
    insert into public.model_usage (workspace_id, source, scan_id, model_id, input_tokens, output_tokens, cost_usd)
      select ws, 'scan', p_scan_id, p_result->'usage'->>'model_id',
             coalesce((p_result->'usage'->>'input_tokens')::int, 0),
             coalesce((p_result->'usage'->>'output_tokens')::int, 0),
             coalesce((p_result->'usage'->>'cost_usd')::numeric, 0)
      where p_result->'usage' is not null;
    return n;
  end $$;
revoke execute on function public.apply_feature_summaries(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.apply_feature_summaries(bigint, jsonb) to service_role;

-- What a workspace may still spend on Bedrock this month, under its own cap and the app's cap.
create function public.model_budget_left(p_workspace_id uuid, p_global_cap numeric) returns numeric
  language sql stable security invoker set search_path = ''
  as $$
    select least(
      w.monthly_budget_usd - coalesce((select sum(u.cost_usd) from public.model_usage u
        where u.workspace_id = w.id and u.created_at >= date_trunc('month', now())), 0),
      p_global_cap - coalesce((select sum(u.cost_usd) from public.model_usage u
        where u.created_at >= date_trunc('month', now())), 0))
    from public.workspaces w where w.id = p_workspace_id
  $$;
revoke execute on function public.model_budget_left(uuid, numeric) from public, anon, authenticated;
grant execute on function public.model_budget_left(uuid, numeric) to service_role;
