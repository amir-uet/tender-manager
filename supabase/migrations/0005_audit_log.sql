-- =====================================================================
--  supabase/migrations/0005_audit_log.sql                     Step 8.3
--  The audit log: WHO did WHAT security-relevant thing, and WHEN.
--  Run ONCE in Supabase → SQL Editor → Run. Safe to run again.
--
--  Different from the Activity feed (activity_log), which records
--  changes to tenders, tasks, documents and comments. The audit log
--  records the rest:
--    sign-ins (and failed ones), sign-outs, password changes,
--    invitations, role changes, deactivation, anonymisation,
--    exports and downloads, retention settings and archiving.
--
--  Who writes it:
--    • this database itself, for role / active / anonymised changes on
--      profiles (a trigger, so even changes made in the Supabase
--      dashboard are recorded)
--    • the app's server with the secret key, for everything else
--  Nobody can change or delete entries from the app. Only admins can
--  read them. Entries older than 2 years are removed by the daily job
--  (personal data is kept no longer than needed).
--
--  Data minimisation: no IP addresses, no typed email addresses, no
--  names — only ids, so an anonymised person shows as "Former user".
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. The table
-- ---------------------------------------------------------------------
create table if not exists public.audit_events (
  id              bigint generated always as identity primary key,
  at              timestamptz not null default now(),
  actor_id        uuid references public.profiles (id) on delete set null, -- who did it (null = the system)
  action          text not null,                                           -- e.g. 'sign_in', 'role_changed'
  subject_user_id uuid references public.profiles (id) on delete set null, -- the person it was about, if any
  details         jsonb not null default '{}'::jsonb                       -- e.g. {"from":"member","to":"manager"}
);

create index if not exists audit_events_at_idx     on public.audit_events (at desc);
create index if not exists audit_events_action_idx on public.audit_events (action);
create index if not exists audit_events_actor_idx  on public.audit_events (actor_id);


-- ---------------------------------------------------------------------
-- 2. Access: admins read; nobody writes through the API
--    (the server's secret key and the trigger below bypass this)
-- ---------------------------------------------------------------------
alter table public.audit_events enable row level security;

drop policy if exists "audit: admins read" on public.audit_events;
create policy "audit: admins read" on public.audit_events
  for select using (public.is_admin());

revoke insert, update, delete, truncate on public.audit_events from anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. Profile changes are recorded by the database itself
-- ---------------------------------------------------------------------
create or replace function public.audit_profile_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    insert into public.audit_events (actor_id, action, subject_user_id, details)
    values (auth.uid(), 'role_changed', new.id, jsonb_build_object('from', old.role, 'to', new.role));
  end if;

  if new.anonymised_at is not null and old.anonymised_at is null then
    insert into public.audit_events (actor_id, action, subject_user_id)
    values (auth.uid(), 'user_anonymised', new.id);
  elsif new.is_active is distinct from old.is_active then
    insert into public.audit_events (actor_id, action, subject_user_id)
    values (auth.uid(), case when new.is_active then 'user_reactivated' else 'user_deactivated' end, new.id);
  end if;

  return null;
end $$;

drop trigger if exists profiles_audit on public.profiles;
create trigger profiles_audit
  after update of role, is_active, anonymised_at on public.profiles
  for each row execute function public.audit_profile_change();
