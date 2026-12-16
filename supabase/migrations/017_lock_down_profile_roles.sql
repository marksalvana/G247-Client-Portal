-- ─────────────────────────────────────────────────────────────────────────────
-- SECURITY: stop users from granting themselves privileges
--
--   1. Sign-up trigger took the new profile's role from raw_user_meta_data,
--      which the person signing up controls (supabase.auth.signUp({ options:
--      { data: { role: 'superadmin' } } }) with the public anon key). The role
--      now comes only from raw_app_meta_data, which only the service role can
--      set; anything else defaults to client_user.
--   2. The "profiles_update_self" policy let any signed-in user update every
--      column of their own profile through the REST API, including role and
--      company_id. A trigger now blocks non-superadmins from changing role,
--      company_id or email. Name / avatar initials stay self-editable.
--
-- Server code using the service role key is unaffected. Safe to re-run.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. Sign-up trigger: role only from app_metadata ─────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(new.raw_app_meta_data->>'role', 'client_user');
  v_name text := coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''),
                          split_part(new.email, '@', 1));
begin
  if v_role not in ('superadmin','pm','client_admin','client_user') then
    v_role := 'client_user';
  end if;
  insert into public.profiles (id, email, name, role, avatar_initials)
  values (new.id, new.email, v_name, v_role,
          upper(left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), new.email), 2)));
  return new;
end;
$$;

-- ── 2. Privileged profile columns are admin-only ────────────────────────────
-- Deliberately NOT security definer: current_user is the caller's API role
-- ('authenticated' / 'anon' from the browser, 'service_role' from the server).
create or replace function public.protect_profile_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not coalesce(public.is_superadmin(), false) then
    if new.role       is distinct from old.role
    or new.company_id is distinct from old.company_id
    or new.email      is distinct from old.email then
      raise exception 'Only an administrator can change role, company or email'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_columns on public.profiles;
create trigger protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();
