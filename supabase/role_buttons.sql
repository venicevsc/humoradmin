-- Lets a superadmin give or remove roles from the Users page. Run once in the
-- Supabase SQL editor, after superadmin_only.sql.
--
--   superadmin  can open the admin panel (and the prompt chain tool)
--   admin       a label only; it does not open anything

-- Flags may change through the app only when a superadmin changes someone else.
create or replace function public.protect_admin_flags()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The SQL editor / service role (not anon or authenticated) can do anything.
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_superadmin or new.is_admin then
      raise exception 'admin flags can only be set by an administrator' using errcode = '42501';
    end if;
    return new;
  end if;

  if (new.is_superadmin is distinct from old.is_superadmin or new.is_admin is distinct from old.is_admin)
     and (new.id = auth.uid() or not public.is_superadmin()) then
    raise exception 'only a superadmin can change roles, and never their own' using errcode = '42501';
  end if;

  return new;
end;
$$;

create or replace function public.admin_set_superadmin(p_user_id uuid, p_value boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_superadmin() then
    raise exception 'superadmin only' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'you can''t change your own access' using errcode = '42501';
  end if;

  update public.profiles set is_superadmin = coalesce(p_value, false) where id = p_user_id;
  if not found then
    raise exception 'user not found';
  end if;
end;
$$;

revoke all on function public.admin_set_superadmin(uuid, boolean) from public, anon;
grant execute on function public.admin_set_superadmin(uuid, boolean) to authenticated;
grant execute on function public.admin_set_admin(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
