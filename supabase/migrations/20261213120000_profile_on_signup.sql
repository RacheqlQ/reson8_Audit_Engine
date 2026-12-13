-- Guarantee a public.profiles row for every confirmed Supabase auth user, so
-- the email confirmation link produces a usable profile even before the
-- browser callback runs. Idempotent: existing users are backfilled.

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, created_at, updated_at)
  values (
    new.id,
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    now(),
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

-- Backfill profiles for users created before this trigger existed.
insert into public.profiles (id, display_name)
select u.id, nullif(split_part(coalesce(u.email, ''), '@', 1), '')
from auth.users u
on conflict (id) do nothing;

revoke all on function public.handle_new_user_profile() from public, anon, authenticated;
