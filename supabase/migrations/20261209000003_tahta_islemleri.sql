-- Tahta kopyalama: sahne, görsel kayıtları ve notlar kopyalanır (görevler kopyalanmaz).
-- security invoker: çağıranın RLS yetkileriyle çalışır.
create or replace function public.duplicate_board(p_board_id uuid, p_name text default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_new uuid;
begin
  insert into public.boards (project_id, name, scene, position)
  select project_id, coalesce(p_name, name || ' (kopya)'), scene, extract(epoch from now())
  from public.boards where id = p_board_id
  returning id into v_new;

  if v_new is null then
    raise exception 'Tahta bulunamadı';
  end if;

  insert into public.board_files (board_id, file_id, storage_path, mime_type)
  select v_new, file_id, storage_path, mime_type from public.board_files where board_id = p_board_id;

  insert into public.notes (board_id, title, body, element_id, created_by, created_at)
  select v_new, title, body, element_id, created_by, created_at from public.notes where board_id = p_board_id;

  return v_new;
end $$;
