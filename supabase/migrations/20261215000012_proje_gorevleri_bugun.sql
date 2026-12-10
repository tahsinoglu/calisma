-- Proje bazlı görevler (tahtasız da olabilir), kişisel "Bugün" listesi, odak süresi.

alter table public.tasks add column if not exists project_id uuid references public.projects(id) on delete cascade;
alter table public.tasks add column if not exists focus_seconds integer not null default 0;
create index if not exists tasks_project_idx on public.tasks (project_id);

-- Mevcut tahtalı görevler projelerini tahtadan alır
update public.tasks t set project_id = b.project_id from public.boards b where t.board_id = b.id and t.project_id is null;

-- Görev tetikleyicisi: tahta → proje; proje → ekip; atanan kişi projeye erişebilmeli (yoksa eklenir)
create or replace function public.tasks_set_ws() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_ws uuid;
begin
  if tg_op = 'UPDATE' and new.workspace_id <> old.workspace_id then
    raise exception 'Görev başka bir ekibe taşınamaz';
  end if;
  if new.board_id is not null then
    new.project_id := (select project_id from public.boards where id = new.board_id);
  end if;
  if new.project_id is not null then
    select workspace_id into v_ws from public.projects where id = new.project_id;
    if new.workspace_id is null then new.workspace_id := v_ws; end if;
    if v_ws is distinct from new.workspace_id then
      raise exception 'Görev ile proje aynı ekipte olmalı';
    end if;
  end if;
  if new.assignee_id is not null and not exists (
       select 1 from public.workspace_members
        where workspace_id = new.workspace_id and user_id = new.assignee_id) then
    raise exception 'Görev yalnızca ekip üyelerine atanabilir';
  end if;
  if new.assignee_id is not null and new.project_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id or new.project_id is distinct from old.project_id)
     and not public.user_can_access_project(new.assignee_id, new.project_id) then
    insert into public.project_members (project_id, user_id, added_by)
    values (new.project_id, new.assignee_id, auth.uid()) on conflict do nothing;
  end if;
  return new;
end $$;

drop policy if exists tasks_all on public.tasks;
create policy tasks_all on public.tasks for all to authenticated
  using (case when project_id is not null then public.can_access_project(project_id)
              else public.is_ws_member(workspace_id) end)
  with check (case when project_id is not null then public.can_access_project(project_id)
                   else public.is_ws_member(workspace_id) end);

-- Projeden çıkarılan kişinin o projedeki atamaları kaldırılır (artık project_id ile)
create or replace function public.project_members_after_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.user_can_access_project(old.user_id, old.project_id) then
    update public.tasks set assignee_id = null
     where project_id = old.project_id and assignee_id = old.user_id;
    delete from public.my_day d using public.tasks t
     where d.task_id = t.id and t.project_id = old.project_id and d.user_id = old.user_id;
  end if;
  return old;
end $$;

-- Kişisel "Bugün" listesi
create table if not exists public.my_day (
  user_id    uuid not null references public.profiles(user_id) on delete cascade default auth.uid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  day        date not null,
  position   double precision not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, task_id)
);
alter table public.my_day enable row level security;
-- Yalnız kendi listesi; görev de görülebilir olmalı (alt sorgu görevlerin RLS'ine tabidir)
create policy my_day_own on public.my_day for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.tasks t where t.id = task_id));

-- Odak süresi ekle (yalnızca görülebilen göreve)
create or replace function public.add_focus_time(p_task uuid, p_seconds integer) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.tasks set focus_seconds = focus_seconds + greatest(0, least(p_seconds, 86400)) where id = p_task;
end $$;
revoke all on function public.add_focus_time(uuid, integer) from public, anon;
grant execute on function public.add_focus_time(uuid, integer) to authenticated;
