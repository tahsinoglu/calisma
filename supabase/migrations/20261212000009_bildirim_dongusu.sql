-- HATA DÜZELTMESİ: kuyruk tetikleyicisi "for each statement" olduğu için, hiç satır eklenmeyen
-- insert'lerde de çalışıyordu. push-tick her çağrıda (boş da olsa) kuyruğa insert yaptığından
-- push-tick → insert → kick_push → push-tick … sonsuz döngü oluşuyordu.
-- Artık yalnızca gerçekten yeni satır eklendiyse tetiklenir.
create or replace function public.notification_queue_kick()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from new_rows) then
    perform public.kick_push();
  end if;
  return null;
end;
$$;
drop trigger if exists notification_queue_kick on public.notification_queue;
create trigger notification_queue_kick
  after insert on public.notification_queue
  referencing new table as new_rows
  for each statement execute function public.notification_queue_kick();
