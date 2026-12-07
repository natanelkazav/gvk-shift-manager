-- Work region is the single source of truth; retain the old column for compatibility.
alter table public.technicians drop constraint if exists technicians_on_call_region_check;
update public.technicians set on_call_region = nullif(work_region, '') where on_call_region is distinct from nullif(work_region, '');
create function public.sync_technician_region() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.on_call_region := nullif(new.work_region, '');
  return new;
end;
$$;
create trigger sync_technician_region before insert or update on public.technicians for each row execute function public.sync_technician_region();
alter table public.technicians add constraint technicians_regions_match check (on_call_region is not distinct from nullif(work_region, ''));
