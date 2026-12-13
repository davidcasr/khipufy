-- Week 3: spending limits of the chat. The app server calls these functions as service_role before
-- and after each answer. Clients cannot call them, so nobody can skip a limit or forge a cost.

-- Who asked, only to count questions per day. No policy on purpose: no client reads this table.
create table public.chat_questions (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  asker        text not null,   -- hash that changes every day, never an address or a user id
  created_at   timestamptz not null default now()
);
create index chat_questions_asker_idx on public.chat_questions (workspace_id, asker);
alter table public.chat_questions enable row level security;
revoke all on public.chat_questions from anon, authenticated;

-- An IP address can be guessed from a plain hash, so the hash mixes in a secret only the database has.
create table private.chat_secret (
  id     boolean primary key default true check (id),
  secret text not null
);
alter table private.chat_secret enable row level security;
insert into private.chat_secret (secret) values (gen_random_uuid()::text || gen_random_uuid()::text);

-- Books a question and returns the id of its cost. p_reserve, the most an answer can cost, counts
-- as spent until finish_question writes the real cost, so questions asked at once cannot go over
-- the budget together, and one that dies halfway is never free.
create function public.start_question(
  p_workspace_id uuid, p_asker text, p_daily_limit int, p_global_cap numeric, p_reserve numeric, p_model_id text
) returns bigint
  language plpgsql security definer set search_path = ''
  as $$
  declare who text; asked int; usage_id bigint;
  begin
    perform 1 from public.workspaces w where w.id = p_workspace_id for update;
    if not found then raise exception 'not_allowed'; end if;
    select encode(sha256(convert_to(s.secret || (now() at time zone 'utc')::date || p_asker, 'UTF8')), 'hex')
      into who from private.chat_secret s;
    delete from public.chat_questions q where q.created_at < now() - interval '2 days';
    select count(*) into asked from public.chat_questions q where q.workspace_id = p_workspace_id and q.asker = who;
    if asked >= p_daily_limit then raise exception 'question_limit_reached'; end if;
    if public.model_budget_left(p_workspace_id, p_global_cap) < p_reserve then raise exception 'budget_reached'; end if;
    insert into public.chat_questions (workspace_id, asker) values (p_workspace_id, who);
    insert into public.model_usage (workspace_id, source, model_id, cost_usd)
      values (p_workspace_id, 'chat', p_model_id, p_reserve) returning id into usage_id;
    return usage_id;
  end $$;
revoke execute on function public.start_question(uuid, text, int, numeric, numeric, text) from public, anon, authenticated;
grant execute on function public.start_question(uuid, text, int, numeric, numeric, text) to service_role;

create function public.finish_question(p_usage_id bigint, p_input_tokens int, p_output_tokens int, p_cost_usd numeric) returns void
  language sql security definer set search_path = ''
  as $$
    update public.model_usage u
      set input_tokens = p_input_tokens, output_tokens = p_output_tokens, cost_usd = p_cost_usd
      where u.id = p_usage_id and u.source = 'chat'
  $$;
revoke execute on function public.finish_question(bigint, int, int, numeric) from public, anon, authenticated;
grant execute on function public.finish_question(bigint, int, int, numeric) to service_role;
