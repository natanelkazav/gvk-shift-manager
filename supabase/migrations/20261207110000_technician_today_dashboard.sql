-- Today-only access and personal display preference; no contact details exposed.
insert into public.permissions(permission_key,display_name,description,sort_order)
values ('technician_schedule.view_today','צפייה בכונני טכנאים היום','שמות ואזורי כוננים בלבד',716) on conflict(permission_key) do nothing;
insert into public.role_default_permissions(role_name,permission_key)
select role_name,'technician_schedule.view_today' from public.role_default_permissions where permission_key='dashboard.view' on conflict do nothing;
insert into public.user_permissions(user_id,permission_key)
select id,'technician_schedule.view_today' from public.profiles where is_active on conflict do nothing;
create table public.technician_today_preferences(user_id uuid primary key references public.profiles(id) on delete cascade, enabled boolean not null default true);
alter table public.technician_today_preferences enable row level security;
revoke all on public.technician_today_preferences from public,anon,authenticated;
grant select,insert,update on public.technician_today_preferences to authenticated;
create policy own_preference on public.technician_today_preferences for all to authenticated using (user_id=auth.uid() and public.current_user_has_permission('technician_schedule.view_today')) with check (user_id=auth.uid() and public.current_user_has_permission('technician_schedule.view_today'));
create function public.get_technician_on_call_today() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d date := (now() at time zone 'Asia/Jerusalem')::date;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and is_active) or not coalesce(public.current_user_has_permission('technician_schedule.view_today'),false) then raise exception 'permission denied' using errcode='42501'; end if;
 return jsonb_build_object('date',d,'saved',exists(select 1 from public.technician_schedule_months where month=date_trunc('month',d)::date),'assignments',coalesce((select jsonb_agg(jsonb_build_object('name',t.full_name,'region',t.work_region) order by t.full_name) from public.technician_schedule_assignments a join public.technicians t on t.id=a.technician_id where a.work_date=d and a.kind='on_call'),'[]'::jsonb));
end $$;
revoke all on function public.get_technician_on_call_today() from public,anon,authenticated;
grant execute on function public.get_technician_on_call_today() to authenticated;
