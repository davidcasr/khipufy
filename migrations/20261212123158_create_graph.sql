-- Khipufy graph: 3 layers (system, product, people), multi-tenant with RLS, pgvector for chat.
-- Clients only READ the graph. The scan Lambda writes with the service_role client.

create extension if not exists "vector" with schema extensions cascade;
create schema if not exists private;             -- not served by the data API

-- ---------------------------------------------------------------- tenancy
create table public.workspaces (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (char_length(btrim(name)) between 2 and 80),
  slug               text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  answer_locale      text not null default 'en' check (answer_locale in ('en', 'es')),
  is_demo            boolean not null default false,       -- the live demo: readable by anon
  max_repos          int not null default 5,               -- new-account limits
  max_scans_per_repo_day int not null default 1,
  monthly_budget_usd numeric(8,2) not null default 5.00,   -- Bedrock cap per workspace
  created_by         text default auth.uid() references auth."user"(id) on delete set null,
  created_at         timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      text not null references auth."user"(id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

-- Membership lookups live in private, security definer (avoids policy recursion).
create function private.readable_workspace_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$
    select m.workspace_id from public.workspace_members m where m.user_id = (select auth.uid())
    union
    select w.id from public.workspaces w where w.is_demo
  $$;

create function private.owned_workspace_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$
    select m.workspace_id from public.workspace_members m
    where m.user_id = (select auth.uid()) and m.role = 'owner'
  $$;

grant usage on schema private to anon, authenticated;
grant execute on function private.readable_workspace_ids() to anon, authenticated;
grant execute on function private.owned_workspace_ids() to authenticated;

-- ---------------------------------------------------------------- repos and scans
create table public.repos (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces(id) on delete cascade,
  provider         text not null default 'github' check (provider in ('github')),
  full_name        text not null                        -- 'khipufy-demo/accounting'
                   check (full_name ~ '^[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}$'),
  default_branch   text not null default 'main' check (char_length(default_branch) between 1 and 255),
  last_scanned_sha text,
  last_scan_at     timestamptz,
  status           text not null default 'pending'
                   check (status in ('pending', 'scanning', 'ready', 'failed')),
  created_at       timestamptz not null default now(),
  unique (workspace_id, full_name)
);

create table public.scans (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  -- Kept when the repo is removed: re-adding a repo must not reset the daily scan limit.
  repo_id      uuid references public.repos(id) on delete set null,
  status       text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  progress     smallint not null default 0 check (progress between 0 and 100),
  commit_sha   text,
  error        text,
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index scans_repo_day_idx on public.scans (repo_id, created_at);
create index scans_workspace_day_idx on public.scans (workspace_id, created_at);

-- Every Bedrock call (scan summaries, chat answers, embeddings) leaves a row here.
create table public.model_usage (
  id            bigint generated always as identity primary key,
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  source        text not null check (source in ('scan', 'chat', 'embedding')),
  scan_id       bigint references public.scans(id) on delete set null,
  model_id      text not null,
  input_tokens  int not null default 0,
  output_tokens int not null default 0,
  cost_usd      numeric(10,5) not null default 0 check (cost_usd >= 0),
  created_at    timestamptz not null default now()
);
create index model_usage_month_idx on public.model_usage (workspace_id, created_at);

-- ---------------------------------------------------------------- graph: nodes
create table public.nodes (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind         text not null check (kind in (
                 'repo', 'service', 'endpoint', 'database', 'table', 'topic', 'external',  -- system
                 'domain', 'feature',                                                      -- product
                 'person')),                                                               -- people
  layer        text generated always as (
                 case when kind in ('domain', 'feature') then 'product'
                      when kind = 'person' then 'people'
                      else 'system' end) stored,
  key          text not null,               -- stable natural key: 'table:accounting.orders'
  name         text not null,
  repo_id      uuid references public.repos(id) on delete cascade,  -- null for externals and people
  summary      jsonb not null default '{}', -- {"en": "...", "es": "..."}; product view uses {"en_plain": ...}
  props        jsonb not null default '{}', -- language, framework, http_method, is_bot, email_sha256...
  confidence   real not null default 1 check (confidence between 0 and 1),
  last_scan_id bigint references public.scans(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (workspace_id, kind, key),
  unique (workspace_id, id)                 -- target of the composite FKs below
);
create index nodes_ws_kind_idx on public.nodes (workspace_id, kind);
create index nodes_repo_idx on public.nodes (repo_id);

-- ---------------------------------------------------------------- graph: edges
create table public.edges (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  src_id       uuid not null,
  dst_id       uuid not null,
  kind         text not null check (kind in (
                 'contains',              -- repo>service, service>endpoint, database>table
                 'calls',                 -- service>endpoint|service (HTTP, gRPC)
                 'publishes', 'consumes', -- service>topic, service>topic
                 'reads', 'writes',       -- service>table
                 'owns',                  -- service>table (migrations live in its repo)
                 'uses',                  -- service>external|database
                 'implements',            -- service|endpoint>feature
                 'part_of')),             -- feature>domain
  confidence   real not null check (confidence between 0 and 1),
  method       text not null check (method in ('rule', 'llm', 'manual')),
  repo_id      uuid references public.repos(id) on delete cascade,  -- repo where the evidence was found
  props        jsonb not null default '{}', -- {"via": "raw_sql" | "orm" | "api", "protocol": "grpc"}
  last_scan_id bigint references public.scans(id) on delete set null,
  created_at   timestamptz not null default now(),
  check (src_id <> dst_id),
  unique (workspace_id, src_id, dst_id, kind),
  foreign key (workspace_id, src_id) references public.nodes (workspace_id, id) on delete cascade,
  foreign key (workspace_id, dst_id) references public.nodes (workspace_id, id) on delete cascade
);
create index edges_dst_idx on public.edges (workspace_id, dst_id, kind);
create index edges_src_idx on public.edges (workspace_id, src_id, kind);
create index edges_repo_idx on public.edges (repo_id);

-- ---------------------------------------------------------------- evidence (file and line, never code)
create table public.evidence (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  edge_id      uuid references public.edges(id) on delete cascade,
  node_id      uuid references public.nodes(id) on delete cascade,
  repo_id      uuid not null references public.repos(id) on delete cascade,
  path         text not null,
  line_start   int not null check (line_start > 0),
  line_end     int not null,
  commit_sha   text not null,
  extractor    text not null,               -- 'sql', 'http-client', 'grpc', 'kafka', 'llm'
  detail       jsonb not null default '{}', -- {"op": "UPDATE"}; no source code is stored
  check (num_nonnulls(edge_id, node_id) = 1),
  check (line_end >= line_start)
);
create index evidence_edge_idx on public.evidence (edge_id);
create index evidence_node_idx on public.evidence (node_id);

-- ---------------------------------------------------------------- people layer: git stats
create table public.contributions (
  workspace_id  uuid not null,
  person_id     uuid not null,
  node_id       uuid not null,              -- service (or repo when no service is detected)
  commits       int not null default 0,
  reviews       int not null default 0,
  lines_changed int not null default 0,
  first_at      timestamptz not null,
  last_at       timestamptz not null,
  primary key (workspace_id, person_id, node_id),
  foreign key (workspace_id, person_id) references public.nodes (workspace_id, id) on delete cascade,
  foreign key (workspace_id, node_id)   references public.nodes (workspace_id, id) on delete cascade
);
create index contributions_node_idx on public.contributions (workspace_id, node_id);

-- ---------------------------------------------------------------- chat: embeddings of summaries
create table public.node_chunks (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null,
  node_id      uuid not null,
  lang         text not null check (lang in ('en', 'es')),
  content      text not null,               -- summary text, never source code
  embedding    extensions.vector(1024) not null,       -- Titan Text Embeddings V2 (1024 dims)
  model_id     text not null,
  foreign key (workspace_id, node_id) references public.nodes (workspace_id, id) on delete cascade
);
create index node_chunks_embedding_idx on public.node_chunks using hnsw (embedding extensions.vector_cosine_ops);
create index node_chunks_ws_idx on public.node_chunks (workspace_id);

-- ---------------------------------------------------------------- RLS: read your workspaces (+ demo)
alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;
alter table public.repos             enable row level security;
alter table public.scans             enable row level security;
alter table public.model_usage       enable row level security;
alter table public.nodes             enable row level security;
alter table public.edges             enable row level security;
alter table public.evidence          enable row level security;
alter table public.contributions     enable row level security;
alter table public.node_chunks       enable row level security;

create policy "workspaces_select" on public.workspaces for select to anon, authenticated
  using (id in (select private.readable_workspace_ids()));
create policy "workspaces_update_owner" on public.workspaces for update to authenticated
  using (id in (select private.owned_workspace_ids()))
  with check (id in (select private.owned_workspace_ids()));

create policy "members_select" on public.workspace_members for select to authenticated
  using (workspace_id in (select private.readable_workspace_ids()));

create policy "repos_select" on public.repos for select to anon, authenticated
  using (workspace_id in (select private.readable_workspace_ids()));
create policy "repos_insert_owner" on public.repos for insert to authenticated
  with check (workspace_id in (select private.owned_workspace_ids()));
create policy "repos_delete_owner" on public.repos for delete to authenticated
  using (workspace_id in (select private.owned_workspace_ids()));

create policy "scans_select"         on public.scans         for select to anon, authenticated
  using (workspace_id in (select private.readable_workspace_ids()));
create policy "model_usage_select"   on public.model_usage   for select to authenticated
  using (workspace_id in (select private.readable_workspace_ids()));
create policy "nodes_select"         on public.nodes         for select to anon, authenticated
  using (workspace_id in (select private.readable_workspace_ids()));
create policy "edges_select"         on public.edges         for select to anon, authenticated
  using (workspace_id in (select private.readable_workspace_ids()));
create policy "evidence_select"      on public.evidence      for select to anon, authenticated
  using (workspace_id in (select private.readable_workspace_ids()));
create policy "contributions_select" on public.contributions for select to anon, authenticated
  using (workspace_id in (select private.readable_workspace_ids()));
create policy "node_chunks_select"   on public.node_chunks   for select to anon, authenticated
  using (workspace_id in (select private.readable_workspace_ids()));

-- Grants: read-only graph. Owners can rename the workspace, never raise their own limits.
grant select on public.workspaces, public.repos, public.scans, public.nodes, public.edges,
  public.evidence, public.contributions, public.node_chunks to anon, authenticated;
grant select on public.workspace_members, public.model_usage to authenticated;
grant update (name, answer_locale) on public.workspaces to authenticated;
grant insert (workspace_id, full_name, default_branch), delete on public.repos to authenticated;

-- ---------------------------------------------------------------- limits
create function private.enforce_repo_limit() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
  declare lim int; n int;
  begin
    -- The row lock serializes concurrent inserts, so two requests cannot both pass the count.
    select w.max_repos into lim from public.workspaces w where w.id = new.workspace_id for update;
    select count(*) into n from public.repos r where r.workspace_id = new.workspace_id;
    if n >= lim then
      raise exception 'repo_limit_reached' using hint = lim::text;
    end if;
    return new;
  end $$;
create trigger repos_limit before insert on public.repos
  for each row execute function private.enforce_repo_limit();

-- Called by the app before invoking the scan Lambda: checks membership, daily limit and budget.
create function public.request_scan(p_repo_id uuid) returns bigint
  language plpgsql security definer set search_path = ''
  as $$
  declare
    ws uuid; lim int; repo_cap int; budget numeric; spent numeric;
    today int; ws_today int; new_id bigint;
  begin
    select r.workspace_id into ws from public.repos r where r.id = p_repo_id;
    if ws is null or ws not in (select private.owned_workspace_ids()) then
      raise exception 'not_allowed';
    end if;
    -- Locked so that concurrent requests cannot both pass the limits below.
    select w.max_scans_per_repo_day, w.max_repos, w.monthly_budget_usd into lim, repo_cap, budget
      from public.workspaces w where w.id = ws for update;
    -- A scan runs for 15 minutes at most: an older unfinished one died, and a failed scan does not count.
    update public.scans s set status = 'failed', error = 'timed_out', finished_at = now()
      where s.repo_id = p_repo_id and s.status in ('queued', 'running')
        and s.created_at < now() - interval '20 minutes';
    select count(*) into today from public.scans s
      where s.repo_id = p_repo_id and s.created_at > now() - interval '1 day' and s.status <> 'failed';
    select count(*) into ws_today from public.scans s
      where s.workspace_id = ws and s.created_at > now() - interval '1 day' and s.status <> 'failed';
    if today >= lim or ws_today >= lim * repo_cap then raise exception 'scan_limit_reached'; end if;
    select coalesce(sum(u.cost_usd), 0) into spent from public.model_usage u
      where u.workspace_id = ws and u.created_at >= date_trunc('month', now());
    if spent >= budget then raise exception 'budget_reached'; end if;
    insert into public.scans (workspace_id, repo_id) values (ws, p_repo_id) returning id into new_id;
    update public.repos r set status = 'scanning' where r.id = p_repo_id;
    return new_id;
  end $$;
grant execute on function public.request_scan(uuid) to authenticated;

-- ---------------------------------------------------------------- views (security_invoker)
create view public.workspace_budget with (security_invoker = true) as
  select w.id as workspace_id, w.monthly_budget_usd,
         coalesce(sum(u.cost_usd) filter (where u.created_at >= date_trunc('month', now())), 0) as spent_usd
  from public.workspaces w
  left join public.model_usage u on u.workspace_id = w.id
  group by w.id, w.monthly_budget_usd;

-- Normalizes every edge to "dependent depends on dependency" for impact walks.
create view public.graph_deps with (security_invoker = true) as
  select e.workspace_id, e.id as edge_id, e.kind, e.confidence,
         case when e.kind in ('publishes', 'contains', 'owns', 'implements', 'part_of') then e.dst_id else e.src_id end as dependent,
         case when e.kind in ('publishes', 'contains', 'owns', 'implements', 'part_of') then e.src_id else e.dst_id end as dependency
  from public.edges e;

-- Who reads or writes each table, and whether it skips the owner (direct DB access).
create view public.table_access with (security_invoker = true) as
  select e.workspace_id, e.dst_id as table_id, e.src_id as service_id, e.kind as access,
         e.confidence, e.props->>'via' as via, s.repo_id as accessor_repo, o.owner_repo,
         case when o.owner_repo is null then null else s.repo_id <> o.owner_repo end as is_direct
  from public.edges e
  join public.nodes s on s.id = e.src_id
  left join lateral (
    select n.repo_id as owner_repo
    from public.edges oe join public.nodes n on n.id = oe.src_id
    where oe.kind = 'owns' and oe.dst_id = e.dst_id
    order by oe.confidence desc limit 1
  ) o on true
  where e.kind in ('reads', 'writes');

-- Knowledge with a 180-day half-life-ish decay; bots excluded.
create view public.expertise with (security_invoker = true) as
  select c.workspace_id, c.node_id, c.person_id, c.commits, c.reviews,
         (c.commits + 0.5 * c.reviews)
           * exp(-extract(epoch from (now() - c.last_at)) / 86400.0 / 180.0) as score,
         c.last_at,
         c.last_at > now() - interval '180 days' as active
  from public.contributions c
  join public.nodes p on p.id = c.person_id
  where not coalesce((p.props->>'is_bot')::boolean, false);

grant select on public.workspace_budget to authenticated;
grant select on public.graph_deps, public.table_access, public.expertise to anon, authenticated;

-- ---------------------------------------------------------------- RPC: impact (case 1)
create function public.impact(start_id uuid, max_depth int default 6, min_confidence real default 0.3)
  returns table (node_id uuid, kind text, layer text, name text, depth int,
                 confidence real, via text[], path uuid[])
  language sql stable set search_path = ''
  as $$
    with recursive walk as (
      select d.dependent as node_id, 1 as depth, d.confidence as conf,
             array[d.kind] as via, array[start_id, d.dependent] as path
      from public.graph_deps d
      where d.dependency = start_id
      union all
      select d.dependent, w.depth + 1, w.conf * d.confidence,
             w.via || d.kind, w.path || d.dependent
      from walk w
      join public.graph_deps d on d.dependency = w.node_id
      where w.depth < least(max_depth, 6)
        and d.dependent <> all (w.path)
        and w.conf * d.confidence >= min_confidence
    )
    select distinct on (w.node_id)
           w.node_id, n.kind, n.layer, n.name, w.depth, w.conf, w.via, w.path
    from walk w join public.nodes n on n.id = w.node_id
    order by w.node_id, w.conf desc, w.depth
  $$;
grant execute on function public.impact(uuid, int, real) to anon, authenticated;

-- ---------------------------------------------------------------- RPC: semantic search for chat
create function public.match_chunks(query_embedding extensions.vector(1024), match_count int default 8)
  returns table (node_id uuid, lang text, content text, similarity real)
  language sql stable set search_path = ''
  as $$
    select c.node_id, c.lang, c.content, (1 - (c.embedding operator(extensions.<=>) query_embedding))::real
    from public.node_chunks c
    order by c.embedding operator(extensions.<=>) query_embedding
    limit match_count
  $$;
grant execute on function public.match_chunks(extensions.vector, int) to anon, authenticated;

-- ---------------------------------------------------------------- RPC: create a workspace and become its owner
create function public.create_workspace(p_name text, p_slug text, p_locale text default 'en')
  returns uuid
  language plpgsql security definer set search_path = ''
  as $$
  declare uid text := (select auth.uid()); new_id uuid;
  begin
    if uid is null then raise exception 'not_signed_in'; end if;
    -- One owned workspace per account: otherwise the repo and scan limits are per click.
    perform pg_advisory_xact_lock(hashtextextended(uid, 0));
    if exists (select 1 from public.workspace_members m where m.user_id = uid and m.role = 'owner') then
      raise exception 'workspace_limit_reached';
    end if;
    if p_slug in ('demo', 'new', 'api', 'app', 'admin', 'khipufy') then raise exception 'slug_reserved'; end if;
    insert into public.workspaces (name, slug, answer_locale, created_by)
      values (btrim(p_name), p_slug, p_locale, uid) returning id into new_id;
    insert into public.workspace_members (workspace_id, user_id, role) values (new_id, uid, 'owner');
    return new_id;
  end $$;
grant execute on function public.create_workspace(text, text, text) to authenticated;

-- ---------------------------------------------------------------- the public demo
-- Readable by anyone through RLS, so the demo needs no account. Only the scanner writes to it.
insert into public.workspaces (name, slug, is_demo, max_repos, max_scans_per_repo_day)
  values ('Astronomy Shop', 'demo', true, 20, 20);
