-- Proje düzeyinde erişim: ekip yöneticileri tüm projeleri görür, üyeler yalnızca eklendikleri projeleri.
-- Tahtaya bağlı olmayan (genel) görevler ekipteki herkese açık kalır.

create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(user_id) on delete cascade,
  added_by   uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index if not exists project_members_user_idx on public.project_members (user_id);
alter table public.project_members enable row level security;

-- Bekleyen davette hangi projelere ekleneceği
alter table public.workspace_invites add column if not exists project_ids uuid[] not null default '{}';

-- Mevcut üyeler mevcut projelerde kalır (bugünkü görünüm değişmesin)
insert into public.project_members (project_id, user_id)
select p.id, m.user_id
  from public.projects p join public.workspace_members m on m.workspace_id = p.workspace_id
on conflict do nothing;

-- ───────────────────────── Yardımcılar ─────────────────────────
create or replace function public.can_access_project(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
      join public.workspace_members m on m.workspace_id = p.workspace_id and m.user_id = auth.uid()
     where p.id = p_project
       and (m.role = 'admin'
            or exists (select 1 from public.project_members pm
                        where pm.project_id = p.id and pm.user_id = auth.uid())));
$$;

create or replace function public.can_access_board(p_board uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_access_project((select project_id from public.boards where id = p_board));
$$;

-- Belirli bir kişinin projeye erişimi (görev atamasında kullanılır)
create or replace function public.user_can_access_project(p_user uuid, p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
      join public.workspace_members m on m.workspace_id = p.workspace_id and m.user_id = p_user
     where p.id = p_project
       and (m.role = 'admin'
            or exists (select 1 from public.project_members pm
                        where pm.project_id = p.id and pm.user_id = p_user)));
$$;

revoke all on function public.can_access_project(uuid) from public, anon;
revoke all on function public.can_access_board(uuid) from public, anon;
revoke all on function public.user_can_access_project(uuid, uuid) from public, anon;
grant execute on function public.can_access_project(uuid) to authenticated;
grant execute on function public.can_access_board(uuid) to authenticated;
grant execute on function public.user_can_access_project(uuid, uuid) to authenticated;

-- ───────────────────────── Kurallar (RLS) ─────────────────────────
drop policy if exists projects_all on public.projects;
-- Kuran kişi de görür (ekleme sonrası satır geri okunurken üyelik henüz eklenmemiş olabilir)
create policy projects_select on public.projects for select to authenticated
  using (public.can_access_project(id) or (created_by = auth.uid() and public.is_ws_member(workspace_id)));
create policy projects_insert on public.projects for insert to authenticated
  with check (public.is_ws_member(workspace_id));
create policy projects_update on public.projects for update to authenticated
  using (public.can_access_project(id)) with check (public.is_ws_member(workspace_id));
create policy projects_delete on public.projects for delete to authenticated
  using (public.can_access_project(id));

drop policy if exists boards_all on public.boards;
create policy boards_all on public.boards for all to authenticated
  using (public.can_access_project(project_id)) with check (public.can_access_project(project_id));

drop policy if exists notes_all on public.notes;
create policy notes_all on public.notes for all to authenticated
  using (public.can_access_board(board_id)) with check (public.can_access_board(board_id));

drop policy if exists tasks_all on public.tasks;
create policy tasks_all on public.tasks for all to authenticated
  using (case when board_id is null then public.is_ws_member(workspace_id) else public.can_access_board(board_id) end)
  with check (case when board_id is null then public.is_ws_member(workspace_id) else public.can_access_board(board_id) end);

drop policy if exists board_files_all on public.board_files;
create policy board_files_all on public.board_files for all to authenticated
  using (public.can_access_board(board_id)) with check (public.can_access_board(board_id));

create policy pm_select on public.project_members for select to authenticated
  using (public.can_access_project(project_id));
create policy pm_insert on public.project_members for insert to authenticated
  with check (public.can_access_project(project_id));
create policy pm_delete on public.project_members for delete to authenticated
  using (public.can_access_project(project_id) or user_id = auth.uid());

create or replace function public.can_read_board_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.board_files f
                  where f.storage_path = p_path and public.can_access_board(f.board_id));
$$;

create or replace function public.can_use_board_channel(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_topic is null or p_topic not like 'board:%' then return false; end if;
  begin
    v_id := substring(p_topic from 7)::uuid;
  exception when others then
    return false;
  end;
  return public.can_access_board(v_id);
end $$;

-- ───────────────────────── Tetikleyiciler ─────────────────────────
-- Projeyi kuran otomatik üye olur
create or replace function public.projects_add_creator() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.project_members (project_id, user_id, added_by)
    values (new.id, auth.uid(), auth.uid()) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists projects_add_creator on public.projects;
create trigger projects_add_creator after insert on public.projects
  for each row execute function public.projects_add_creator();

-- Proje üyesi aynı ekipte olmalı; eklenen kişiye bildirim gider
create or replace function public.project_members_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_name text;
  v_who text;
begin
  select workspace_id, name into v_ws, v_name from public.projects where id = new.project_id;
  if not exists (select 1 from public.workspace_members where workspace_id = v_ws and user_id = new.user_id) then
    raise exception 'Projeye yalnızca ekip üyeleri eklenebilir';
  end if;
  new.added_by := coalesce(auth.uid(), new.added_by);
  if auth.uid() is not null and new.user_id <> auth.uid() then
    select coalesce(nullif(display_name, ''), email) into v_who from public.profiles where user_id = auth.uid();
    insert into public.notification_queue (user_id, kind, title, body, url, tag)
    values (new.user_id, 'invite', 'Yeni proje: ' || v_name, coalesce(v_who, 'Biri') || ' seni projeye ekledi',
            '/?w=' || v_ws, 'proje-' || new.project_id);
  end if;
  return new;
end $$;
drop trigger if exists project_members_check on public.project_members;
create trigger project_members_check before insert on public.project_members
  for each row execute function public.project_members_check();

-- Projeden çıkarılan kişinin o projedeki görev atamaları kaldırılır
create or replace function public.project_members_after_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.user_can_access_project(old.user_id, old.project_id) then
    update public.tasks t set assignee_id = null
      from public.boards b
     where t.board_id = b.id and b.project_id = old.project_id and t.assignee_id = old.user_id;
  end if;
  return old;
end $$;
drop trigger if exists project_members_after_delete on public.project_members;
create trigger project_members_after_delete after delete on public.project_members
  for each row execute function public.project_members_after_delete();

-- Ekipten çıkan kişi o ekibin projelerinden de çıkar
create or replace function public.workspace_members_after_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.project_members pm using public.projects p
   where pm.project_id = p.id and p.workspace_id = old.workspace_id and pm.user_id = old.user_id;
  update public.tasks set assignee_id = null
   where workspace_id = old.workspace_id and assignee_id = old.user_id;
  if exists (select 1 from public.workspaces where id = old.workspace_id) then
    if not exists (select 1 from public.workspace_members where workspace_id = old.workspace_id) then
      delete from public.workspaces where id = old.workspace_id;
    elsif not exists (select 1 from public.workspace_members where workspace_id = old.workspace_id and role = 'admin') then
      update public.workspace_members set role = 'admin'
       where workspace_id = old.workspace_id
         and user_id = (select user_id from public.workspace_members
                         where workspace_id = old.workspace_id order by created_at limit 1);
    end if;
  end if;
  return old;
end $$;

-- Görev: atanan kişi tahtanın projesine erişebilmeli
create or replace function public.tasks_set_ws() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_project uuid;
begin
  if tg_op = 'UPDATE' and new.workspace_id <> old.workspace_id then
    raise exception 'Görev başka bir ekibe taşınamaz';
  end if;
  if new.workspace_id is null and new.board_id is not null then
    new.workspace_id := (select workspace_id from public.boards where id = new.board_id);
  end if;
  if new.board_id is not null then
    select project_id into v_project from public.boards where id = new.board_id;
    if (select workspace_id from public.boards where id = new.board_id) is distinct from new.workspace_id then
      raise exception 'Görev ile tahta aynı ekipte olmalı';
    end if;
  end if;
  if new.assignee_id is not null and not exists (
       select 1 from public.workspace_members
        where workspace_id = new.workspace_id and user_id = new.assignee_id) then
    raise exception 'Görev yalnızca ekip üyelerine atanabilir';
  end if;
  if new.assignee_id is not null and v_project is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id or new.board_id is distinct from old.board_id)
     and not public.user_can_access_project(new.assignee_id, v_project) then
    -- Atanan kişi projede yoksa projeye eklenir (atayan kişinin projeye erişimi RLS ile zaten var)
    insert into public.project_members (project_id, user_id, added_by)
    values (v_project, new.assignee_id, auth.uid()) on conflict do nothing;
  end if;
  return new;
end $$;

-- ───────────────────────── Davet ─────────────────────────
-- p_projects: kişinin ekleneceği projeler (boşsa yalnız ekibe katılır, genel görevleri görür).
-- Yönetici herkesi ekibe davet edebilir; üye, erişebildiği projelere kişi ekleyebilir.
drop function if exists public.invite_to_workspace(uuid, text);
create or replace function public.invite_to_workspace(p_ws uuid, p_email text, p_projects uuid[] default '{}')
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_user  uuid;
  v_ws_name text;
  v_who text;
  v_p uuid;
  v_projects uuid[] := coalesce(p_projects, '{}');
begin
  if not public.is_ws_member(p_ws) then
    raise exception 'Bu ekibin üyesi değilsiniz';
  end if;
  foreach v_p in array v_projects loop
    if not exists (select 1 from public.projects where id = v_p and workspace_id = p_ws)
       or not public.can_access_project(v_p) then
      raise exception 'Bu projeye kişi ekleyemezsiniz';
    end if;
  end loop;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Geçersiz e-posta';
  end if;
  select user_id into v_user from public.profiles where email = v_email;

  if v_user is not null and exists (select 1 from public.workspace_members where workspace_id = p_ws and user_id = v_user) then
    -- Zaten ekipte: yalnızca projelere ekle
    insert into public.project_members (project_id, user_id, added_by)
    select unnest(v_projects), v_user, auth.uid() on conflict do nothing;
    return 'already_member';
  end if;

  -- Ekibe yeni kişi: yöneticiler, ya da en az bir projeye ekleyen üyeler
  if not public.is_ws_admin(p_ws) and cardinality(v_projects) = 0 then
    raise exception 'Ekibe kişi eklemek için en az bir proje seçin (ya da yöneticiye başvurun)';
  end if;
  if (select count(*) from public.workspace_members where workspace_id = p_ws)
     + (select count(*) from public.workspace_invites where workspace_id = p_ws) >= 50 then
    raise exception 'Bir ekipte en fazla 50 kişi olabilir';
  end if;

  if v_user is not null then
    insert into public.workspace_members (workspace_id, user_id, role) values (p_ws, v_user, 'member');
    select name into v_ws_name from public.workspaces where id = p_ws;
    select coalesce(nullif(display_name, ''), email) into v_who from public.profiles where user_id = auth.uid();
    if cardinality(v_projects) = 0 then
      insert into public.notification_queue (user_id, kind, title, body, url, tag)
      values (v_user, 'invite', 'Yeni ekip: ' || v_ws_name, coalesce(v_who, 'Biri') || ' seni ekibe ekledi',
              '/?w=' || p_ws, 'ekip-' || p_ws);
    end if;
    insert into public.project_members (project_id, user_id, added_by)
    select unnest(v_projects), v_user, auth.uid() on conflict do nothing;
    return 'added';
  end if;

  insert into public.workspace_invites (workspace_id, email, invited_by, project_ids)
  values (p_ws, v_email, auth.uid(), v_projects)
  on conflict (workspace_id, email) do update
    set project_ids = (select array_agg(distinct x) from unnest(public.workspace_invites.project_ids || excluded.project_ids) x);
  return 'invited';
end $$;
revoke all on function public.invite_to_workspace(uuid, text, uuid[]) from public, anon;
grant execute on function public.invite_to_workspace(uuid, text, uuid[]) to authenticated;

-- Yeni kullanıcı: davetteki projelere de eklenir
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
  else
    insert into public.project_members (project_id, user_id, added_by)
    select distinct pid, new.id, i.invited_by
      from public.workspace_invites i, unnest(i.project_ids) pid
     where i.email = v_email and exists (select 1 from public.projects p where p.id = pid and p.workspace_id = i.workspace_id)
    on conflict do nothing;
  end if;

  delete from public.workspace_invites where email = v_email;
  return new;
end $$;

-- Davetler: üyeler de projelerine yaptıkları davetleri görsün/iptal etsin
drop policy if exists wi_delete on public.workspace_invites;
create policy wi_delete on public.workspace_invites for delete to authenticated
  using (public.is_ws_admin(workspace_id) or invited_by = auth.uid());
