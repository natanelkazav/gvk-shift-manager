begin;
-- Preserve the existing approval workflow; notify on each actual status transition.
create or replace function public.create_dynamic_exchange_approval_notification()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  job_name text;
  notification_id uuid;
  event_name text;
  message_title text;
  recipient_count integer;
begin
  if actor is null then return new; end if;
  if tg_op = 'UPDATE' then
    if old.status = new.status then return new; end if;
  end if;
  select name into job_name from public.job_types where id=new.job_type_id and legacy_role is null;
  if job_name is null then return new; end if;
  case new.status
    when 'pending_counterparty' then event_name := 'created'; message_title := 'בקשת חילוף משמרות חדשה';
    when 'pending_manager' then event_name := 'pending_manager'; message_title := 'בקשת חילוף ממתינה לאישורך';
    when 'approved' then event_name := 'manager_approved'; message_title := 'חילוף המשמרות אושר';
    when 'rejected_by_counterparty' then event_name := 'counterparty_rejected'; message_title := 'בקשת החילוף נדחתה';
    when 'rejected_by_manager' then event_name := 'manager_rejected'; message_title := 'בקשת החילוף נדחתה';
    else return new;
  end case;
  insert into public.notifications(type,priority,source,title,body,url,data,created_by,expires_at)
  values ('shift_swap','important','shift_swap',message_title,concat(message_title,' בתפקיד ',job_name,'.'),'/my-shift-exchanges',
    jsonb_build_object('workflow','shift_swap','event',event_name,'actorUserId',actor,'shiftSwapRequestId',new.id,'jobTypeId',new.job_type_id,'publicationId',new.publication_id,'requesterUserId',new.requester_user_id,'counterpartyUserId',new.counterparty_user_id,'pushPending',true),actor,now()+interval '90 days') returning id into notification_id;
  insert into public.notification_recipients(notification_id,user_id)
  select notification_id,p.id from public.profiles p where p.is_active and (
    (new.status='pending_counterparty' and p.id=new.counterparty_user_id)
    or (new.status='pending_manager' and exists (select 1 from public.user_permissions up where up.user_id=p.id and up.permission_key='shift_swaps.approve'))
    or (new.status in ('approved','rejected_by_counterparty','rejected_by_manager') and p.id in (new.requester_user_id,new.counterparty_user_id))
  );
  get diagnostics recipient_count = row_count;
  if recipient_count=0 then delete from public.notifications where id=notification_id; end if;
  return new;
end; $$;
revoke all on function public.create_dynamic_exchange_approval_notification() from public, anon, authenticated;
drop trigger if exists dynamic_exchange_approval_notification_trg on public.dynamic_shift_exchange_requests;
create trigger dynamic_exchange_approval_notification_trg after insert or update of status on public.dynamic_shift_exchange_requests for each row execute function public.create_dynamic_exchange_approval_notification();
commit;
