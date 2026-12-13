-- Jojo Racer: saved cars. Paste into Supabase › SQL Editor › New query › Run. Safe to run again.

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

-- each account only sees and changes its own cars
alter table public.cars enable row level security;
drop policy if exists "own cars" on public.cars;
create policy "own cars" on public.cars for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- scan files: private bucket, one folder per account (<user id>/<car id>.glb), 50 MB per file
insert into storage.buckets (id, name, public, file_size_limit)
values ('cars', 'cars', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "own car files" on storage.objects;
create policy "own car files" on storage.objects for all to authenticated
  using (bucket_id = 'cars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'cars' and (storage.foldername(name))[1] = (select auth.uid())::text);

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
