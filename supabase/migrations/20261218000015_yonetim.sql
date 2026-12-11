-- musved — gizli yönetici paneli (/yonetim)
-- * app_admins: paneli görebilen kullanıcılar (kimlik koda yazılmaz; SQL ile eklenir:
--     insert into public.app_admins(user_id) values ('<auth kullanıcı id>');)
-- * admin_settings: bildirim ayarları (Resend anahtarı yalnız sunucuda okunur, panele geri dönmez)
-- * admin_* fonksiyonları: yalnız yönetici çağırabilir, ayrıntılı istatistik döndürür
-- * Yeni kayıt olunca admin-notify fonksiyonu tetiklenir ve yöneticiye e-posta gider

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
-- politika yok: istemciden okunamaz/yazılamaz

create table if not exists public.admin_settings (
  id int primary key default 1 check (id = 1),
  notify_signup boolean not null default true,
  notify_email text,
  resend_key text,
  mail_from text,
  last_mail_at timestamptz,
  last_mail_status text,
  updated_at timestamptz not null default now()
);
insert into public.admin_settings (id) values (1) on conflict do nothing;
alter table public.admin_settings enable row level security;

create or replace function public.is_app_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

create or replace function public._admin_guard() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
end $$;
revoke all on function public._admin_guard() from public, anon, authenticated;

-- Genel bakış
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public._admin_guard();
  select jsonb_build_object(
    'users',        (select count(*) from auth.users),
    'users_7d',     (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'users_30d',    (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'active_7d',    (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'active_today', (select count(distinct u) from (
                       select updated_by u from public.boards where updated_at > now() - interval '1 day'
                       union all select created_by from public.tasks where created_at > now() - interval '1 day'
                       union all select created_by from public.notes where created_at > now() - interval '1 day') x where u is not null),
    'workspaces',   (select count(*) from public.workspaces),
    'projects',     (select count(*) from public.projects where archived_at is null),
    'boards',       (select count(*) from public.boards where archived_at is null),
    'tasks',        (select count(*) from public.tasks),
    'tasks_done',   (select count(*) from public.tasks where status = 'done'),
    'notes',        (select count(*) from public.notes),
    'images',       (select count(*) from public.board_files),
    'claude',       (select count(*) from public.claude_requests),
    'push_devices', (select count(*) from public.push_subscriptions),
    'push_users',   (select count(distinct user_id) from public.push_subscriptions),
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'd', d::date,
        'signups', (select count(*) from auth.users where created_at::date = d::date),
        'boards',  (select count(*) from public.boards where created_at::date = d::date),
        'tasks',   (select count(*) from public.tasks where created_at::date = d::date),
        'active',  (select count(distinct u) from (
                      select updated_by u from public.boards where updated_at::date = d::date
                      union all select created_by from public.tasks where created_at::date = d::date
                      union all select created_by from public.notes where created_at::date = d::date) x where u is not null)
      ) order by d), '[]'::jsonb)
      from generate_series(current_date - 29, current_date, interval '1 day') d)
  ) into r;
  return r;
end $$;

-- Kullanıcı listesi
create or replace function public.admin_users() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public._admin_guard();
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.created_at desc), '[]'::jsonb) into r from (
    select u.id as user_id,
           coalesce(p.email, u.email) as email,
           p.display_name,
           u.created_at,
           u.last_sign_in_at,
           u.email_confirmed_at is not null as confirmed,
           exists (select 1 from public.app_admins a where a.user_id = u.id) as is_admin,
           (select count(*) from public.workspace_members m where m.user_id = u.id) as workspaces,
           (select count(*) from public.projects x where x.created_by = u.id) as projects,
           (select count(*) from public.boards x where x.created_by = u.id) as boards,
           (select count(*) from public.tasks x where x.created_by = u.id) as tasks,
           (select count(*) from public.notes x where x.created_by = u.id) as notes,
           (select count(*) from public.board_files x where x.created_by = u.id) as images,
           (select count(*) from public.push_subscriptions x where x.user_id = u.id) as devices,
           greatest(
             u.last_sign_in_at,
             (select max(updated_at) from public.boards x where x.updated_by = u.id),
             (select max(created_at) from public.tasks x where x.created_by = u.id),
             (select max(updated_at) from public.notes x where x.created_by = u.id)
           ) as last_activity
      from auth.users u
      left join public.profiles p on p.user_id = u.id
  ) t;
  return r;
end $$;

-- Tek kullanıcının ayrıntısı: ekipleri → projeleri → tahtaları, son görevler, notlar, cihazlar
create or replace function public.admin_user_detail(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public._admin_guard();
  select jsonb_build_object(
    'user', (select jsonb_build_object(
        'user_id', u.id, 'email', coalesce(p.email, u.email), 'display_name', p.display_name,
        'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
        'confirmed', u.email_confirmed_at is not null)
      from auth.users u left join public.profiles p on p.user_id = u.id where u.id = p_user),
    'workspaces', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', w.id, 'name', w.name, 'role', m.role, 'created_at', w.created_at,
        'owner', (select email from public.profiles where user_id = w.created_by),
        'members', (select coalesce(jsonb_agg(jsonb_build_object('email', pp.email, 'role', mm.role) order by mm.created_at), '[]'::jsonb)
                      from public.workspace_members mm join public.profiles pp on pp.user_id = mm.user_id
                     where mm.workspace_id = w.id),
        'projects', (select coalesce(jsonb_agg(jsonb_build_object(
            'id', pr.id, 'name', pr.name, 'created_at', pr.created_at, 'archived', pr.archived_at is not null,
            'by', (select email from public.profiles where user_id = pr.created_by),
            'tasks', (select count(*) from public.tasks t where t.project_id = pr.id),
            'tasks_done', (select count(*) from public.tasks t where t.project_id = pr.id and t.status = 'done'),
            'boards', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', b.id, 'name', b.name, 'created_at', b.created_at, 'updated_at', b.updated_at,
                'archived', b.archived_at is not null,
                'by', (select email from public.profiles where user_id = b.created_by),
                'elements', coalesce(jsonb_array_length(case when jsonb_typeof(b.scene->'elements') = 'array' then b.scene->'elements' end), 0),
                'images', (select count(*) from public.board_files f where f.board_id = b.id),
                'notes', (select count(*) from public.notes n where n.board_id = b.id),
                'tasks', (select count(*) from public.tasks t where t.board_id = b.id)
              ) order by b.updated_at desc), '[]'::jsonb) from public.boards b where b.project_id = pr.id)
          ) order by pr.created_at), '[]'::jsonb) from public.projects pr where pr.workspace_id = w.id)
      ) order by m.created_at), '[]'::jsonb)
      from public.workspace_members m join public.workspaces w on w.id = m.workspace_id
     where m.user_id = p_user),
    'tasks', (select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) from (
        select t.id, t.title, t.status, t.created_at, t.due_at, t.completed_at,
               (select name from public.projects where id = t.project_id) as project,
               (select name from public.boards where id = t.board_id) as board
          from public.tasks t where t.created_by = p_user order by t.created_at desc limit 50) t),
    'notes', (select coalesce(jsonb_agg(row_to_json(n)::jsonb), '[]'::jsonb) from (
        select n.id, n.title, left(n.body, 200) as body, n.created_at,
               (select name from public.boards where id = n.board_id) as board
          from public.notes n where n.created_by = p_user order by n.created_at desc limit 30) n),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('user_agent', s.user_agent, 'created_at', s.created_at, 'last_used_at', s.last_used_at)), '[]'::jsonb)
      from public.push_subscriptions s where s.user_id = p_user)
  ) into r;
  return r;
end $$;

-- Son hareketler (herkes)
create or replace function public.admin_activity(p_limit int default 150) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public._admin_guard();
  select coalesce(jsonb_agg(row_to_json(a)::jsonb order by a.at desc), '[]'::jsonb) into r from (
    select * from (
      select 'signup' as kind, u.created_at as at, u.id as user_id, u.email as who, null::text as what, null::text as place
        from auth.users u
      union all
      select 'workspace', w.created_at, w.created_by, p.email, w.name, null from public.workspaces w left join public.profiles p on p.user_id = w.created_by
      union all
      select 'project', x.created_at, x.created_by, p.email, x.name, w.name
        from public.projects x left join public.profiles p on p.user_id = x.created_by left join public.workspaces w on w.id = x.workspace_id
      union all
      select 'board', x.created_at, x.created_by, p.email, x.name, pr.name
        from public.boards x left join public.profiles p on p.user_id = x.created_by left join public.projects pr on pr.id = x.project_id
      union all
      select 'task', x.created_at, x.created_by, p.email, x.title, coalesce(pr.name, '')
        from public.tasks x left join public.profiles p on p.user_id = x.created_by left join public.projects pr on pr.id = x.project_id
      union all
      select 'note', x.created_at, x.created_by, p.email, coalesce(nullif(x.title, ''), left(x.body, 60)), b.name
        from public.notes x left join public.profiles p on p.user_id = x.created_by left join public.boards b on b.id = x.board_id
      union all
      select 'claude', x.created_at, x.created_by, p.email, x.board_name, x.status
        from public.claude_requests x left join public.profiles p on p.user_id = x.created_by
    ) all_rows order by at desc limit greatest(10, least(p_limit, 500))
  ) a;
  return r;
end $$;

-- Ayarlar: anahtar panele geri dönmez, yalnız "var/yok"
create or replace function public.admin_get_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.admin_settings;
begin
  perform public._admin_guard();
  select * into s from public.admin_settings where id = 1;
  return jsonb_build_object(
    'notify_signup', s.notify_signup,
    'notify_email', coalesce(s.notify_email, (select email from public.profiles where user_id = auth.uid())),
    'mail_from', s.mail_from,
    'has_key', coalesce(s.resend_key, '') <> '',
    'key_hint', case when coalesce(s.resend_key, '') <> '' then left(s.resend_key, 3) || '…' || right(s.resend_key, 4) end,
    'last_mail_at', s.last_mail_at,
    'last_mail_status', s.last_mail_status);
end $$;

create or replace function public.admin_set_settings(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._admin_guard();
  update public.admin_settings set
    notify_signup = coalesce((p->>'notify_signup')::boolean, notify_signup),
    notify_email  = case when p ? 'notify_email' then nullif(trim(p->>'notify_email'), '') else notify_email end,
    mail_from     = case when p ? 'mail_from' then nullif(trim(p->>'mail_from'), '') else mail_from end,
    resend_key    = case when p ? 'resend_key' then nullif(trim(p->>'resend_key'), '') else resend_key end,
    updated_at = now()
  where id = 1;
end $$;

-- admin-notify fonksiyonunu çağırır (push-tick ile aynı sırla korunur)
create or replace function public.kick_admin_notify(p_body jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_cron_secret';
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://cdyvutzblzepvwkjcwhg.supabase.co/functions/v1/admin-notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := p_body,
    timeout_milliseconds := 15000);
end $$;
revoke all on function public.kick_admin_notify(jsonb) from public, anon, authenticated;

create or replace function public.admin_test_email() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._admin_guard();
  update public.admin_settings set last_mail_status = 'gönderiliyor…', last_mail_at = now() where id = 1;
  perform public.kick_admin_notify(jsonb_build_object('type', 'test'));
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_overview()', 'admin_users()', 'admin_user_detail(uuid)', 'admin_activity(int)',
                           'admin_get_settings()', 'admin_set_settings(jsonb)', 'admin_test_email()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Yeni kayıt → yöneticiye e-posta
create or replace function public.profiles_notify_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.admin_settings where id = 1 and notify_signup and coalesce(resend_key, '') <> '') then
    perform public.kick_admin_notify(jsonb_build_object('type', 'signup', 'user_id', new.user_id));
  end if;
  return new;
exception when others then
  return new; -- bildirim hatası kaydı asla engellemesin
end $$;

drop trigger if exists profiles_notify_signup on public.profiles;
create trigger profiles_notify_signup after insert on public.profiles
  for each row execute function public.profiles_notify_signup();
