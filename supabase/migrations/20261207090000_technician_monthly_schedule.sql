-- Monthly schedule and aliases; replacement is atomic and permission checked.
create table public.technician_schedule_months(month date primary key check(extract(day from month)=1),file_name text not null,updated_at timestamptz not null default now());
create table public.technician_schedule_aliases(alias_key text primary key,technician_id uuid not null references public.technicians(id) on delete cascade);
create table public.technician_schedule_assignments(month date not null references public.technician_schedule_months(month) on delete cascade,work_date date not null,kind text not null check(kind in ('work','on_call')),technician_id uuid not null references public.technicians(id) on delete restrict,source_name text not null,primary key(work_date,kind,technician_id),check(work_date>=month and work_date<month+interval '1 month'));
DO $$ declare t text; begin foreach t in array array['technician_schedule_months','technician_schedule_aliases','technician_schedule_assignments'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 execute format('create policy schedule_access on public.%I for all to authenticated using (public.contact_has_permission(''contacts.view'') and public.current_user_has_permission(''schedule_export.manage'')) with check (public.contact_has_permission(''contacts.view'') and public.current_user_has_permission(''schedule_export.manage''))',t);
 end loop; end $$;
create function public.replace_technician_schedule(p_month date,p_file_name text,p_entries jsonb) returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or not public.contact_has_permission('contacts.view') or not public.current_user_has_permission('schedule_export.manage') then raise exception 'not allowed'; end if;
 if extract(day from p_month)<>1 or jsonb_typeof(p_entries)<>'array' or jsonb_array_length(p_entries)=0 then raise exception 'invalid schedule'; end if;
 insert into public.technician_schedule_months(month,file_name) values(p_month,p_file_name) on conflict(month) do update set file_name=excluded.file_name,updated_at=now();
 delete from public.technician_schedule_assignments where month=p_month;
 insert into public.technician_schedule_aliases(alias_key,technician_id) select distinct e->>'alias_key',(e->>'technician_id')::uuid from jsonb_array_elements(p_entries) e on conflict(alias_key) do update set technician_id=excluded.technician_id;
 insert into public.technician_schedule_assignments(month,work_date,kind,technician_id,source_name) select distinct on ((e->>'date')::date,e->>'kind',(e->>'technician_id')::uuid) p_month,(e->>'date')::date,e->>'kind',(e->>'technician_id')::uuid,e->>'source_name' from jsonb_array_elements(p_entries) e;
end $$;
revoke all on function public.replace_technician_schedule(date,text,jsonb) from public,anon;
grant execute on function public.replace_technician_schedule(date,text,jsonb) to authenticated;
