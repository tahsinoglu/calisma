-- musved — Açık kayıt ve çoklu ekip
--  * Herkes e-postasıyla kaydolabilir. Kaydolan kişiye kendi ekibi açılır;
--    bir ekibe davet edilmişse doğrudan o ekibe katılır.
--  * Bir kişi birden çok ekipte olabilir. Her ekibin verisi (projeler, tahtalar,
--    notlar, görevler, görseller) yalnızca o ekibin üyelerine görünür.
--  * Eski tek-ekip yapısı (members / invites) yeni tablolara taşınır ve kaldırılır.

-- ───────────────────────── Profiller ─────────────────────────
create table public.profiles (
  user_id      uuid primary key references auth.users on delete cascade,
  email        text not null unique,
  display_name text not null default '',
  created_at   timestamptz not null default now()
);

insert into public.profiles (user_id, email, display_name, created_at)
select user_id, email, display_name, created_at from public.members;
-- Ekipte olmayan eski giriş denemeleri de profil alsın
insert into public.profiles (user_id, email, display_name)
select id, lower(email), split_part(lower(email), '@', 1) from auth.users
on conflict do nothing;

-- ───────────────────────── Ekipler ─────────────────────────
create table public.workspaces (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 60),
  created_by uuid references auth.users on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id      uuid not null references public.profiles on delete cascade,
  role         text not null default 'member' check (role in ('admin', 'member')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

create table public.workspace_invites (
  workspace_id uuid not null references public.workspaces on delete cascade,
  email        text not null,
  role         text not null default 'member' check (role in ('admin', 'member')),
  invited_by   uuid references auth.users on delete set null,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, email)
);
create index workspace_invites_email_idx on public.workspace_invites (email);

-- Mevcut ekip → ilk ekip
do $$
declare
  v_ws uuid;
begin
  if exists (select 1 from public.members) then
    insert into public.workspaces (name, created_by)
    values ('Ekibimiz', (select user_id from public.members where role = 'admin' order by created_at limit 1))
    returning id into v_ws;
    insert into public.workspace_members (workspace_id, user_id, role, created_at)
    select v_ws, user_id, role, created_at from public.members;
    insert into public.workspace_invites (workspace_id, email, role, invited_by, created_at)
    select v_ws, email, role, invited_by, created_at from public.invites;
  end if;
end $$;

-- ───────────────────────── Yardımcılar ─────────────────────────
create or replace function public.is_ws_member(p_ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members where workspace_id = p_ws and user_id = auth.uid());
$$;

create or replace function public.is_ws_admin(p_ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members
                  where workspace_id = p_ws and user_id = auth.uid() and role = 'admin');
$$;

-- Aynı ekipte olduğum kişi mi?
create or replace function public.shares_workspace(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members a
                   join public.workspace_members b on b.workspace_id = a.workspace_id
                  where a.user_id = auth.uid() and b.user_id = p_user);
$$;

-- ───────────────────────── Verilere ekip kimliği ─────────────────────────
alter table public.projects add column workspace_id uuid references public.workspaces on delete cascade;
alter table public.boards   add column workspace_id uuid references public.workspaces on delete cascade;
alter table public.notes    add column workspace_id uuid references public.workspaces on delete cascade;
alter table public.tasks    add column workspace_id uuid references public.workspaces on delete cascade;

update public.projects set workspace_id = (select id from public.workspaces order by created_at limit 1);
update public.boards b set workspace_id = p.workspace_id from public.projects p where p.id = b.project_id;
update public.notes n set workspace_id = b.workspace_id from public.boards b where b.id = n.board_id;
update public.tasks t set workspace_id = coalesce(
  (select b.workspace_id from public.boards b where b.id = t.board_id),
  (select id from public.workspaces order by created_at limit 1));

alter table public.projects alter column workspace_id set not null;
alter table public.boards   alter column workspace_id set not null;
alter table public.notes    alter column workspace_id set not null;
alter table public.tasks    alter column workspace_id set not null;
create index projects_ws_idx on public.projects (workspace_id);
create index boards_ws_idx   on public.boards (workspace_id);
create index notes_ws_idx    on public.notes (workspace_id);
create index tasks_ws_idx    on public.tasks (workspace_id);
create index board_files_path_idx on public.board_files (storage_path);

-- Tahta/not/görev ekip kimliğini üst kayıttan alır; ekipler arası taşıma yapılamaz
create or replace function public.boards_set_ws() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from public.projects where id = new.project_id;
  if tg_op = 'UPDATE' and v_ws is distinct from old.workspace_id then
    raise exception 'Tahta başka bir ekibin projesine taşınamaz';
  end if;
  new.workspace_id := v_ws;
  return new;
end $$;
create trigger boards_set_ws before insert or update of project_id, workspace_id on public.boards
  for each row execute function public.boards_set_ws();

create or replace function public.projects_lock_ws() returns trigger
language plpgsql as $$
begin
  if new.workspace_id <> old.workspace_id then
    raise exception 'Proje başka bir ekibe taşınamaz';
  end if;
  return new;
end $$;
create trigger projects_lock_ws before update of workspace_id on public.projects
  for each row execute function public.projects_lock_ws();

create or replace function public.notes_set_ws() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.workspace_id := (select workspace_id from public.boards where id = new.board_id);
  return new;
end $$;
create trigger notes_set_ws before insert or update of board_id, workspace_id on public.notes
  for each row execute function public.notes_set_ws();

create or replace function public.tasks_set_ws() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.workspace_id <> old.workspace_id then
    raise exception 'Görev başka bir ekibe taşınamaz';
  end if;
  if new.workspace_id is null and new.board_id is not null then
    new.workspace_id := (select workspace_id from public.boards where id = new.board_id);
  end if;
  if new.board_id is not null then
    if (select workspace_id from public.boards where id = new.board_id) is distinct from new.workspace_id then
      raise exception 'Görev ile tahta aynı ekipte olmalı';
    end if;
  end if;
  if new.assignee_id is not null and not exists (
       select 1 from public.workspace_members
        where workspace_id = new.workspace_id and user_id = new.assignee_id) then
    raise exception 'Görev yalnızca ekip üyelerine atanabilir';
  end if;
  return new;
end $$;
create trigger tasks_set_ws before insert or update of board_id, workspace_id, assignee_id on public.tasks
  for each row execute function public.tasks_set_ws();

create trigger workspaces_touch before update on public.workspaces
  for each row execute function public.touch_updated_at();

-- ───────────────────────── Eski tablolardan bağımsızlaş ─────────────────────────
alter table public.tasks drop constraint tasks_assignee_id_fkey;
alter table public.tasks add constraint tasks_assignee_id_fkey
  foreign key (assignee_id) references public.profiles (user_id) on delete set null;
alter table public.push_subscriptions drop constraint push_subscriptions_user_id_fkey;
alter table public.push_subscriptions add constraint push_subscriptions_user_id_fkey
  foreign key (user_id) references public.profiles (user_id) on delete cascade;
alter table public.notification_queue drop constraint notification_queue_user_id_fkey;
alter table public.notification_queue add constraint notification_queue_user_id_fkey
  foreign key (user_id) references public.profiles (user_id) on delete cascade;
alter table public.morning_log drop constraint morning_log_user_id_fkey;
alter table public.morning_log add constraint morning_log_user_id_fkey
  foreign key (user_id) references public.profiles (user_id) on delete cascade;

-- Ekipten çıkan kişinin o ekipteki görevleri atanmamış kalsın
create or replace function public.workspace_members_after_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set assignee_id = null
   where workspace_id = old.workspace_id and assignee_id = old.user_id;
  return old;
end $$;

-- Ekipte en az bir yönetici kalmalı (ekip silinirken hariç)
create or replace function public.workspace_members_keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role <> 'admin')
     and exists (select 1 from public.workspaces where id = old.workspace_id)
     and not exists (select 1 from public.workspace_members
                      where workspace_id = old.workspace_id and role = 'admin' and user_id <> old.user_id) then
    raise exception 'Ekipte en az bir yönetici kalmalı. Önce başka birini yönetici yapın ya da ekibi silin.';
  end if;
  return coalesce(new, old);
end $$;
create trigger workspace_members_keep_admin before update of role or delete on public.workspace_members
  for each row execute function public.workspace_members_keep_admin();
create trigger workspace_members_after_delete after delete on public.workspace_members
  for each row execute function public.workspace_members_after_delete();

-- ───────────────────────── Kayıt ─────────────────────────
-- Yeni kullanıcı: profil + bekleyen davetlerdeki ekiplere katıl; davet yoksa kendi ekibini aç.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(new.email);
  v_name  text := split_part(lower(new.email), '@', 1);
  v_ws    uuid;
begin
  insert into public.profiles (user_id, email, display_name)
  values (new.id, v_email, v_name)
  on conflict (user_id) do nothing;

  insert into public.workspace_members (workspace_id, user_id, role)
  select workspace_id, new.id, role from public.workspace_invites where email = v_email
  on conflict do nothing;

  if not found then
    insert into public.workspaces (name, created_by) values (initcap(v_name) || ' ekibi', new.id)
    returning id into v_ws;
    insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, new.id, 'admin');
  end if;

  delete from public.workspace_invites where email = v_email;
  return new;
end $$;

-- Ekip oluştur (kurucu yönetici olur)
create or replace function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_ws uuid;
begin
  if auth.uid() is null then raise exception 'Giriş yapın'; end if;
  if (select count(*) from public.workspace_members where user_id = auth.uid() and role = 'admin') >= 20 then
    raise exception 'En fazla 20 ekip kurabilirsiniz';
  end if;
  insert into public.workspaces (name, created_by) values (trim(p_name), auth.uid()) returning id into v_ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, auth.uid(), 'admin');
  return v_ws;
end $$;
revoke all on function public.create_workspace(text) from public, anon;
grant execute on function public.create_workspace(text) to authenticated;

-- Davet: kişi zaten kayıtlıysa hemen eklenir (ve bildirim gider), değilse davet bekler.
create or replace function public.invite_to_workspace(p_ws uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_user  uuid;
  v_ws_name text;
  v_who text;
begin
  if not public.is_ws_admin(p_ws) then
    raise exception 'Yalnızca ekip yöneticisi davet edebilir';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Geçersiz e-posta';
  end if;
  if (select count(*) from public.workspace_members where workspace_id = p_ws)
     + (select count(*) from public.workspace_invites where workspace_id = p_ws) >= 50 then
    raise exception 'Bir ekipte en fazla 50 kişi olabilir';
  end if;
  select user_id into v_user from public.profiles where email = v_email;
  if v_user is not null then
    if exists (select 1 from public.workspace_members where workspace_id = p_ws and user_id = v_user) then
      return 'already_member';
    end if;
    insert into public.workspace_members (workspace_id, user_id, role) values (p_ws, v_user, 'member');
    select name into v_ws_name from public.workspaces where id = p_ws;
    select coalesce(nullif(display_name, ''), email) into v_who from public.profiles where user_id = auth.uid();
    insert into public.notification_queue (user_id, kind, title, body, url, tag)
    values (v_user, 'invite', 'Yeni ekip: ' || v_ws_name, coalesce(v_who, 'Biri') || ' seni ekibe ekledi',
            '/?w=' || p_ws, 'ekip-' || p_ws);
    return 'added';
  end if;
  insert into public.workspace_invites (workspace_id, email, invited_by) values (p_ws, v_email, auth.uid())
  on conflict do nothing;
  return 'invited';
end $$;
revoke all on function public.invite_to_workspace(uuid, text) from public, anon;
grant execute on function public.invite_to_workspace(uuid, text) to authenticated;

alter table public.notification_queue drop constraint notification_queue_kind_check;
alter table public.notification_queue add constraint notification_queue_kind_check
  check (kind in ('assign', 'remind', 'morning', 'test', 'invite'));

-- ───────────────────────── Bildirim fonksiyonlarını güncelle ─────────────────────────
create or replace function public.tasks_notify_assign()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_who text;
  v_body text;
begin
  if new.assignee_id is null or new.status = 'done' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.assignee_id is not distinct from new.assignee_id then
    return new;
  end if;
  if new.assignee_id = auth.uid() then
    return new;
  end if;
  if not coalesce((select notify_assign from public.user_settings where user_id = new.assignee_id), true) then
    return new;
  end if;
  select coalesce(nullif(display_name, ''), email) into v_who from public.profiles where user_id = auth.uid();
  v_body := coalesce(v_who, 'Biri') || ' sana atadı';
  if new.due_at is not null then
    v_body := v_body || ' · son tarih ' ||
      to_char(new.due_at at time zone 'Europe/Istanbul', 'DD.MM HH24:MI');
  end if;
  insert into public.notification_queue (user_id, kind, title, body, url, tag)
  values (new.assignee_id, 'assign', 'Yeni görev: ' || new.title, v_body,
          '/gorevler?v=tum&g=' || new.id || '&w=' || new.workspace_id, 'gorev-' || new.id);
  return new;
end;
$$;

create or replace function public.enqueue_due_notifications()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_count integer := 0;
  v_n integer;
  v_now_local timestamp := now() at time zone 'Europe/Istanbul';
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  r record;
begin
  with due as (
    update public.tasks t
       set reminded_at = now()
     where t.remind_at <= now()
       and t.reminded_at is null
       and t.status <> 'done'
       and t.remind_at > now() - interval '1 day'
    returning t.id, t.title, t.due_at, t.workspace_id, coalesce(t.assignee_id, t.created_by) as uid
  )
  insert into public.notification_queue (user_id, kind, title, body, url, tag)
  select d.uid, 'remind', 'Hatırlatma: ' || d.title,
         case when d.due_at is null then 'Görevi açmak için dokunun'
              else 'Son tarih ' || to_char(d.due_at at time zone 'Europe/Istanbul', 'DD.MM HH24:MI') end,
         '/gorevler?v=tum&g=' || d.id || '&w=' || d.workspace_id, 'gorev-' || d.id
    from due d
   where d.uid is not null
     and exists (select 1 from public.workspace_members m where m.user_id = d.uid and m.workspace_id = d.workspace_id)
     and coalesce((select notify_remind from public.user_settings s where s.user_id = d.uid), true);
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  if v_now_local::time >= time '08:30' and v_now_local::time < time '10:00' then
    for r in
      select p.user_id
        from public.profiles p
       where exists (select 1 from public.push_subscriptions s where s.user_id = p.user_id)
         and coalesce((select notify_morning from public.user_settings s where s.user_id = p.user_id), true)
         and not exists (select 1 from public.morning_log l where l.user_id = p.user_id and l.day = v_today)
    loop
      insert into public.morning_log (user_id, day) values (r.user_id, v_today) on conflict do nothing;
      insert into public.notification_queue (user_id, kind, title, body, url, tag)
      select r.user_id, 'morning',
             case when count(*) filter (where (t.due_at at time zone 'Europe/Istanbul')::date = v_today) > 0
                  then 'Bugün ' || count(*) filter (where (t.due_at at time zone 'Europe/Istanbul')::date = v_today) || ' görevin var'
                  else 'Gecikmiş ' || count(*) || ' görevin var' end,
             string_agg(t.title, ' · ' order by t.due_at),
             '/gorevler', 'sabah-ozeti'
        from public.tasks t
       where t.assignee_id = r.user_id
         and t.status <> 'done'
         and t.due_at is not null
         and (t.due_at at time zone 'Europe/Istanbul')::date <= v_today
      having count(*) > 0;
      get diagnostics v_n = row_count;
      v_count := v_count + v_n;
    end loop;
  end if;

  return v_count;
end;
$$;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Yetkisiz';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, p_user_agent)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;

create or replace function public.send_test_notification()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Yetkisiz';
  end if;
  insert into public.notification_queue (user_id, kind, title, body, url, tag)
  values (auth.uid(), 'test', 'musved', 'Bildirimler bu cihazda çalışıyor.', '/ayarlar', 'deneme');
end;
$$;

create or replace function public.save_board(p_board_id uuid, p_scene jsonb, p_base_version integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_old  public.boards;
  v_name text;
  v_new  integer;
begin
  select * into v_old from public.boards where id = p_board_id for update;
  if not found then
    raise exception 'Tahta bulunamadı';
  end if;

  update public.boards
     set scene = p_scene,
         version = v_old.version + 1,
         updated_by = auth.uid(),
         updated_at = now()
   where id = p_board_id
  returning version into v_new;

  if v_old.version <> p_base_version and v_old.updated_by is distinct from auth.uid() then
    select coalesce(nullif(display_name, ''), email) into v_name
      from public.profiles where user_id = v_old.updated_by;
    return jsonb_build_object('version', v_new, 'conflict', true,
                              'other_name', v_name, 'other_at', v_old.updated_at);
  end if;
  return jsonb_build_object('version', v_new, 'conflict', false);
end $$;

-- ───────────────────────── Eski yapıyı kaldır ─────────────────────────
drop policy if exists "kendi abonelikleri" on public.push_subscriptions;
drop function if exists public.invite_member(text);
drop function if exists public.can_sign_in(text);
drop table public.invites;
drop table public.members cascade;  -- members_select vb. politikalar ve members_guard ile birlikte
drop function if exists public.members_guard();

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.profiles          enable row level security;
alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.shares_workspace(user_id));
create policy profiles_update on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.profiles_guard() returns trigger
language plpgsql as $$
begin
  if new.email <> old.email or new.user_id <> old.user_id then
    raise exception 'E-posta değiştirilemez';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.profiles_guard();

create policy workspaces_select on public.workspaces for select to authenticated using (public.is_ws_member(id));
create policy workspaces_update on public.workspaces for update to authenticated
  using (public.is_ws_admin(id)) with check (public.is_ws_admin(id));
create policy workspaces_delete on public.workspaces for delete to authenticated using (public.is_ws_admin(id));

create policy wm_select on public.workspace_members for select to authenticated using (public.is_ws_member(workspace_id));
create policy wm_update on public.workspace_members for update to authenticated
  using (public.is_ws_admin(workspace_id)) with check (public.is_ws_admin(workspace_id));
-- Yönetici başkasını çıkarır; herkes kendisi ayrılabilir
create policy wm_delete on public.workspace_members for delete to authenticated
  using (public.is_ws_admin(workspace_id) or user_id = auth.uid());

create policy wi_select on public.workspace_invites for select to authenticated using (public.is_ws_member(workspace_id));
create policy wi_delete on public.workspace_invites for delete to authenticated using (public.is_ws_admin(workspace_id));

-- Ekip verisi
drop policy if exists projects_all on public.projects;
drop policy if exists boards_all on public.boards;
drop policy if exists board_files_all on public.board_files;
drop policy if exists notes_all on public.notes;
drop policy if exists tasks_all on public.tasks;

create policy projects_all on public.projects for all to authenticated
  using (public.is_ws_member(workspace_id)) with check (public.is_ws_member(workspace_id));
create policy boards_all on public.boards for all to authenticated
  using (public.is_ws_member(workspace_id)) with check (public.is_ws_member(workspace_id));
create policy notes_all on public.notes for all to authenticated
  using (public.is_ws_member(workspace_id)) with check (public.is_ws_member(workspace_id));
create policy tasks_all on public.tasks for all to authenticated
  using (public.is_ws_member(workspace_id)) with check (public.is_ws_member(workspace_id));
create policy board_files_all on public.board_files for all to authenticated
  using (public.is_ws_member((select b.workspace_id from public.boards b where b.id = board_id)))
  with check (public.is_ws_member((select b.workspace_id from public.boards b where b.id = board_id)));

create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────────────────── Storage ─────────────────────────
-- Görsel dosyaları içerik özetiyle adlandırılır. Okuma: dosya, üyesi olduğum bir ekibin
-- tahtasında kullanılıyorsa. Yükleme: giriş yapmış herkes (üzerine yazma ve silme yok).
drop policy if exists board_files_read on storage.objects;
drop policy if exists board_files_insert on storage.objects;
drop policy if exists board_files_update on storage.objects;
drop policy if exists board_files_delete on storage.objects;

create or replace function public.can_read_board_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.board_files f
      join public.boards b on b.id = f.board_id
      join public.workspace_members m on m.workspace_id = b.workspace_id and m.user_id = auth.uid()
     where f.storage_path = p_path);
$$;

create policy board_files_read on storage.objects for select to authenticated
  using (bucket_id = 'board-files' and public.can_read_board_file(name));
create policy board_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'board-files');

drop function if exists public.is_member();
drop function if exists public.is_admin();

revoke all on all tables in schema public from anon;
