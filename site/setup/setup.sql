-- Jojo Racer: family logins, saved cars, family pack and AI usage.
-- Paste into Supabase › SQL Editor › New query, put YOUR email on the last line, and Run. Safe to run again.

-- ---------- family members: the owner adds people; only members can save cars, get the pack and use the AI ----------
create table if not exists public.members (
  email    text primary key check (email = lower(email)),
  role     text not null default 'family' check (role in ('owner', 'family')),
  added_at timestamptz not null default now()
);
alter table public.members enable row level security;

-- this account's role ('owner' / 'family'), or null when it is not in the family
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.members where email = lower(coalesce(auth.jwt() ->> 'email', ''))
$$;
revoke execute on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

drop policy if exists "family sees members" on public.members;
create policy "family sees members" on public.members for select to authenticated using (public.my_role() is not null);
drop policy if exists "owner adds members" on public.members;
create policy "owner adds members" on public.members for insert to authenticated with check (public.my_role() = 'owner' and role = 'family');
drop policy if exists "owner removes members" on public.members;
create policy "owner removes members" on public.members for delete to authenticated using (public.my_role() = 'owner' and role = 'family');

-- ---------- saved cars (family members only) ----------
create table if not exists public.cars (
  id         text primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) <= 20),
  kind       text not null check (kind in ('scan', 'recipe')),
  mode       text check (mode in ('scan', 'brick')),
  clean      boolean,
  front_yaw  real,
  recipe     text check (char_length(recipe) <= 200000),
  created_at bigint not null
);
create index if not exists cars_user on public.cars (user_id);
alter table public.cars enable row level security;
drop policy if exists "own cars" on public.cars;
create policy "own cars" on public.cars for all to authenticated
  using (user_id = (select auth.uid()) and public.my_role() is not null)
  with check (user_id = (select auth.uid()) and public.my_role() is not null);

-- at most 20 custom cars per account (the game checks this too)
create or replace function public.cars_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- the game saves edits with an upsert, which also runs this: let edits of an existing car through
  if exists (select 1 from public.cars where id = new.id) then return new; end if;
  if (select count(*) from public.cars where user_id = new.user_id) >= 20 then
    raise exception 'The garage is full (20 cars).';
  end if;
  return new;
end $$;
drop trigger if exists cars_limit on public.cars;
create trigger cars_limit before insert on public.cars for each row execute function public.cars_limit();

-- scan files: private bucket, one folder per account (<user id>/<car id>.glb), 50 MB per file
insert into storage.buckets (id, name, public, file_size_limit)
values ('cars', 'cars', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;
drop policy if exists "own car files" on storage.objects;
create policy "own car files" on storage.objects for all to authenticated
  using (bucket_id = 'cars' and (storage.foldername(name))[1] = (select auth.uid())::text and public.my_role() is not null)
  with check (bucket_id = 'cars' and (storage.foldername(name))[1] = (select auth.uid())::text and public.my_role() is not null);

-- ---------- family pack: the private characters, one row, the owner uploads it from the game ----------
create table if not exists public.family_pack (
  id         int primary key default 1 check (id = 1),
  code       text not null check (char_length(code) <= 2000000),
  updated_at timestamptz not null default now()
);
alter table public.family_pack enable row level security;
drop policy if exists "family reads pack" on public.family_pack;
create policy "family reads pack" on public.family_pack for select to authenticated using (public.my_role() is not null);
drop policy if exists "owner writes pack" on public.family_pack;
create policy "owner writes pack" on public.family_pack for all to authenticated using (public.my_role() = 'owner') with check (public.my_role() = 'owner');

-- ---------- AI usage per account per day (written by the car-chat function only) ----------
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  n       int  not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
drop policy if exists "see own usage" on public.ai_usage;
create policy "see own usage" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));

-- counts one AI message; false when the daily limit is reached
create or replace function public.ai_bump(p_user uuid, p_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  insert into public.ai_usage (user_id, day, n) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set n = public.ai_usage.n + 1
  returning n into v;
  return v <= p_limit;
end $$;
revoke execute on function public.ai_bump(uuid, int) from public, anon, authenticated;
grant execute on function public.ai_bump(uuid, int) to service_role;

-- ---------- the owner: put YOUR email here (the account you will log in with) ----------
insert into public.members (email, role) values (lower('YOUR-EMAIL@example.com'), 'owner')
on conflict (email) do update set role = 'owner';
