-- Our Universe: foundation (accounts, sessions, rooms, items, files, visits).
-- The browser never talks to these tables. Only the server does, with the secret key,
-- so row level security is on everywhere with no policies at all.

do $$
begin
  if to_regclass('public.sections') is not null and to_regclass('public.questions') is not null then
    raise exception 'This looks like another site''s database (zagafox). Nothing was changed.';
  end if;
end $$;

-- ---------- the two admins ----------
create table public.profiles (
  id text primary key check (id in ('alia', 'zangar')),
  name text not null,
  look jsonb not null default '{}'::jsonb,
  avatar_file_id uuid,
  pin_hash text,
  last_seen_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.profiles (id, name) values ('alia', 'Алия'), ('zangar', 'Заңғар');

-- ---------- passwords (salted scrypt hashes only) and the guest switch ----------
create table public.settings (
  id int primary key default 1 check (id = 1),
  main_hash text,
  edit_hash text,
  guest_hash text,
  guest_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);

-- ---------- sessions ----------
-- gate:  the shared password was right, the character is not chosen yet
-- admin: Alia or Zangar
-- guest: read-only visitor
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  kind text not null check (kind in ('gate', 'admin', 'guest')),
  profile_id text references public.profiles (id),
  device_id text,
  edit_until timestamptz,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check ((kind = 'admin') = (profile_id is not null)),
  check (kind = 'admin' or edit_until is null)
);
create index sessions_expires_idx on public.sessions (expires_at);

-- ---------- wrong password counter ----------
create table public.login_attempts (
  key text primary key,
  fails int not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz
);

-- Counts the attempt BEFORE the password is checked, so parallel guesses cannot slip through.
-- Returns the seconds left to wait (0 = go ahead).
create function public.begin_attempt(p_key text, p_limit int, p_window_s int, p_lock_s int)
returns int language plpgsql security invoker set search_path = '' as $$
declare r public.login_attempts;
begin
  insert into public.login_attempts (key) values (p_key) on conflict (key) do nothing;
  select * into r from public.login_attempts where key = p_key for update;
  if r.locked_until > now() then
    return ceil(extract(epoch from r.locked_until - now()))::int;
  end if;
  if r.locked_until is not null or r.window_start < now() - make_interval(secs => p_window_s) then
    r.fails := 0;
    r.window_start := now();
  end if;
  r.fails := r.fails + 1;
  update public.login_attempts
     set fails = r.fails, window_start = r.window_start,
         locked_until = case when r.fails >= p_limit then now() + make_interval(secs => p_lock_s) end
   where key = p_key;
  return 0;
end $$;

-- A right password gives the attempt back.
create function public.end_attempt(p_key text, p_clear boolean)
returns void language sql security invoker set search_path = '' as $$
  update public.login_attempts
     set fails = case when p_clear then 0 else greatest(fails - 1, 0) end, locked_until = null
   where key = p_key;
$$;

-- ---------- visitors ----------
create table public.visits (
  day date not null,
  device_id text not null,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (day, device_id)
);
create index visits_device_idx on public.visits (device_id);

create function public.mark_visit(p_day date, p_device text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.visits (day, device_id) values (p_day, p_device)
  on conflict (day, device_id) do update set last_at = now();
$$;

create function public.visit_stats(p_day date)
returns json language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'now', (select count(distinct device_id) from public.sessions
             where kind = 'guest' and expires_at > now() and last_seen_at > now() - interval '100 seconds'),
    'today', (select count(*) from public.visits where day = p_day),
    'total', (select count(distinct device_id) from public.visits),
    'days', (select coalesce(json_agg(d order by d.day), '[]'::json) from (
              select day, count(*)::int as count from public.visits
               where day > p_day - 14 group by day) d)
  );
$$;

-- ---------- files (the bytes live in Cloudflare R2) ----------
create table public.files (
  id uuid primary key default gen_random_uuid(),
  uploader text not null references public.profiles (id),
  name text not null,
  mime text not null,
  size bigint not null check (size > 0),
  storage_key text not null unique,
  upload_id text,
  status text not null default 'uploading' check (status in ('uploading', 'ready')),
  original_id uuid references public.files (id) on delete cascade,  -- set on lighter copies
  variant text,                                                    -- e.g. preview, poster, playback
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index files_original_idx on public.files (original_id);
alter table public.profiles
  add constraint profiles_avatar_fk foreign key (avatar_file_id) references public.files (id) on delete set null;

-- ---------- rooms ----------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  owner text not null check (owner in ('alia', 'zangar', 'shared')),
  title text not null,
  description text not null default '',
  icon text not null default '',
  position int not null default 0,
  style jsonb not null default '{}'::jsonb,
  hidden boolean not null default false,
  guest_visible boolean not null default false,
  author text references public.profiles (id),
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text references public.profiles (id)
);
insert into public.rooms (type, owner, title, position)
select t.type, o.owner, t.title, t.pos
  from (values ('cinema', 'Кинотеатр', 1), ('museum', 'Музей', 2),
               ('dreams', 'Армандар тақтасы', 3), ('library', 'Кітапхана', 4)) t (type, title, pos)
 cross join (values ('alia'), ('zangar')) o (owner);

-- ---------- everything people add ----------
create table public.items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('memory', 'neuron', 'dream', 'book', 'photo', 'video')),
  owner text not null check (owner in ('alia', 'zangar', 'shared')),
  author text not null references public.profiles (id),
  room_id uuid references public.rooms (id) on delete set null,
  title text not null default '',
  body text not null default '',
  data jsonb not null default '{}'::jsonb,
  category text not null default '',
  status text check (status in ('dream', 'doing', 'done')),
  happened_on date,
  important boolean not null default false,
  partner_visible boolean not null default false,  -- only used by book pages
  guest_visible boolean not null default false,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text references public.profiles (id),
  check (kind <> 'book' or (owner <> 'shared' and not guest_visible))
);
create index items_list_idx on public.items (kind, owner, created_at) where deleted_at is null;
create index items_trash_idx on public.items (deleted_at) where deleted_at is not null;

create table public.item_files (
  item_id uuid not null references public.items (id) on delete cascade,
  file_id uuid not null references public.files (id) on delete cascade,
  role text not null default 'media',
  position int not null default 0,
  primary key (item_id, file_id)
);
create index item_files_file_idx on public.item_files (file_id);

-- Files nothing points to any more, and uploads that were never finished
create function public.unused_files()
returns setof uuid language sql stable security invoker set search_path = '' as $$
  select f.id from public.files f
   where f.original_id is null and f.created_at < now() - interval '2 days'
     and not exists (select 1 from public.item_files i where i.file_id = f.id)
     and not exists (select 1 from public.profiles p where p.avatar_file_id = f.id)
   limit 200;
$$;

-- ---------- lock everything to the server ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','settings','sessions','login_attempts','visits','files','rooms','items','item_files'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
revoke execute on function public.begin_attempt(text, int, int, int), public.end_attempt(text, boolean),
  public.mark_visit(date, text), public.visit_stats(date), public.unused_files() from public, anon, authenticated;
grant execute on function public.begin_attempt(text, int, int, int), public.end_attempt(text, boolean),
  public.mark_visit(date, text), public.visit_stats(date), public.unused_files() to service_role;
