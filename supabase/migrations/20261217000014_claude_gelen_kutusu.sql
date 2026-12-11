-- "Claude'a gönder": tahtanın paketi (zip) Claude'un gelen kutusuna düşer.
-- Claude oturumu scripts/claude_inbox.py ile okur, işi bitirince "tamamlandı" yapar.

-- Proje başına Claude bağlantısı (oturumun/deponun adı; gelen kutusu buna göre süzülür)
alter table public.projects add column if not exists claude_target text
  check (claude_target is null or char_length(claude_target) between 1 and 80);

create table if not exists public.claude_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  board_id uuid references public.boards (id) on delete set null,
  board_name text not null default '',
  target text not null,
  message text not null default '' check (char_length(message) <= 4000),
  options jsonb not null default '{}'::jsonb,
  package_path text,
  status text not null default 'sent' check (status in ('sent', 'working', 'done', 'cancelled')),
  result text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists claude_requests_board_idx on public.claude_requests (board_id, created_at desc);
create index if not exists claude_requests_open_idx on public.claude_requests (status, created_at) where status in ('sent', 'working');

alter table public.claude_requests enable row level security;

create policy claude_requests_select on public.claude_requests for select to authenticated
  using (public.can_access_project(project_id));
create policy claude_requests_insert on public.claude_requests for insert to authenticated
  with check (public.can_access_project(project_id) and public.is_ws_member(workspace_id) and created_by = auth.uid());
-- Üyeler yalnızca iptal edebilir ya da elle "tamamlandı" yapabilir (sonucu Claude yazar)
create policy claude_requests_update on public.claude_requests for update to authenticated
  using (public.can_access_project(project_id))
  with check (public.can_access_project(project_id) and status in ('cancelled', 'done', 'sent'));

create or replace function public.claude_requests_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'done' and old.status is distinct from 'done' then new.done_at := now(); end if;
  return new;
end $$;
drop trigger if exists claude_requests_touch on public.claude_requests;
create trigger claude_requests_touch before update on public.claude_requests
  for each row execute function public.claude_requests_touch();

-- Paketler: özel dosya alanı, yol <proje_id>/<istek_id>.zip
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('claude-inbox', 'claude-inbox', false, 52428800, array['application/zip'])
on conflict (id) do nothing;

create or replace function public.claude_inbox_ok(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_project uuid;
begin
  begin
    v_project := (storage.foldername(p_name))[1]::uuid;
  exception when others then
    return false;
  end;
  return public.can_access_project(v_project);
end $$;

create policy claude_inbox_read on storage.objects for select to authenticated
  using (bucket_id = 'claude-inbox' and public.claude_inbox_ok(name));
create policy claude_inbox_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'claude-inbox' and public.claude_inbox_ok(name));
