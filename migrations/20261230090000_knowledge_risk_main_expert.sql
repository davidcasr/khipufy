-- Week 4: one rule for "who holds this", shared by the risk table, the khipu, the home page and the chat.
-- The main person used to be whoever made the most commits ever. In an old repo that is someone who left
-- years ago, so most rows read "inactive" next to a recent date, and the chat (which ranks by current
-- knowledge) named somebody else. Now the main person is whoever holds the most current knowledge, the
-- same order as experts() and the app: decayed score, then commits, then id.
-- risk: high = nobody active knows it, or one person holds half of it and they are inactive;
--       medium = one active person holds half of it, or only one person is still active;
--       low = otherwise.
-- Two columns are added at the end: when the main person last worked on it, and how many people are active.
create or replace view public.knowledge_risk with (security_invoker = true) as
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
           row_number() over (partition by p.node_id order by p.score desc, p.commits desc, p.person_id) as rn,
           sum(p.score) over (partition by p.node_id order by p.score desc, p.commits desc, p.person_id
                              rows unbounded preceding) as running,
           sum(p.score) over (partition by p.node_id) as total
    from per_person p
  ), summed as (
    select r.workspace_id, r.node_id,
           min(r.rn) filter (where r.running >= 0.5 * r.total)::int as bus_factor,
           (array_agg(r.person_id) filter (where r.rn = 1))[1] as top_person_id,
           bool_or(r.active) filter (where r.rn = 1) as main_active,
           max(r.last_at) filter (where r.rn = 1) as main_last_at,
           bool_or(r.active) as anyone_active,
           count(*) filter (where r.active)::int as active_people,
           count(*)::int as people,
           max(r.last_at) as last_activity
    from ranked r
    group by r.workspace_id, r.node_id
  )
  select s.workspace_id, s.node_id, n.kind, n.layer, n.name, s.bus_factor, s.top_person_id,
         s.top_person_id as main_person_id, s.main_active, s.anyone_active, s.people, s.last_activity,
         case when not s.anyone_active or (s.bus_factor = 1 and not s.main_active) then 'high'
              when s.bus_factor = 1 or s.active_people = 1 then 'medium'
              else 'low' end as risk,
         s.main_last_at, s.active_people
  from summed s
  join public.nodes n on n.id = s.node_id;
