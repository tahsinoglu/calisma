-- musved — Aşama 3: birlikte anlık çizim (Supabase Realtime, özel kanallar)
-- Her tahtanın kanalı "board:<tahta-id>". Kanala yalnızca tahtanın ekibindeki kişiler
-- bağlanabilir, mesaj gönderebilir ve kimlerin orada olduğunu görebilir.

create or replace function public.can_use_board_channel(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_topic is null or p_topic not like 'board:%' then
    return false;
  end if;
  begin
    v_id := substring(p_topic from 7)::uuid;
  exception when others then
    return false;
  end;
  return exists (
    select 1 from public.boards b
      join public.workspace_members m on m.workspace_id = b.workspace_id
     where b.id = v_id and m.user_id = auth.uid());
end $$;
grant execute on function public.can_use_board_channel(text) to authenticated;

drop policy if exists musved_board_channel_read on realtime.messages;
drop policy if exists musved_board_channel_write on realtime.messages;

create policy musved_board_channel_read on realtime.messages
  for select to authenticated
  using (public.can_use_board_channel((select realtime.topic())));

create policy musved_board_channel_write on realtime.messages
  for insert to authenticated
  with check (public.can_use_board_channel((select realtime.topic())));
