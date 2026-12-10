-- Supa Secure: schema, game RPCs and realtime.
-- Paste this whole file into the Supabase SQL editor and run it. Safe to re-run.

-- ───────────────────────── tables ─────────────────────────

create table if not exists public.players (
  id            uuid primary key default gen_random_uuid(),
  owner         uuid not null default auth.uid(),
  name          text not null,
  level         int  not null default 1,
  vault         text not null,            -- vault_<hex> table name
  members       text not null,            -- vault_<hex>_members table name
  select_policy text,                     -- rule text as the player sees it
  member_check  text,                     -- level 4: members insert WITH CHECK
  status        text not null default 'pending'
                check (status in ('pending', 'safe', 'cracked', 'locked_out')),
  owner_ok      boolean,                  -- result of the owner's "check my vault"
  points        int  not null default 0,
  attempts      int  not null default 0,
  cleared       int[] not null default '{}', -- levels already scored
  created_at    timestamptz not null default now()
);
create unique index if not exists players_owner_key on public.players (owner);

create table if not exists public.attacks (
  id          bigserial primary key,
  player_id   uuid references public.players (id) on delete cascade,
  level       int,
  attacker    text check (attacker in ('anon', 'mallory')),
  method      text check (method in ('read', 'self_invite')),
  cracked     boolean not null,
  explanation text,
  created_at  timestamptz not null default now()
);
create index if not exists attacks_player_idx on public.attacks (player_id, created_at desc);

-- Anyone can read; writes only via the RPCs below or the service role.
alter table public.players enable row level security;
alter table public.attacks enable row level security;
drop policy if exists players_read on public.players;
create policy players_read on public.players for select using (true);
drop policy if exists attacks_read on public.attacks;
create policy attacks_read on public.attacks for select using (true);

revoke insert, update, delete, truncate on public.players, public.attacks from anon, authenticated;
grant select on public.players, public.attacks to anon, authenticated;

-- Realtime
do $$ begin
  alter publication supabase_realtime add table public.players;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.attacks;
exception when duplicate_object then null; end $$;

-- ───────────────────────── rule helpers ─────────────────────────

-- Players only ever supply a boolean condition. Reject anything that could
-- escape it: statement separators, comments, quoting tricks, DDL keywords,
-- unbalanced parentheses and any function call outside a small allowlist.
create or replace function public.validate_rule(p text) returns void
language plpgsql immutable set search_path = public as $$
declare
  s text;
  c text;
  fn text;
  depth int := 0;
begin
  if p is null or length(trim(p)) = 0 then
    raise exception 'rule is empty';
  end if;
  if length(p) > 200 then
    raise exception 'rule is too long (max 200 characters)';
  end if;
  if p ~ '(;|--|/\*|\$|"|\\)' then
    raise exception 'rule contains a forbidden character (; -- /* $ " or \)';
  end if;
  if p ~* '\m(drop|alter|grant|revoke|create|insert|update|delete|truncate|execute|copy|set|do|dblink)\M'
     or p ~* '\m(pg_|lo_)' then
    raise exception 'rule contains a forbidden keyword';
  end if;

  -- strip string literals, then the rest must have no stray quotes
  s := regexp_replace(p, '''[^'']*''', '', 'g');
  if position('''' in s) > 0 then
    raise exception 'rule has an unclosed quote';
  end if;

  foreach c in array regexp_split_to_array(s, '') loop
    if c = '(' then depth := depth + 1; elsif c = ')' then depth := depth - 1; end if;
    if depth < 0 then raise exception 'rule has unbalanced parentheses'; end if;
  end loop;
  if depth <> 0 then
    raise exception 'rule has unbalanced parentheses';
  end if;

  for fn in select (regexp_matches(lower(s), '([a-z_][a-z0-9_.]*)\s*\(', 'g'))[1] loop
    if fn not in ('auth.uid', 'auth.role', 'auth.jwt', 'in', 'exists', 'any', 'all',
                  'not', 'and', 'or', 'is', 'coalesce', 'lower', 'upper',
                  'select', 'from', 'where', 'case', 'when', 'then', 'else') then
      raise exception 'function "%" is not allowed in a rule', fn;
    end if;
  end loop;
end $$;

-- Players write "vault" and "members"; swap in the real table names.
create or replace function public.expand_rule(p text, p_vault text, p_members text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(
           regexp_replace(p, '\mvault\M', format('public.%I', p_vault), 'gi'),
           '\mmembers\M', format('public.%I', p_members), 'gi')
$$;

-- ───────────────────────── levels ─────────────────────────

-- Reset a vault's policies to the level's starting (vulnerable) state.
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

-- ───────────────────────── player RPCs ─────────────────────────

create or replace function public.create_vault(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_id   uuid;
  v_hex  text;
  v_vault   text;
  v_members text;
begin
  if v_uid is null then raise exception 'sign in first'; end if;
  p_name := left(trim(coalesce(p_name, '')), 24);
  if p_name = '' then raise exception 'pick a name'; end if;

  -- one vault per user: rejoining just renames
  select id into v_id from public.players where owner = v_uid;
  if found then
    update public.players set name = p_name where id = v_id;
    return v_id;
  end if;

  v_id := gen_random_uuid();
  v_hex := replace(v_id::text, '-', '');
  v_vault := 'vault_' || v_hex;
  v_members := v_vault || '_members';

  execute format('create table public.%I (id serial primary key, owner uuid not null, secret text not null)', v_vault);
  execute format('create table public.%I (user_id uuid primary key)', v_members);
  execute format('alter table public.%I enable row level security', v_vault);
  execute format('alter table public.%I enable row level security', v_members);
  execute format('revoke all on public.%I, public.%I from anon, authenticated', v_vault, v_members);
  execute format('grant select on public.%I to anon, authenticated', v_vault);
  execute format('grant select, insert on public.%I to anon, authenticated', v_members);
  execute format('insert into public.%I (owner, secret) values ($1, $2)', v_vault)
    using v_uid, 'FLAG{' || substr(md5(random()::text || clock_timestamp()::text), 1, 8) || '}';

  insert into public.players (id, owner, name, vault, members)
  values (v_id, v_uid, p_name, v_vault, v_members);

  perform public.apply_level(v_id, 1);
  notify pgrst, 'reload schema';
  return v_id;
end $$;

create or replace function public.set_level(p_id uuid, p_level int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.players where id = p_id and owner = auth.uid()) then
    raise exception 'not your vault';
  end if;
  perform public.apply_level(p_id, p_level);
end $$;

-- p_kind: 'select' (uses p_using) or 'member_insert' (uses p_check)
create or replace function public.set_policy(p_id uuid, p_kind text, p_using text default null, p_check text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  pl public.players;
begin
  select * into pl from public.players where id = p_id;
  if not found or pl.owner is distinct from auth.uid() then
    raise exception 'not your vault';
  end if;

  if p_kind = 'select' then
    perform public.validate_rule(p_using);
    execute format('drop policy if exists vault_select on public.%I', pl.vault);
    begin
      execute format('create policy vault_select on public.%I for select using (%s)',
                     pl.vault, public.expand_rule(p_using, pl.vault, pl.members));
    exception when others then
      raise exception 'that rule is not valid: %', sqlerrm;
    end;
    update public.players set select_policy = p_using where id = p_id;

  elsif p_kind = 'member_insert' then
    perform public.validate_rule(p_check);
    execute format('drop policy if exists members_insert on public.%I', pl.members);
    begin
      execute format('create policy members_insert on public.%I for insert with check (%s)',
                     pl.members, public.expand_rule(p_check, pl.vault, pl.members));
    exception when others then
      raise exception 'that rule is not valid: %', sqlerrm;
    end;
    update public.players set member_check = p_check where id = p_id;

  else
    raise exception 'unknown policy kind %', p_kind;
  end if;

  update public.players
     set attempts = attempts + 1, status = 'pending', owner_ok = null
   where id = p_id;
end $$;

-- Called by the client after "check my vault".
create or replace function public.mark_owner_ok(p_id uuid, ok boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.players
     set owner_ok = ok,
         status = case when not ok and status = 'safe' then 'locked_out' else status end
   where id = p_id and owner = auth.uid();
  if not found then raise exception 'not your vault'; end if;
end $$;

-- ───────────────────────── attacker (service role only) ─────────────────────────

-- Called by the attack edge function once per vault per run.
create or replace function public.record_result(p_id uuid, p_cracked boolean) returns text
language plpgsql security definer set search_path = public as $$
declare
  pl public.players;
  v_status text;
begin
  select * into pl from public.players where id = p_id for update;
  if not found then return null; end if;

  if p_cracked then
    v_status := 'cracked';
  elsif pl.owner_ok is false then
    v_status := 'locked_out';
  else
    v_status := 'safe';
  end if;

  update public.players set status = v_status where id = p_id;

  -- score once per level, only when the owner has proved they can still read
  if v_status = 'safe' and pl.owner_ok is true and not (pl.level = any (pl.cleared)) then
    update public.players
       set points = points + greatest(30, 100 - 10 * greatest(attempts - 1, 0)),
           cleared = cleared || pl.level
     where id = p_id;
  end if;
  return v_status;
end $$;

-- Wipe every vault and player. Run from the SQL editor: select reset_game();
create or replace function public.reset_game() returns void
language plpgsql security definer set search_path = public as $$
declare pl record;
begin
  for pl in select vault, members from public.players loop
    execute format('drop table if exists public.%I, public.%I cascade', pl.members, pl.vault);
  end loop;
  delete from public.attacks where true;
  delete from public.players where true;
  notify pgrst, 'reload schema';
end $$;

-- ───────────────────────── permissions ─────────────────────────

revoke execute on function
  public.validate_rule(text),
  public.expand_rule(text, text, text),
  public.apply_level(uuid, int),
  public.record_result(uuid, boolean),
  public.reset_game(),
  public.create_vault(text),
  public.set_level(uuid, int),
  public.set_policy(uuid, text, text, text),
  public.mark_owner_ok(uuid, boolean)
from public, anon, authenticated;

grant execute on function
  public.create_vault(text),
  public.set_level(uuid, int),
  public.set_policy(uuid, text, text, text),
  public.mark_owner_ok(uuid, boolean)
to authenticated;

grant execute on function
  public.record_result(uuid, boolean),
  public.reset_game()
to service_role;

notify pgrst, 'reload schema';
