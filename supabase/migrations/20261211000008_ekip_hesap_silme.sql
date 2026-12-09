-- Hesap silinince (auth.users → profiles → workspace_members zinciri) "son yönetici" kuralı
-- silmeyi engellemesin. Bunun yerine: ekipte kimse kalmadıysa ekip silinir; yönetici
-- kalmadıysa en eski üye yönetici olur.
create or replace function public.workspace_members_keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role <> 'admin')
     and exists (select 1 from public.workspaces where id = old.workspace_id)
     and exists (select 1 from public.profiles where user_id = old.user_id)
     and exists (select 1 from public.workspace_members
                  where workspace_id = old.workspace_id and user_id <> old.user_id)
     and not exists (select 1 from public.workspace_members
                      where workspace_id = old.workspace_id and role = 'admin' and user_id <> old.user_id) then
    raise exception 'Ekipte en az bir yönetici kalmalı. Önce başka birini yönetici yapın ya da ekibi silin.';
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.workspace_members_after_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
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
