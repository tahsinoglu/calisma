-- Görseller için özel (herkese kapalı) Storage alanı. Yalnızca ekip üyeleri okur/yazar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('board-files', 'board-files', false, 20971520,
        array['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif'])
on conflict (id) do nothing;

create policy board_files_read on storage.objects for select to authenticated
  using (bucket_id = 'board-files' and public.is_member());
create policy board_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'board-files' and public.is_member());
create policy board_files_update on storage.objects for update to authenticated
  using (bucket_id = 'board-files' and public.is_member());
create policy board_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'board-files' and public.is_member());
