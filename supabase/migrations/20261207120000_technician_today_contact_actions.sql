-- Contact actions respect existing contact-directory access.
create or replace function public.get_technician_on_call_today() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d date := (now() at time zone 'Asia/Jerusalem')::date;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and is_active) or not coalesce(public.current_user_has_permission('technician_schedule.view_today'),false) then raise exception 'permission denied' using errcode='42501'; end if;
 return jsonb_build_object('date',d,'saved',exists(select 1 from public.technician_schedule_months where month=date_trunc('month',d)::date),'assignments',coalesce((select jsonb_agg(jsonb_build_object('name',t.full_name,'region',t.work_region,'phone',case when public.contact_has_permission('contacts.view') then t.phone else null end) order by t.full_name) from public.technician_schedule_assignments a join public.technicians t on t.id=a.technician_id where a.work_date=d and a.kind='on_call'),'[]'::jsonb));
end $$;
revoke all on function public.get_technician_on_call_today() from public,anon,authenticated;
grant execute on function public.get_technician_on_call_today() to authenticated;
