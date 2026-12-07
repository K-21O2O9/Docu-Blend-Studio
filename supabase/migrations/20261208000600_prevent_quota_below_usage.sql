-- Storage quota floor protection. Applied to the shared Docu Blend / K2-X Supabase project.
alter table public.studio_storage_limits
  drop constraint if exists studio_storage_limits_quota_bytes_check;
alter table public.studio_storage_limits
  add constraint studio_storage_limits_quota_bytes_check
  check (quota_bytes >= 1 and quota_bytes <= 9007199254740991);

create or replace function public.prevent_studio_quota_below_usage()
returns trigger language plpgsql set search_path = ''
as $function$
declare used_bytes bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));
  select coalesce(sum(f.size_bytes), 0) into used_bytes
  from public.studio_files f where f.user_id = new.user_id;
  if new.quota_bytes < used_bytes then
    raise exception 'Quota cannot be lower than current storage usage (% bytes)', used_bytes using errcode = '23514';
  end if;
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

drop trigger if exists prevent_studio_quota_below_usage on public.studio_storage_limits;
create trigger prevent_studio_quota_below_usage
before insert or update of quota_bytes on public.studio_storage_limits
for each row execute function public.prevent_studio_quota_below_usage();
revoke all on function public.prevent_studio_quota_below_usage() from public, anon, authenticated;
