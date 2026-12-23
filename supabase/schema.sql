-- Growzho — database setup (Supabase / Postgres)
-- Safe to run on a fresh project AND on the old site's database (it upgrades the old setup).
-- Supabase: SQL Editor -> New query -> paste -> Run.
--
-- What changed from the old schema, and why:
--   * Visitors can no longer insert directly with the public anon key. Only the /api/contact
--     server function can insert (it uses the service-role key and checks Turnstile first).
--   * The admin is identified by user ID in an `admins` table, not by a hard-coded email.
--   * The database refuses floods: max 3 submissions per email per day, 60 per hour overall.
--   * Instagram is optional; consent time is stored with every submission.

-- 1) Submissions ---------------------------------------------------------------------------
create table if not exists public.submissions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  full_name   text   not null check (char_length(btrim(full_name)) between 1 and 120),
  email       text   not null check (char_length(email) between 5 and 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone       text   not null check (char_length(btrim(phone)) between 6 and 30),
  company     text   not null check (char_length(btrim(company)) between 1 and 160),
  instagram   text,
  services    text[] not null default '{}' check (cardinality(services) <= 10),
  message     text   not null check (char_length(btrim(message)) between 1 and 4000),
  consent_at  timestamptz
);

-- upgrades for the old table
alter table public.submissions add column if not exists consent_at timestamptz;
alter table public.submissions alter column instagram drop not null;
alter table public.submissions drop constraint if exists submissions_instagram_check;
alter table public.submissions add constraint submissions_instagram_check
  check (instagram is null or instagram ~ '^@[A-Za-z0-9._]{1,30}$');

create index if not exists submissions_created_at_idx on public.submissions (created_at desc);
create index if not exists submissions_email_idx on public.submissions (email, created_at desc);

-- 2) Admins (by user ID) -------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 3) Row-level security ---------------------------------------------------------------------
alter table public.submissions enable row level security;

drop policy if exists "anyone can submit" on public.submissions;   -- old policy: removed on purpose
drop policy if exists "admin can read"    on public.submissions;
drop policy if exists "admin can delete"  on public.submissions;

create policy "admin can read"   on public.submissions for select to authenticated using (public.is_admin());
create policy "admin can delete" on public.submissions for delete to authenticated using (public.is_admin());

revoke all on public.submissions from anon, authenticated;
grant select, delete on public.submissions to authenticated;
-- (the service role used by /api/contact bypasses RLS and needs no grant here)

-- 4) Flood protection -------------------------------------------------------------------------
create or replace function public.submissions_throttle() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.submissions
        where email = new.email and created_at > now() - interval '1 day') >= 3 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if (select count(*) from public.submissions
        where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.submissions_throttle() from public, anon, authenticated;

drop trigger if exists submissions_throttle on public.submissions;
create trigger submissions_throttle before insert on public.submissions
  for each row execute function public.submissions_throttle();

-- 5) Make yourself the admin ------------------------------------------------------------------
-- First create your account: Authentication -> Users -> Add user (strong password, "Auto confirm").
-- Then switch OFF: Authentication -> Sign In / Providers -> "Allow new users to sign up".
-- Then run this with YOUR email:
--   insert into public.admins (user_id) select id from auth.users where email = 'you@growzho.in'
--   on conflict do nothing;

-- 6) Retention (recommended, matches the privacy policy: 12 months) --------------------------
-- Enable the pg_cron extension (Database -> Extensions), then run once:
--   select cron.schedule('purge-old-submissions', '17 3 * * *',
--     $$delete from public.submissions where created_at < now() - interval '12 months'$$);
