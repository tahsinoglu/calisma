-- Güvenlik: "ilk giren yönetici olur" kuralı kaldırıldı. Yönetici e-postası kurulumda
-- invites tablosuna role='admin' ile eklenir; davetsiz hiç kimse giriş yapamaz.
alter table public.invites add column if not exists role text not null default 'member'
  check (role in ('admin', 'member'));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
begin
  select role into v_role from public.invites where email = lower(new.email);
  if v_role is not null then
    insert into public.members (user_id, email, display_name, role)
    values (new.id, lower(new.email), split_part(new.email, '@', 1), v_role)
    on conflict (user_id) do nothing;
    delete from public.invites where email = lower(new.email);
  end if;
  return new;
end $$;

create or replace function public.can_sign_in(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where email = lower(trim(p_email)))
      or exists (select 1 from public.invites where email = lower(trim(p_email)));
$$;
