-- Ekip Tahtası — temel şema (Aşama 1)
-- Tek ekip alanı: `members` tablosundaki herkes tüm veriyi görür ve düzenler.

-- ───────────────────────── Üyeler ve davetler ─────────────────────────
create table public.members (
  user_id      uuid primary key references auth.users on delete cascade,
  email        text not null unique,
  display_name text not null default '',
  role         text not null default 'member' check (role in ('admin', 'member')),
  created_at   timestamptz not null default now()
);

create table public.invites (
  email      text primary key,
  invited_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);

-- RLS yardımcıları (security definer: members tablosunun kendi RLS'ine takılmaz)
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid());
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid() and role = 'admin');
$$;

-- Yeni kullanıcı: hiç üye yoksa ilk giren yönetici olur; davetliyse üye olur.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.members) then
    insert into public.members (user_id, email, display_name, role)
    values (new.id, lower(new.email), split_part(new.email, '@', 1), 'admin');
  elsif exists (select 1 from public.invites where email = lower(new.email)) then
    insert into public.members (user_id, email, display_name, role)
    values (new.id, lower(new.email), split_part(new.email, '@', 1), 'member')
    on conflict (user_id) do nothing;
    delete from public.invites where email = lower(new.email);
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Giriş ekranı: bu e-posta giriş yapabilir mi? (Davetsiz kişilere e-posta gitmesin.)
create or replace function public.can_sign_in(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.members)
      or exists (select 1 from public.members where email = lower(trim(p_email)))
      or exists (select 1 from public.invites where email = lower(trim(p_email)));
$$;
grant execute on function public.can_sign_in(text) to anon, authenticated;

-- Yönetici davet eder. Kişi daha önce giriş denemesi yaptıysa (auth kullanıcısı varsa) hemen üye yapılır.
create or replace function public.invite_member(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_user uuid;
begin
  if not public.is_admin() then
    raise exception 'Yalnızca yönetici davet edebilir';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Geçersiz e-posta';
  end if;
  if exists (select 1 from public.members where email = v_email) then
    return 'already_member';
  end if;
  select id into v_user from auth.users where lower(email) = v_email;
  if v_user is not null then
    insert into public.members (user_id, email, display_name, role)
    values (v_user, v_email, split_part(v_email, '@', 1), 'member');
    return 'added';
  end if;
  insert into public.invites (email, invited_by) values (v_email, auth.uid())
  on conflict (email) do nothing;
  return 'invited';
end $$;

-- ───────────────────────── Projeler ve tahtalar ─────────────────────────
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  position    double precision not null default extract(epoch from now()),
  archived_at timestamptz,
  created_by  uuid references auth.users on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.boards (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  position    double precision not null default extract(epoch from now()),
  archived_at timestamptz,
  -- Excalidraw sahnesi: { elements, appState(kısmi) }. Görseller burada DEĞİL, board_files + Storage'da.
  scene       jsonb not null default '{"elements": []}'::jsonb,
  version     integer not null default 0,
  updated_by  uuid references auth.users on delete set null,
  created_by  uuid references auth.users on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index boards_project_idx on public.boards (project_id);

-- Tahtadaki görseller: Excalidraw dosya kimliği → Storage yolu
create table public.board_files (
  board_id     uuid not null references public.boards on delete cascade,
  file_id      text not null,
  storage_path text not null,
  mime_type    text not null,
  created_by   uuid references auth.users on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  primary key (board_id, file_id)
);

-- ───────────────────────── Notlar ve görevler ─────────────────────────
create table public.notes (
  id         uuid primary key default gen_random_uuid(),
  board_id   uuid not null references public.boards on delete cascade,
  title      text not null default '',
  body       text not null default '',
  element_id text,
  created_by uuid references auth.users on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_board_idx on public.notes (board_id);

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(trim(title)) > 0),
  description  text not null default '',
  assignee_id  uuid references public.members (user_id) on delete set null,
  due_at       timestamptz,
  remind_at    timestamptz,
  reminded_at  timestamptz,
  status       text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  board_id     uuid references public.boards on delete set null,
  element_id   text,
  completed_at timestamptz,
  created_by   uuid references auth.users on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index tasks_board_idx on public.tasks (board_id);
create index tasks_assignee_idx on public.tasks (assignee_id);
create index tasks_remind_idx on public.tasks (remind_at) where reminded_at is null and status <> 'done';

-- ───────────────────────── Kullanıcı ayarları ─────────────────────────
create table public.user_settings (
  user_id    uuid primary key references auth.users on delete cascade default auth.uid(),
  auto_note  boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── updated_at tetikleyicisi ─────────────────────────
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();
create trigger notes_touch    before update on public.notes    for each row execute function public.touch_updated_at();
create trigger tasks_touch    before update on public.tasks    for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.user_settings for each row execute function public.touch_updated_at();

-- Görev bitince tamamlanma zamanı
create or replace function public.tasks_completed_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  -- hatırlatma zamanı değişirse yeniden gönderilebilsin
  if tg_op = 'UPDATE' and new.remind_at is distinct from old.remind_at then
    new.reminded_at := null;
  end if;
  return new;
end $$;
create trigger tasks_status before insert or update on public.tasks for each row execute function public.tasks_completed_at();

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.members       enable row level security;
alter table public.invites       enable row level security;
alter table public.projects      enable row level security;
alter table public.boards        enable row level security;
alter table public.board_files   enable row level security;
alter table public.notes         enable row level security;
alter table public.tasks         enable row level security;
alter table public.user_settings enable row level security;

-- Üyeler: ekip birbirini görür; herkes kendi adını, yönetici herkesi düzenler; yalnızca yönetici çıkarır.
create policy members_select on public.members for select to authenticated using (public.is_member());
create policy members_update on public.members for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy members_delete on public.members for delete to authenticated
  using (public.is_admin() and user_id <> auth.uid());

-- Kendi rolünü yükseltmeyi engelle
create or replace function public.members_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role <> old.role and not public.is_admin() then
    raise exception 'Rol değiştirme yetkisi yok';
  end if;
  if new.email <> old.email then
    raise exception 'E-posta değiştirilemez';
  end if;
  return new;
end $$;
create trigger members_guard before update on public.members for each row execute function public.members_guard();

create policy invites_select on public.invites for select to authenticated using (public.is_member());
create policy invites_delete on public.invites for delete to authenticated using (public.is_admin());

-- Ekip verisi: üye olan herkes her şeyi okur/yazar
create policy projects_all    on public.projects    for all to authenticated using (public.is_member()) with check (public.is_member());
create policy boards_all      on public.boards      for all to authenticated using (public.is_member()) with check (public.is_member());
create policy board_files_all on public.board_files for all to authenticated using (public.is_member()) with check (public.is_member());
create policy notes_all       on public.notes       for all to authenticated using (public.is_member()) with check (public.is_member());
create policy tasks_all       on public.tasks       for all to authenticated using (public.is_member()) with check (public.is_member());

create policy settings_own on public.user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- anon hiçbir tabloya erişemez (RLS + politika yok). Yine de açıkça geri al:
revoke all on all tables in schema public from anon;
