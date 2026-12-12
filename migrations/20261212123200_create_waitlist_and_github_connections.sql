-- Landing waitlist, GitHub connections and the function that stores a finished scan.

-- ---------------------------------------------------------------- waitlist
create table public.waitlist_entries (
  id         bigint generated always as identity primary key,
  email      text not null unique
             check (email = lower(email) and char_length(email) <= 254
                    and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  locale     text not null check (locale in ('en', 'es')),
  source     text not null check (source in ('hero', 'footer')),
  created_at timestamptz not null default now()
);
alter table public.waitlist_entries enable row level security;

-- Visitors only insert. No one reads, edits or deletes from a client.
create policy "waitlist_insert" on public.waitlist_entries for insert to anon, authenticated
  with check (email is not null);
grant insert (email, locale, source) on public.waitlist_entries to anon, authenticated;

-- A repeated email is skipped silently, so nobody can probe who is on the list.
create function private.skip_known_waitlist_email() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
  begin
    if exists (select 1 from public.waitlist_entries w where w.email = new.email) then
      return null;
    end if;
    return new;
  end $$;
create trigger waitlist_skip_known before insert on public.waitlist_entries
  for each row execute function private.skip_known_waitlist_email();

-- ---------------------------------------------------------------- GitHub connection (never the token)
create table public.github_connections (
  workspace_id     uuid primary key references public.workspaces(id) on delete cascade,
  login            text not null,               -- account the token belongs to
  token_expires_at timestamptz,
  connected_by     text references auth."user"(id) on delete set null,
  connected_at     timestamptz not null default now()
);
create index github_connections_user_idx on public.github_connections (connected_by);
alter table public.github_connections enable row level security;
create policy "github_connections_select" on public.github_connections for select to authenticated
  using (workspace_id in (select private.readable_workspace_ids()));
grant select on public.github_connections to authenticated;

-- ---------------------------------------------------------------- storing a scan
-- Writes everything one scan found in a single transaction, then drops what that repo no longer has.
-- Tables, topics, externals, databases and people are shared between repos, so they have no repo_id
-- and go away only when nothing points at them.
create function public.apply_scan(p_scan_id bigint, p_graph jsonb) returns jsonb
  language plpgsql security invoker set search_path = ''
  as $$
  declare ws uuid; repo uuid; sha text := p_graph->>'commit_sha'; n_nodes int; n_edges int;
  begin
    select s.workspace_id, s.repo_id into ws, repo from public.scans s
      where s.id = p_scan_id and s.status in ('queued', 'running');
    if ws is null or repo is null then raise exception 'scan_not_open'; end if;
    -- One scan at a time per workspace writes the shared nodes.
    perform pg_advisory_xact_lock(hashtextextended(ws::text, 1));

    insert into public.nodes as n (workspace_id, kind, key, name, repo_id, props, confidence, last_scan_id)
      select ws, x.kind, x.key, x.name, case when x.owned then repo end,
             coalesce(x.props, '{}'), coalesce(x.confidence, 1), p_scan_id
      from jsonb_to_recordset(p_graph->'nodes')
        as x(kind text, key text, name text, owned boolean, props jsonb, confidence real)
    on conflict (workspace_id, kind, key) do update set
      name         = case when excluded.repo_id is not null or n.repo_id is null then excluded.name else n.name end,
      repo_id      = coalesce(n.repo_id, excluded.repo_id),
      props        = n.props || excluded.props,
      confidence   = greatest(n.confidence, excluded.confidence),
      last_scan_id = case when n.repo_id is null or n.repo_id = repo then excluded.last_scan_id else n.last_scan_id end,
      updated_at   = now();
    get diagnostics n_nodes = row_count;

    insert into public.edges as e (workspace_id, src_id, dst_id, kind, confidence, method, repo_id, props, last_scan_id)
      select ws, s.id, d.id, x.kind, x.confidence, 'rule', repo, coalesce(x.props, '{}'), p_scan_id
      from jsonb_to_recordset(p_graph->'edges')
        as x(src_kind text, src_key text, dst_kind text, dst_key text, kind text, confidence real, props jsonb)
      join public.nodes s on s.workspace_id = ws and s.kind = x.src_kind and s.key = x.src_key
      join public.nodes d on d.workspace_id = ws and d.kind = x.dst_kind and d.key = x.dst_key
    on conflict (workspace_id, src_id, dst_id, kind) do update set
      confidence = excluded.confidence, method = excluded.method, props = excluded.props,
      last_scan_id = excluded.last_scan_id
      where e.repo_id = excluded.repo_id;
    get diagnostics n_edges = row_count;

    delete from public.evidence ev where ev.workspace_id = ws and ev.repo_id = repo;
    insert into public.evidence (workspace_id, edge_id, repo_id, path, line_start, line_end, commit_sha, extractor, detail)
      select ws, e.id, repo, x.path, x.line_start, x.line_end, sha, x.extractor, coalesce(x.detail, '{}')
      from jsonb_to_recordset(p_graph->'evidence')
        as x(src_kind text, src_key text, dst_kind text, dst_key text, kind text,
             path text, line_start int, line_end int, extractor text, detail jsonb)
      join public.nodes s on s.workspace_id = ws and s.kind = x.src_kind and s.key = x.src_key
      join public.nodes d on d.workspace_id = ws and d.kind = x.dst_kind and d.key = x.dst_key
      join public.edges e on e.workspace_id = ws and e.src_id = s.id and e.dst_id = d.id and e.kind = x.kind;

    delete from public.contributions c using public.nodes n
      where c.workspace_id = ws and n.id = c.node_id and n.repo_id = repo;
    insert into public.contributions (workspace_id, person_id, node_id, commits, reviews, lines_changed, first_at, last_at)
      select ws, p.id, n.id, x.commits, x.reviews, x.lines_changed, x.first_at, x.last_at
      from jsonb_to_recordset(p_graph->'contributions')
        as x(person_key text, node_kind text, node_key text, commits int, reviews int,
             lines_changed int, first_at timestamptz, last_at timestamptz)
      join public.nodes p on p.workspace_id = ws and p.kind = 'person' and p.key = x.person_key
      join public.nodes n on n.workspace_id = ws and n.kind = x.node_kind and n.key = x.node_key;

    delete from public.edges e
      where e.workspace_id = ws and e.repo_id = repo and e.last_scan_id is distinct from p_scan_id;
    delete from public.nodes n
      where n.workspace_id = ws and n.repo_id = repo and n.last_scan_id is distinct from p_scan_id;
    delete from public.nodes n
      where n.workspace_id = ws and n.repo_id is null
        and not exists (select 1 from public.edges e where e.workspace_id = ws and (e.src_id = n.id or e.dst_id = n.id))
        and not exists (select 1 from public.contributions c where c.workspace_id = ws and c.person_id = n.id);

    update public.scans s set status = 'done', progress = 100, commit_sha = sha, finished_at = now() where s.id = p_scan_id;
    update public.repos r set status = 'ready', last_scanned_sha = sha, last_scan_at = now() where r.id = repo;
    return jsonb_build_object('nodes', n_nodes, 'edges', n_edges);
  end $$;
revoke execute on function public.apply_scan(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.apply_scan(bigint, jsonb) to service_role;
