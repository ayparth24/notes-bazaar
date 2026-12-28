-- ============================================================================
-- Notes Bazaar — Supabase schema
--
-- Supabase dashboard -> SQL Editor -> New query -> poora file paste -> Run.
-- Ek hi baar chalana hai. Dobara chalane par bhi kuch todega nahi.
--
-- Yahan jo bhi security hai wo database me hai, browser me nahi:
--   * Row Level Security: kaun kaun si row padh/likh sakta hai
--   * ownership checks: note sirf apne owner ki
--   * ek user ek note ko ek hi baar rate kar sakta hai (primary key)
--   * apni hi note rate nahi kar sakte (trigger)
--   * uploader ka naam aur file ka path client se nahi, server se
--   * download / rating counters client nahi badal sakta
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles --
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles are readable" on public.profiles;
create policy "profiles are readable"
  on public.profiles for select using (true);

drop policy if exists "own profile can be updated" on public.profiles;
create policy "own profile can be updated"
  on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

-- Signup par profile khud ban jaye.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(coalesce(new.email, 'student'), '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------- notes --
create table if not exists public.notes (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users (id) on delete cascade,
  owner_name     text not null,
  title          text not null check (char_length(title) between 3 and 120),
  subject        text not null check (char_length(subject) between 2 and 40),
  class_level    text not null check (class_level in ('Class 9', 'Class 10', 'Class 11', 'Class 12', 'College')),
  kind           text not null default 'notes',
  description    text check (description is null or char_length(description) <= 600),
  file_path      text not null,
  file_name      text not null,
  file_type      text not null,
  file_size      bigint not null check (file_size > 0 and file_size <= 20971520),
  download_count integer not null default 0,
  rating_sum     integer not null default 0,
  rating_count   integer not null default 0,
  rating_avg     numeric generated always as (
                   case when rating_count > 0 then round(rating_sum::numeric / rating_count, 2) else 0 end
                 ) stored,
  created_at     timestamptz not null default now()
);

-- Teen slots: notes / practice questions / mind maps
alter table public.notes add column if not exists kind text not null default 'notes';
alter table public.notes drop constraint if exists notes_kind_check;
alter table public.notes add constraint notes_kind_check
  check (kind in ('notes', 'questions', 'mindmap'));

create index if not exists notes_kind_idx on public.notes (kind, created_at desc);
create index if not exists notes_created_idx on public.notes (created_at desc);
create index if not exists notes_rating_idx on public.notes (rating_avg desc);
create index if not exists notes_subject_idx on public.notes (subject);
create index if not exists notes_owner_idx on public.notes (owner_id);

alter table public.notes enable row level security;

-- Sab padh sakte hain (bina login bhi), taaki browse karna aasan ho.
drop policy if exists "notes are readable by everyone" on public.notes;
create policy "notes are readable by everyone"
  on public.notes for select using (true);

drop policy if exists "logged in users can upload" on public.notes;
create policy "logged in users can upload"
  on public.notes for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "owners can edit their note" on public.notes;
create policy "owners can edit their note"
  on public.notes for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "owners can delete their note" on public.notes;
create policy "owners can delete their note"
  on public.notes for delete to authenticated
  using (owner_id = auth.uid());

-- Client sirf ye 4 cheezein badal sakta hai. Counters aur owner server ke hain.
revoke update on public.notes from anon, authenticated;
grant update (title, subject, class_level, description) on public.notes to authenticated;

-- Uploader ka naam aur file ka path client ke bharose nahi.
create or replace function public.prepare_note()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select coalesce(p.display_name, split_part(coalesce(u.email, 'student'), '@', 1), 'Student')
    into new.owner_name
    from auth.users u
    left join public.profiles p on p.id = u.id
   where u.id = new.owner_id;

  new.owner_name := coalesce(new.owner_name, 'Student');

  if new.file_path not like new.owner_id::text || '/%' then
    raise exception 'File path galat hai — apni hi folder me upload karo.';
  end if;

  new.download_count := 0;
  new.rating_sum := 0;
  new.rating_count := 0;
  return new;
end;
$$;

drop trigger if exists notes_prepare on public.notes;
create trigger notes_prepare
  before insert on public.notes
  for each row execute function public.prepare_note();

-- ---------------------------------------------------------------- ratings --
create table if not exists public.ratings (
  note_id    uuid not null references public.notes (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  stars      smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (note_id, user_id)
);

create index if not exists ratings_user_idx on public.ratings (user_id);

alter table public.ratings enable row level security;

drop policy if exists "ratings are readable" on public.ratings;
create policy "ratings are readable"
  on public.ratings for select using (true);

drop policy if exists "insert own rating" on public.ratings;
create policy "insert own rating"
  on public.ratings for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "update own rating" on public.ratings;
create policy "update own rating"
  on public.ratings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "delete own rating" on public.ratings;
create policy "delete own rating"
  on public.ratings for delete to authenticated
  using (user_id = auth.uid());

-- Apni hi note ko rate karna band.
create or replace function public.block_self_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.notes n where n.id = new.note_id and n.owner_id = new.user_id) then
    raise exception 'Apni hi note ko rate nahi kar sakte.';
  end if;
  return new;
end;
$$;

drop trigger if exists ratings_no_self on public.ratings;
create trigger ratings_no_self
  before insert or update on public.ratings
  for each row execute function public.block_self_rating();

-- Note ke counters hamesha ratings table se sync rahein.
create or replace function public.sync_note_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
begin
  if tg_op = 'DELETE' then
    target := old.note_id;
  else
    target := new.note_id;
  end if;

  update public.notes n
     set rating_count = (select count(*) from public.ratings r where r.note_id = target),
         rating_sum   = coalesce((select sum(r.stars) from public.ratings r where r.note_id = target), 0)
   where n.id = target;

  return null;
end;
$$;

drop trigger if exists ratings_sync on public.ratings;
create trigger ratings_sync
  after insert or update or delete on public.ratings
  for each row execute function public.sync_note_rating();

-- -------------------------------------------------------------- downloads --
-- Download count client se nahi, is function se badhta hai.
create or replace function public.increment_download(p_note_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count integer;
begin
  update public.notes
     set download_count = download_count + 1
   where id = p_note_id
   returning download_count into new_count;

  return coalesce(new_count, 0);
end;
$$;

revoke all on function public.increment_download(uuid) from public;
grant execute on function public.increment_download(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- storage --
-- Files 'notes' bucket me: <user_id>/<random>.pdf
-- Public read (download ke liye), upload sirf apni folder me.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'notes',
  'notes',
  true,
  20971520,
  array[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
  set public = true,
      file_size_limit = 20971520,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "notes files are public" on storage.objects;
create policy "notes files are public"
  on storage.objects for select
  using (bucket_id = 'notes');

drop policy if exists "users upload into their own folder" on storage.objects;
create policy "users upload into their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'notes' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "users delete their own files" on storage.objects;
create policy "users delete their own files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'notes' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================================
-- Ho gaya. Ab Settings -> API se Project URL aur anon public key copy karke
-- js/config.js me daalo, aur README ka "Live backend" step follow karo.
-- ============================================================================

-- ============================================================================
-- Admin — ek ALAG account, apni alag row ke saath
--
-- Admin kisi normal user row par flag nahi hai. Wo apna hi account hai
-- (apna email/login) aur uski pehchaan is alag table me hai, apne id ke saath.
-- Is table par koi RLS policy nahi hai: matlab koi bhi client — admin ho ya
-- na ho — isme padh ya likh nahi sakta. Admin banane ka ek hi raasta hai:
-- SQL editor (ya service_role), yani server side.
-- ============================================================================

create table if not exists public.admins (
  id         uuid primary key default gen_random_uuid(),   -- admin ki apni id
  user_id    uuid not null unique references auth.users (id) on delete cascade,
  role       text not null default 'moderator' check (role in ('moderator', 'owner')),
  note       text,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
-- Jaan-boojh kar koi policy nahi: client ke liye table band hai.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, anon;

-- Admin kisi bhi note ko delete kar sakta hai (moderation), aur uski file bhi.
drop policy if exists "admins can delete any note" on public.notes;
create policy "admins can delete any note"
  on public.notes for delete to authenticated
  using (public.is_admin());

drop policy if exists "admins can delete any file" on storage.objects;
create policy "admins can delete any file"
  on storage.objects for delete to authenticated
  using (bucket_id = 'notes' and public.is_admin());

-- Admin ne kya kiya, uska record.
create table if not exists public.admin_actions (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.admins (id) on delete cascade,
  action      text not null,
  target_note uuid,
  created_at  timestamptz not null default now()
);

alter table public.admin_actions enable row level security;

drop policy if exists "admins can read their actions" on public.admin_actions;
create policy "admins can read their actions"
  on public.admin_actions for select to authenticated
  using (public.is_admin());

create or replace function public.log_note_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  admin_row uuid;
begin
  select a.id into admin_row
    from public.admins a
   where a.user_id = auth.uid();

  if admin_row is not null and old.owner_id <> auth.uid() then
    insert into public.admin_actions (admin_id, action, target_note)
    values (admin_row, 'delete_note', old.id);
  end if;

  return old;
end;
$$;

drop trigger if exists notes_admin_audit on public.notes;
create trigger notes_admin_audit
  after delete on public.notes
  for each row execute function public.log_note_delete();

-- ---------------------------------------------------------------------------
-- Admin account banane ka tarika (ek hi baar):
--   1. App kholo, us email se sign up karo jo admin ke liye hai
--      (jaise notes.bazaar.admin@gmail.com). Ye ek alag account hai.
--   2. Yahan SQL editor me chalao:
--        insert into public.admins (user_id, role, note)
--        select id, 'owner', 'main admin'
--          from auth.users
--         where email = 'notes.bazaar.admin@gmail.com';
--   3. Us account se login karo — app me "Admin" tab dikhega.
-- Admin banane ke liye koi client-side raasta nahi hai, aur koi user
-- apne aap ko admin nahi bana sakta.
-- ---------------------------------------------------------------------------
