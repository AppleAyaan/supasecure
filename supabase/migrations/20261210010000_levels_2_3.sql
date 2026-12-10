-- Supa Secure: levels 2 ("team vault") and 3 ("public + private").
-- Replaces apply_level(). Safe to re-run.

create or replace function public.apply_level(p_id uuid, p_level int) returns void
language plpgsql security definer set search_path = public as $$
declare
  pl  public.players;
  pol record;
  v_select text;
  v_check  text;
begin
  select * into pl from public.players where id = p_id;
  if not found then raise exception 'player not found'; end if;

  for pol in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in (pl.vault, pl.members)
  loop
    execute format('drop policy %I on public.%I', pol.policyname, pol.tablename);
  end loop;
  execute format('delete from public.%I where true', pl.members);
  execute format('create policy members_read on public.%I for select using (true)', pl.members);

  if p_level = 1 then
    -- "lock it": everyone can read
    v_select := 'true';
    v_check  := null;

  elsif p_level = 2 then
    -- "team vault": owner + teammates should read. Starts as "any logged-in
    -- user", which includes Mallory (and every anonymous player).
    execute format('insert into public.%I (user_id) values (gen_random_uuid())', pl.members);
    v_select := 'auth.role() = ''authenticated''';
    v_check  := null;

  elsif p_level = 3 then
    -- "public + private": add a public row; the flag row stays private.
    execute format('alter table public.%I add column if not exists is_public boolean not null default false', pl.vault);
    execute format(
      'insert into public.%1$I (owner, secret, is_public)
       select $1, ''hello world: this notice is public'', true
       where not exists (select 1 from public.%1$I where is_public)', pl.vault)
      using pl.owner;
    v_select := 'is_public or owner is not null';
    v_check  := null;

  elsif p_level = 4 then
    -- "the self-invite": members can read, but anyone can add themselves
    v_select := 'auth.uid() = owner or auth.uid() in (select user_id from members)';
    v_check  := 'true';
    execute format('create policy members_insert on public.%I for insert with check (%s)',
                   pl.members, v_check);

  else
    raise exception 'unknown level %', p_level;
  end if;

  execute format('create policy vault_select on public.%I for select using (%s)',
                 pl.vault, public.expand_rule(v_select, pl.vault, pl.members));

  update public.players
     set level = p_level, select_policy = v_select, member_check = v_check,
         status = 'pending', owner_ok = null, attempts = 0
   where id = p_id;
end $$;

revoke execute on function public.apply_level(uuid, int) from public, anon, authenticated;

notify pgrst, 'reload schema';
