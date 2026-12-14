-- Week 4: only a service can be the owner that others skip. When a repo without code creates a table and
-- several services use it, there is no API to go around: it is a shared table without an owner.
create or replace view public.table_access with (security_invoker = true) as
  select e.workspace_id, e.dst_id as table_id, e.src_id as service_id, e.kind as access,
         e.confidence, e.props->>'via' as via, s.repo_id as accessor_repo, o.owner_repo,
         case when o.owner_repo is null then null else s.repo_id <> o.owner_repo end as is_direct
  from public.edges e
  join public.nodes s on s.id = e.src_id
  left join lateral (
    select n.repo_id as owner_repo
    from public.edges oe join public.nodes n on n.id = oe.src_id
    where oe.kind = 'owns' and oe.dst_id = e.dst_id and n.kind = 'service'
    order by oe.confidence desc limit 1
  ) o on true
  where e.kind in ('reads', 'writes');
