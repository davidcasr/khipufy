-- Week 4: links that need more than one repo to be right. The scanner sees one repo at a time, so it
-- can only say "the service behind BALANCES_API_ADDR" or "some postgresql". This finishes them in the
-- graph itself, where the map, the chat and impact() read the same answer.

-- Moves an edge to another target and remembers the placeholder it had, so resolve_links can start over.
-- When that link already exists, its proof goes there instead.
create function public.move_edge(p_edge_id uuid, p_dst_id uuid) returns void
  language plpgsql security invoker set search_path = ''
  as $$
  declare kept uuid;
  begin
    select o.id into kept from public.edges e
      join public.edges o on o.workspace_id = e.workspace_id and o.src_id = e.src_id and o.kind = e.kind and o.dst_id = p_dst_id
      where e.id = p_edge_id and o.id <> e.id;
    if kept is null then
      update public.edges e
        set dst_id = p_dst_id,
            props = e.props || jsonb_build_object('placeholder', jsonb_build_object('kind', d.kind, 'key', d.key, 'name', d.name, 'props', d.props))
        from public.nodes d where e.id = p_edge_id and d.id = e.dst_id and e.src_id <> p_dst_id;
    else
      update public.evidence v set edge_id = kept where v.edge_id = p_edge_id;
      delete from public.edges e where e.id = p_edge_id;
    end if;
  end $$;
revoke execute on function public.move_edge(uuid, uuid) from public, anon, authenticated;
grant execute on function public.move_edge(uuid, uuid) to service_role;

create function public.resolve_links(p_workspace_id uuid) returns void
  language plpgsql security invoker set search_path = ''
  as $$
  declare link record;
  begin
    -- 0. Back to what each repo said by itself: another deployment repo may have changed the answer since.
    insert into public.nodes (workspace_id, kind, key, name, props, confidence)
      select distinct on (p.kind, p.key) p_workspace_id, p.kind, p.key, p.name, p.props, e.confidence
      from public.edges e cross join lateral jsonb_to_record(e.props->'placeholder') as p(kind text, key text, name text, props jsonb)
      where e.workspace_id = p_workspace_id and e.props ? 'placeholder'
      on conflict (workspace_id, kind, key) do nothing;
    update public.edges e set dst_id = n.id, props = e.props - 'placeholder'
      from public.nodes n
      where e.workspace_id = p_workspace_id and e.props ? 'placeholder' and n.workspace_id = p_workspace_id
        and n.kind = e.props->'placeholder'->>'kind' and n.key = e.props->'placeholder'->>'key'
        and not exists (select 1 from public.edges o where o.workspace_id = e.workspace_id and o.src_id = e.src_id and o.kind = e.kind and o.dst_id = n.id);

    -- 1. Services. A deployment repo says BALANCES_API_ADDR is balancereader, and a service calls whatever
    -- is behind that variable. Two different answers say nothing.
    for link in
      select e.id, min(a.value) as target
      from public.edges e
      join public.nodes d on d.id = e.dst_id and d.kind = 'service' and d.repo_id is null
      cross join lateral jsonb_array_elements_text(coalesce(e.props->'env', '[]')) v(name)
      join public.nodes r on r.workspace_id = p_workspace_id and r.kind = 'repo'
      cross join lateral jsonb_each_text(coalesce(r.props->'addresses', '{}')) a
      where e.workspace_id = p_workspace_id and e.kind = 'calls' and a.key = v.name
      group by e.id, d.name
      having count(distinct a.value) = 1 and min(a.value) <> d.name
    loop
      insert into public.nodes (workspace_id, kind, key, name, confidence)
        values (p_workspace_id, 'service', 'service:' || link.target, link.target, 0.75)
        on conflict (workspace_id, kind, key) do nothing;
      perform public.move_edge(link.id, n.id) from public.nodes n
        where n.workspace_id = p_workspace_id and n.kind = 'service' and n.key = 'service:' || link.target;
    end loop;

    -- 2. Databases, by their tables. A service that only shows the engine uses the one named database that
    -- holds every table it touches, unless the engines differ.
    for link in
      select e.id, min(c.src_id::text)::uuid as home
      from public.edges e
      join public.nodes d on d.id = e.dst_id and d.kind = 'database' and d.props->>'named' = 'false'
      join public.edges t on t.workspace_id = p_workspace_id and t.src_id = e.src_id and t.kind in ('reads', 'writes')
      left join (public.edges c join public.nodes h on h.id = c.src_id and h.kind = 'database'
                   and coalesce(h.props->>'named', 'true') <> 'false')
        on c.workspace_id = p_workspace_id and c.kind = 'contains' and c.dst_id = t.dst_id
      where e.workspace_id = p_workspace_id and e.kind = 'uses'
      group by e.id, d.props->>'engine'
      having count(distinct c.src_id) = 1 and bool_and(c.src_id is not null)
        and bool_and(coalesce(h.props->>'engine', d.props->>'engine') = d.props->>'engine')
    loop
      perform public.move_edge(link.id, link.home);
    end loop;

    -- 3. Databases, by the variable with their address, from the same deployment repos.
    for link in
      select e.id, min(a.value->>'name') as target, min(a.value->>'engine') as engine
      from public.edges e
      join public.nodes d on d.id = e.dst_id and d.kind = 'database' and d.props->>'named' = 'false'
      cross join lateral jsonb_array_elements_text(coalesce(e.props->'env', '[]')) v(name)
      join public.nodes r on r.workspace_id = p_workspace_id and r.kind = 'repo'
      cross join lateral jsonb_each(coalesce(r.props->'databases', '{}')) a
      where e.workspace_id = p_workspace_id and e.kind = 'uses' and a.key = v.name
      group by e.id, d.props->>'engine'
      having count(distinct a.value->>'name') = 1
        and bool_and(d.props->>'engine' in (a.value->>'engine', 'sql'))
    loop
      insert into public.nodes (workspace_id, kind, key, name, confidence, props)
        values (p_workspace_id, 'database', 'database:' || link.target, link.target, 0.75,
                jsonb_build_object('engine', link.engine, 'named', true))
        on conflict (workspace_id, kind, key) do nothing;
      perform public.move_edge(link.id, n.id) from public.nodes n
        where n.workspace_id = p_workspace_id and n.kind = 'database' and n.key = 'database:' || link.target;
    end loop;

    -- 4. Owners. When a repo without code creates a table and a single service uses it, the table belongs
    -- to that service, so using it is not "direct access". A second service takes the owner away again.
    delete from public.edges e where e.workspace_id = p_workspace_id and e.kind = 'owns' and e.props->>'by' = 'only_user';
    insert into public.edges (workspace_id, src_id, dst_id, kind, confidence, method, repo_id, props, last_scan_id)
      select p_workspace_id, s.id, s.table_id, 'owns', 0.75, 'rule', s.repo_id, '{"by": "only_user"}', s.last_scan_id
      from (
        select a.dst_id as table_id, min(n.id::text)::uuid as id, min(n.repo_id::text)::uuid as repo_id, min(n.last_scan_id) as last_scan_id
        from public.edges a join public.nodes n on n.id = a.src_id
        where a.workspace_id = p_workspace_id and a.kind in ('reads', 'writes')
        group by a.dst_id
        having count(distinct n.id) = 1 and bool_and(n.kind = 'service')
      ) s
      where exists (select 1 from public.edges o where o.dst_id = s.table_id and o.kind = 'owns')
        and not exists (select 1 from public.edges o join public.nodes n on n.id = o.src_id
                        where o.dst_id = s.table_id and o.kind = 'owns' and n.kind = 'service');
  end $$;
revoke execute on function public.resolve_links(uuid) from public, anon, authenticated;
grant execute on function public.resolve_links(uuid) to service_role;

-- The same function as before, plus the call to resolve_links.
create or replace function public.apply_scan(p_scan_id bigint, p_graph jsonb) returns jsonb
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
    -- Links that one repo cannot finish alone. It may leave placeholders without edges, so it goes first.
    perform public.resolve_links(ws);
    delete from public.nodes n
      where n.workspace_id = ws and n.repo_id is null
        and not exists (select 1 from public.edges e where e.workspace_id = ws and (e.src_id = n.id or e.dst_id = n.id))
        and not exists (select 1 from public.contributions c where c.workspace_id = ws and c.person_id = n.id);

    update public.scans s set status = 'done', progress = 100, commit_sha = sha, finished_at = now() where s.id = p_scan_id;
    update public.repos r set status = 'ready', last_scanned_sha = sha, last_scan_at = now() where r.id = repo;
    return jsonb_build_object('nodes', n_nodes, 'edges', n_edges);
  end $$;

-- Graphs scanned before this migration: join their databases now and drop the placeholders left alone.
do $$
declare ws uuid;
begin
  for ws in select w.id from public.workspaces w loop
    perform public.resolve_links(ws);
    delete from public.nodes n where n.workspace_id = ws and n.kind = 'database' and n.repo_id is null
      and not exists (select 1 from public.edges e where e.src_id = n.id or e.dst_id = n.id);
  end loop;
end $$;
