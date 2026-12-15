-- Week 4: each feature link keeps the facts that backed it (props.basis), so the app can show why the model
-- inferred it next to its confidence. A scan from an older function sends no basis and the key stays absent.
create or replace function public.apply_summaries(p_scan_id bigint, p_result jsonb) returns jsonb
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
      -- The first summary stays until the feature summary pass rewrites it with every service.
      summary    = case when n.summary = '{}' then excluded.summary else n.summary end,
      updated_at = now();
    get diagnostics n_features = row_count;

    delete from public.edges e where e.workspace_id = ws and e.src_id = self and e.kind = 'implements' and e.method = 'llm';
    insert into public.edges (workspace_id, src_id, dst_id, kind, confidence, method, props, last_scan_id)
      select ws, self, f.id, 'implements', x.confidence, 'llm', jsonb_strip_nulls(jsonb_build_object('repo_id', repo, 'basis', x.basis)), p_scan_id
      from jsonb_to_recordset(coalesce(p_result->'features', '[]')) as x(key text, confidence real, basis jsonb)
      join public.nodes f on f.workspace_id = ws and f.kind = 'feature' and f.key = x.key
    on conflict (workspace_id, src_id, dst_id, kind) do nothing;

    -- A feature is as sure as the service that shows it best. It can go down when a service changes.
    update public.nodes f set confidence = best.confidence
      from (select e.dst_id, max(e.confidence) as confidence from public.edges e
            where e.workspace_id = ws and e.kind = 'implements' group by e.dst_id) best
      where f.id = best.dst_id and f.kind = 'feature' and f.confidence <> best.confidence;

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
