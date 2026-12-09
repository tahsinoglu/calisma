-- Tahta kaydetme: son kaydeden kazanır, ama arada başkası kaydettiyse bunu bildirir.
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
      from public.members where user_id = v_old.updated_by;
    return jsonb_build_object('version', v_new, 'conflict', true,
                              'other_name', v_name, 'other_at', v_old.updated_at);
  end if;
  return jsonb_build_object('version', v_new, 'conflict', false);
end $$;
