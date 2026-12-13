-- Admin data: two-tier roles, the course-schema tables the admin panel manages,
-- read-only views over the app's own generation history, and storage rules for
-- admin image uploads. Run in the Supabase SQL Editor AFTER supabase/admin.sql.
-- Idempotent. Table and column names follow the Humor Project teaching schema.

-- ================================================================== roles ==
-- superadmin: the project owner. Can grant/revoke admin. Set only from the
--             Supabase dashboard (SQL editor), never through the API.
-- admin:      full access to the admin panel, but cannot change anyone's role.

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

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

-- profiles_update_own would otherwise let anyone edit their own flags.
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

  if new.is_superadmin is distinct from old.is_superadmin then
    raise exception 'is_superadmin can only be changed from the Supabase dashboard' using errcode = '42501';
  end if;

  if new.is_admin is distinct from old.is_admin
     and (new.id = auth.uid() or not public.is_superadmin()) then
    raise exception 'only a superadmin can change who is an admin' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_superadmin_flag on public.profiles;
drop trigger if exists protect_admin_flags on public.profiles;
create trigger protect_admin_flags
  before insert or update on public.profiles
  for each row execute function public.protect_admin_flags();

drop function if exists public.protect_superadmin_flag();

-- Replaces admin_set_superadmin: superadmins grant or revoke *regular* admin.
create or replace function public.admin_set_admin(p_user_id uuid, p_value boolean)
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
  if exists (select 1 from public.profiles where id = p_user_id and is_superadmin) then
    raise exception 'superadmins already have full access' using errcode = '42501';
  end if;

  update public.profiles set is_admin = coalesce(p_value, false) where id = p_user_id;
  if not found then
    raise exception 'user not found';
  end if;
end;
$$;

revoke all on function public.admin_set_admin(uuid, boolean) from public, anon;
-- Regular admins are retired (see superadmin_only.sql): nobody may call this.
revoke execute on function public.admin_set_admin(uuid, boolean) from authenticated;

drop function if exists public.admin_set_superadmin(uuid, boolean);

-- Emails and sign-in times live in auth.users. Any admin may read them.
create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_access() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at
    from auth.users u;
end;
$$;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

-- ======================================== existing admin policies -> any admin
drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin" on public.profiles
  for select to authenticated using ((select public.has_admin_access()));

drop policy if exists "caption_votes_select_admin" on public.caption_votes;
create policy "caption_votes_select_admin" on public.caption_votes
  for select to authenticated using ((select public.has_admin_access()));

drop policy if exists "likes_select_admin" on public.likes;
create policy "likes_select_admin" on public.likes
  for select to authenticated using ((select public.has_admin_access()));

drop policy if exists "generations_select_admin" on public.generations;
create policy "generations_select_admin" on public.generations
  for select to authenticated using ((select public.has_admin_access()));

drop policy if exists "captions_insert_admin" on public.captions;
create policy "captions_insert_admin" on public.captions
  for insert to authenticated with check ((select public.has_admin_access()));

drop policy if exists "captions_update_admin" on public.captions;
create policy "captions_update_admin" on public.captions
  for update to authenticated
  using ((select public.has_admin_access()))
  with check ((select public.has_admin_access()));

drop policy if exists "captions_delete_admin" on public.captions;
create policy "captions_delete_admin" on public.captions
  for delete to authenticated using ((select public.has_admin_access()));

drop policy if exists "photos_insert_admin" on public.photos;
create policy "photos_insert_admin" on public.photos
  for insert to authenticated with check ((select public.has_admin_access()));

drop policy if exists "photos_update_admin" on public.photos;
create policy "photos_update_admin" on public.photos
  for update to authenticated
  using ((select public.has_admin_access()))
  with check ((select public.has_admin_access()));

drop policy if exists "photos_delete_admin" on public.photos;
create policy "photos_delete_admin" on public.photos
  for delete to authenticated using ((select public.has_admin_access()));

-- ================================================================== tables ==

-- Keeps modified_* current on every update, whoever made it.
create or replace function public.touch_modified()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.modified_datetime_utc := now();
  new.modified_by_user_id := auth.uid();
  return new;
end;
$$;

create table if not exists public.llm_providers (
  id smallint generated always as identity primary key,
  name varchar not null unique,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

create table if not exists public.llm_models (
  id smallint generated always as identity primary key,
  name varchar not null,
  llm_provider_id smallint not null references public.llm_providers(id) on delete restrict,
  provider_model_id varchar not null,
  is_temperature_supported boolean not null default false,
  -- The live app tries active models in fallback_order (see active_llm_models()).
  is_active boolean not null default true,
  fallback_order smallint not null default 100,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid(),
  unique (llm_provider_id, provider_model_id)
);

create table if not exists public.llm_input_types (
  id smallint generated always as identity primary key,
  slug varchar not null unique,
  description varchar not null,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

create table if not exists public.llm_output_types (
  id smallint generated always as identity primary key,
  slug varchar not null unique,
  description varchar not null,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

create table if not exists public.humor_flavor_step_types (
  id smallint generated always as identity primary key,
  slug varchar not null unique,
  description text not null,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

-- A humor flavor is a prompt chain.
create table if not exists public.humor_flavors (
  id bigint generated always as identity primary key,
  slug varchar not null unique,
  description text,
  is_pinned boolean not null default false,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

create table if not exists public.humor_flavor_steps (
  id bigint generated always as identity primary key,
  humor_flavor_id bigint not null references public.humor_flavors(id) on delete cascade,
  order_by smallint not null,
  llm_model_id smallint not null references public.llm_models(id) on delete restrict,
  humor_flavor_step_type_id smallint not null references public.humor_flavor_step_types(id) on delete restrict,
  llm_input_type_id smallint not null references public.llm_input_types(id) on delete restrict,
  llm_output_type_id smallint not null references public.llm_output_types(id) on delete restrict,
  llm_temperature numeric,
  llm_system_prompt text,
  llm_user_prompt text,
  description varchar,
  is_hidden boolean not null default false,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid(),
  unique (humor_flavor_id, order_by)
);

-- How many captions each prompt chain produces per request.
create table if not exists public.humor_flavor_mix (
  id bigint generated always as identity primary key,
  humor_flavor_id bigint not null unique references public.humor_flavors(id) on delete cascade,
  caption_count smallint not null check (caption_count between 0 and 10),
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

create table if not exists public.term_types (
  id smallint generated always as identity primary key,
  name varchar not null unique,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

create table if not exists public.terms (
  id bigint generated always as identity primary key,
  term varchar not null,
  definition text not null,
  example text not null default '',
  priority smallint not null default 0,
  term_type_id smallint references public.term_types(id) on delete set null,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

create table if not exists public.caption_examples (
  id bigint generated always as identity primary key,
  image_description text not null,
  caption text not null,
  explanation text not null default '',
  priority smallint not null default 0,
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);

create table if not exists public.allowed_signup_domains (
  id bigint generated always as identity primary key,
  apex_domain varchar not null check (apex_domain = lower(apex_domain)),
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);
create unique index if not exists allowed_signup_domains_apex_uniq
  on public.allowed_signup_domains (lower(apex_domain));

create table if not exists public.whitelist_email_addresses (
  id bigint generated always as identity primary key,
  email_address varchar not null check (email_address = lower(email_address)),
  created_datetime_utc timestamptz not null default now(),
  created_by_user_id uuid default auth.uid(),
  modified_datetime_utc timestamptz not null default now(),
  modified_by_user_id uuid default auth.uid()
);
create unique index if not exists whitelist_email_addresses_uniq
  on public.whitelist_email_addresses (lower(email_address));

create index if not exists llm_models_provider_idx on public.llm_models (llm_provider_id);
create index if not exists humor_flavor_steps_flavor_idx on public.humor_flavor_steps (humor_flavor_id);
create index if not exists terms_type_idx on public.terms (term_type_id);

-- ============================================================ read-only views
-- Generation requests and LLM responses are not stored twice: they are views
-- over what the app already records (generations + captions), so they always
-- match reality. security_invoker makes the caller's own RLS apply.

create or replace view public.caption_requests
with (security_invoker = true) as
select
  g.id,
  g.created_at as created_datetime_utc,
  g.user_id as profile_id,
  g.photo_id,
  g.model as llm_model,
  g.context,
  (select count(*) from public.captions c where c.generation_id = g.id)::int as caption_count,
  coalesce(nullif(trim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Unknown') as profile_name,
  ph.image_url as photo_url
from public.generations g
left join public.profiles p on p.id = g.user_id
left join public.photos ph on ph.id = g.photo_id
where g.kind = 'photo';

create or replace view public.llm_model_responses
with (security_invoker = true) as
select
  g.id,
  g.created_at as created_datetime_utc,
  g.kind,
  g.user_id as profile_id,
  case when g.kind = 'photo' then g.id end as caption_request_id,
  g.model as llm_model,
  m.name as llm_model_name,
  case when g.kind = 'chat' then 'venice-chat-replies' else 'venice-photo-captions' end as humor_flavor_slug,
  g.system_prompt as llm_system_prompt,
  g.user_prompt as llm_user_prompt,
  case
    when g.kind = 'chat' then g.output
    else (select string_agg(c.caption_text, E'\n' order by c.id)
          from public.captions c where c.generation_id = g.id)
  end as llm_model_response,
  coalesce(nullif(trim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Unknown') as profile_name
from public.generations g
left join public.profiles p on p.id = g.user_id
left join lateral (
  select name from public.llm_models lm where lm.provider_model_id = g.model order by lm.id limit 1
) m on true;

revoke all on public.caption_requests from anon, authenticated;
grant select on public.caption_requests to authenticated;
revoke all on public.llm_model_responses from anon, authenticated;
grant select on public.llm_model_responses to authenticated;

-- =================================================================== RLS ==

do $$
declare
  t text;
begin
  -- Admins can create, read, update and delete these.
  foreach t in array array[
    'llm_providers', 'llm_models', 'terms', 'caption_examples',
    'allowed_signup_domains', 'whitelist_email_addresses'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_admin_access()))', t || '_admin_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_admin_access()))', t || '_admin_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_update', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_admin_access())) with check ((select public.has_admin_access()))', t || '_admin_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.has_admin_access()))', t || '_admin_delete', t);
  end loop;

  -- Admins can only read these.
  foreach t in array array[
    'term_types', 'llm_input_types', 'llm_output_types', 'humor_flavor_step_types',
    'humor_flavors', 'humor_flavor_steps'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_admin_access()))', t || '_admin_select', t);
  end loop;

  -- The prompt chain mix can be read and updated, nothing else.
  execute 'alter table public.humor_flavor_mix enable row level security';
  execute 'drop policy if exists humor_flavor_mix_admin_select on public.humor_flavor_mix';
  execute 'create policy humor_flavor_mix_admin_select on public.humor_flavor_mix for select to authenticated using ((select public.has_admin_access()))';
  execute 'drop policy if exists humor_flavor_mix_admin_update on public.humor_flavor_mix';
  execute 'create policy humor_flavor_mix_admin_update on public.humor_flavor_mix for update to authenticated using ((select public.has_admin_access())) with check ((select public.has_admin_access()))';

  -- modified_* bookkeeping
  foreach t in array array[
    'llm_providers', 'llm_models', 'llm_input_types', 'llm_output_types',
    'humor_flavor_step_types', 'humor_flavors', 'humor_flavor_steps', 'humor_flavor_mix',
    'term_types', 'terms', 'caption_examples', 'allowed_signup_domains', 'whitelist_email_addresses'
  ] loop
    execute format('drop trigger if exists touch_modified on public.%I', t);
    execute format('create trigger touch_modified before update on public.%I for each row execute function public.touch_modified()', t);
  end loop;
end $$;

-- ============================================ storage: admin image management
-- Uploads already work (own folder, see assignment4.sql). Deleting or replacing
-- someone else's image needs to see and remove the object, so admins get that
-- for the public photos bucket only.

drop policy if exists "admin_photos_select" on storage.objects;
create policy "admin_photos_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (select public.has_admin_access()));

drop policy if exists "admin_photos_delete" on storage.objects;
create policy "admin_photos_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (select public.has_admin_access()));

-- ==================================================== functions the app calls

-- Sign-in rules. With no domains and no whitelisted emails everyone may sign
-- up; once either list has rows, an email must match one. Admins always pass,
-- so these lists can never lock the owner out. Uses the caller's own email,
-- so it can't be used to probe the lists.
create or replace function public.my_signup_allowed()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_domain text;
begin
  if auth.uid() is null then
    return false;
  end if;
  if public.has_admin_access() then
    return true;
  end if;
  if not exists (select 1 from public.allowed_signup_domains)
     and not exists (select 1 from public.whitelist_email_addresses) then
    return true;
  end if;

  select lower(email::text) into v_email from auth.users where id = auth.uid();
  if v_email is null then
    return false;
  end if;
  v_domain := split_part(v_email, '@', 2);

  return exists (
           select 1 from public.whitelist_email_addresses w where lower(w.email_address) = v_email
         )
      or exists (
           select 1 from public.allowed_signup_domains d
           where v_domain = lower(d.apex_domain)
              or right(v_domain, length(d.apex_domain) + 1) = '.' || lower(d.apex_domain)
         );
end;
$$;

revoke all on function public.my_signup_allowed() from public, anon;
grant execute on function public.my_signup_allowed() to authenticated;

-- Model ids the caption and chat routes try, in order. Only names, no secrets.
create or replace function public.active_llm_models()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select m.provider_model_id::text
  from public.llm_models m
  join public.llm_providers p on p.id = m.llm_provider_id
  where m.is_active and lower(p.name) = 'google'
  order by m.fallback_order, m.id;
$$;

revoke all on function public.active_llm_models() from public, anon;
grant execute on function public.active_llm_models() to authenticated;

-- ============================================================= bootstrap ==
-- The first superadmin is still granted by hand (see admin.sql). From here on,
-- superadmins grant regular admin from the Users page via admin_set_admin().

notify pgrst, 'reload schema';
