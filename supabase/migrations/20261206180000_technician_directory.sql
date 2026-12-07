-- Technician contacts are independent of authentication accounts.
create table public.technicians (
 id uuid primary key default gen_random_uuid(),
 full_name text not null check (length(trim(full_name)) > 0),
 name_key text generated always as (lower(regexp_replace(trim(full_name), '[[:space:]]+', ' ', 'g'))) stored unique,
 phone text check (phone is null or phone ~ '^\+972[0-9]{8,9}$'),
 work_region text not null default '',
 on_call_region text check (on_call_region in ('צפון','שרון','דרום','ירושלים')),
 source_role text not null default ''
);
alter table public.technicians enable row level security;
revoke all on public.technicians from public, anon, authenticated;
grant select, insert, update, delete on public.technicians to authenticated;
create policy technician_read on public.technicians for select to authenticated using (public.contact_has_permission('contacts.view'));
create policy technician_insert on public.technicians for insert to authenticated with check (public.contact_has_permission('contacts.view') and public.contact_has_permission('contacts.edit'));
create policy technician_update on public.technicians for update to authenticated using (public.contact_has_permission('contacts.view') and public.contact_has_permission('contacts.edit')) with check (public.contact_has_permission('contacts.view') and public.contact_has_permission('contacts.edit'));
create policy technician_delete on public.technicians for delete to authenticated using (public.contact_has_permission('contacts.view') and public.contact_has_permission('contacts.delete'));
-- Import uses a separate permission, with atomic upsert and preservation of on-call region.
create function public.import_technician_contacts(rows jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null or not public.contact_has_permission('contacts.view') or not public.contact_has_permission('contacts.import') then raise exception 'not allowed'; end if;
 insert into public.technicians(full_name,phone,work_region,source_role)
 select trim(r.full_name),nullif(r.phone,''),coalesce(r.work_region,''),coalesce(r.source_role,'') from jsonb_to_recordset(rows) as r(full_name text,phone text,work_region text,source_role text)
 on conflict(name_key) do update set phone=coalesce(excluded.phone,technicians.phone),work_region=excluded.work_region,source_role=excluded.source_role;
 get diagnostics n = row_count;
 insert into public.audit_logs(action,actor_user_id,entity_type,summary,metadata) values('contacts.imported',auth.uid(),'technician','יובאו אנשי קשר של טכנאים',jsonb_build_object('count',n));
 return n;
end $$;
revoke all on function public.import_technician_contacts(jsonb) from public, anon;
grant execute on function public.import_technician_contacts(jsonb) to authenticated;
