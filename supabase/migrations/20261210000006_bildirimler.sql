-- musved — Aşama 2: web push bildirimleri
--  * push_subscriptions : kişinin cihaz abonelikleri (her cihaz/tarayıcı ayrı)
--  * notification_queue : gönderilecek bildirimler (yalnızca sunucu tarafı okur)
--  * Görev atanınca kuyruğa yazılır; hatırlatma ve sabah özeti her dakika çalışan
--    push-tick Edge Function'ı tarafından kuyruğa eklenir ve gönderilir.

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ── Tercihler ──
alter table public.user_settings
  add column if not exists notify_assign boolean not null default true,
  add column if not exists notify_remind boolean not null default true,
  add column if not exists notify_morning boolean not null default true;

-- ── Abonelikler ──
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists push_subscriptions_user on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "kendi abonelikleri" on public.push_subscriptions;
create policy "kendi abonelikleri" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid() and public.is_member())
  with check (user_id = auth.uid() and public.is_member());

-- Aynı cihaz başka hesapla abone olursa eski kaydı devral (endpoint benzersiz)
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_member() then
    raise exception 'Yetkisiz';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, p_user_agent)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;
revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- ── Kuyruk ──
create table if not exists public.notification_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.members(user_id) on delete cascade,
  kind text not null check (kind in ('assign', 'remind', 'morning', 'test')),
  title text not null,
  body text not null default '',
  url text not null default '/',
  tag text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists notification_queue_unsent on public.notification_queue(created_at) where sent_at is null;
alter table public.notification_queue enable row level security;
-- politika yok: istemciler okuyamaz/yazamaz, yalnızca aşağıdaki fonksiyonlar ve sunucu

create table if not exists public.morning_log (
  user_id uuid not null references public.members(user_id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);
alter table public.morning_log enable row level security;

-- Kuyruğa yeni kayıt düşünce gönderimi hemen tetikle (beklemeden; dakikalık iş de ayrıca çalışır)
create or replace function public.kick_push()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_cron_secret';
  if v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := 'https://cdyvutzblzepvwkjcwhg.supabase.co/functions/v1/push-tick',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;
revoke all on function public.kick_push() from public, anon, authenticated;

create or replace function public.notification_queue_kick()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.kick_push();
  return null;
end;
$$;
drop trigger if exists notification_queue_kick on public.notification_queue;
create trigger notification_queue_kick
  after insert on public.notification_queue
  for each statement execute function public.notification_queue_kick();

-- ── Görev atanınca ──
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
    return new; -- kendine atadıysa bildirme
  end if;
  if not coalesce((select notify_assign from public.user_settings where user_id = new.assignee_id), true) then
    return new;
  end if;
  select coalesce(nullif(display_name, ''), email) into v_who from public.members where user_id = auth.uid();
  v_body := coalesce(v_who, 'Biri') || ' sana atadı';
  if new.due_at is not null then
    v_body := v_body || ' · son tarih ' ||
      to_char(new.due_at at time zone 'Europe/Istanbul', 'DD.MM HH24:MI');
  end if;
  insert into public.notification_queue (user_id, kind, title, body, url, tag)
  values (new.assignee_id, 'assign', 'Yeni görev: ' || new.title, v_body,
          '/gorevler?v=tum&g=' || new.id, 'gorev-' || new.id);
  return new;
end;
$$;
drop trigger if exists tasks_notify_assign on public.tasks;
create trigger tasks_notify_assign
  after insert or update of assignee_id on public.tasks
  for each row execute function public.tasks_notify_assign();

-- ── Hatırlatmalar ve sabah özeti (push-tick her dakika çağırır) ──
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
  -- Hatırlatma zamanı gelen görevler (atanan kişiye; atanmamışsa oluşturana)
  with due as (
    update public.tasks t
       set reminded_at = now()
     where t.remind_at <= now()
       and t.reminded_at is null
       and t.status <> 'done'
       and t.remind_at > now() - interval '1 day'
    returning t.id, t.title, t.due_at, coalesce(t.assignee_id, t.created_by) as uid
  )
  insert into public.notification_queue (user_id, kind, title, body, url, tag)
  select d.uid, 'remind', 'Hatırlatma: ' || d.title,
         case when d.due_at is null then 'Görevi açmak için dokunun'
              else 'Son tarih ' || to_char(d.due_at at time zone 'Europe/Istanbul', 'DD.MM HH24:MI') end,
         '/gorevler?v=tum&g=' || d.id, 'gorev-' || d.id
    from due d
   where d.uid is not null
     and exists (select 1 from public.members m where m.user_id = d.uid)
     and coalesce((select notify_remind from public.user_settings s where s.user_id = d.uid), true);
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  -- Sabah özeti: 08:30–10:00 arası, günde bir kez, bugün son tarihli açık görevler
  if v_now_local::time >= time '08:30' and v_now_local::time < time '10:00' then
    for r in
      select m.user_id
        from public.members m
       where exists (select 1 from public.push_subscriptions p where p.user_id = m.user_id)
         and coalesce((select notify_morning from public.user_settings s where s.user_id = m.user_id), true)
         and not exists (select 1 from public.morning_log l where l.user_id = m.user_id and l.day = v_today)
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
revoke all on function public.enqueue_due_notifications() from public, anon, authenticated;

-- Gönderilecekleri sahiplen (aynı anda iki çalıştırma aynı bildirimi göndermesin)
create or replace function public.claim_notifications(p_limit integer default 100)
returns setof public.notification_queue
language sql security definer set search_path = public
as $$
  update public.notification_queue q
     set sent_at = now()
   where q.id in (
     select id from public.notification_queue
      where sent_at is null and created_at > now() - interval '1 day'
      order by id
      limit p_limit
      for update skip locked
   )
  returning q.*;
$$;
revoke all on function public.claim_notifications(integer) from public, anon, authenticated;

-- ── Deneme bildirimi (Ayarlar sayfasından) ──
create or replace function public.send_test_notification()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_member() then
    raise exception 'Yetkisiz';
  end if;
  insert into public.notification_queue (user_id, kind, title, body, url, tag)
  values (auth.uid(), 'test', 'musved', 'Bildirimler bu cihazda çalışıyor.', '/ayarlar', 'deneme');
end;
$$;
revoke all on function public.send_test_notification() from public, anon;
grant execute on function public.send_test_notification() to authenticated;

-- ── Her dakika ──
-- (Sır, vault'ta 'push_cron_secret' adıyla durur; README'deki kurulum adımına bakın.)
select cron.unschedule('musved-push-tick') where exists (select 1 from cron.job where jobname = 'musved-push-tick');
select cron.schedule('musved-push-tick', '* * * * *', $$ select public.kick_push(); $$);

-- Eski kayıtları temizle (her gece)
select cron.unschedule('musved-push-temizlik') where exists (select 1 from cron.job where jobname = 'musved-push-temizlik');
select cron.schedule('musved-push-temizlik', '17 3 * * *', $$
  delete from public.notification_queue where created_at < now() - interval '7 days';
  delete from public.morning_log where day < current_date - 7;
$$);
