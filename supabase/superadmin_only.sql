-- The admin panel is for superadmins only (profiles.is_superadmin = true).
-- Run once in the Supabase SQL editor. Every admin policy asks has_admin_access(),
-- so changing this one function closes the database to the old "admin" role too.

create or replace function public.has_admin_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select is_superadmin from public.profiles where id = auth.uid()),
    false
  );
$$;

revoke all on function public.has_admin_access() from public, anon;
grant execute on function public.has_admin_access() to authenticated;

-- The regular admin role is retired, so nothing should be able to hand it out.
revoke execute on function public.admin_set_admin(uuid, boolean) from authenticated;
