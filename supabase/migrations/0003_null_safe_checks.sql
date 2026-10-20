-- =====================================================================
--  supabase/migrations/0003_null_safe_checks.sql
--  *** SECURITY FIX ***                                       Step 8.2
--  Run ONCE in Supabase → SQL Editor → Run. Safe to run again.
--
--  The problem (found in the Milestone 8 security review):
--    The role helpers (is_admin, is_manager_or_admin, is_editor,
--    can_edit_tender) answered "unknown" (NULL) — not "false" — when
--    NOBODY is signed in. In SQL, "if not <unknown> then refuse" does
--    NOT refuse. So two functions could be called by someone who is not
--    signed in at all (with the public anon key), provided they knew the
--    internal id of a person:
--      export_user_data      read a person's data
--      anonymise_user        anonymise a person (0001 version: anyone;
--                            0002 version: deactivated people only)
--    change_tender_status had the same check, but Row Level Security
--    still stopped it ("Tender not found"); it gets the same hardening.
--    Signed-in people were always checked correctly, and the app never
--    makes these calls without a signed-in user. Row Level Security on
--    the tables was NOT affected (there, "unknown" counts as "no").
--
--  The fix — two independent layers:
--    1. The helpers now always answer true or false.
--    2. Visitors who aren't signed in (role "anon") can no longer call
--       the app's action functions at all.
--  Also re-run 0002_gdpr.sql (updated with NULL-safe checks too).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Helpers: never "unknown" (coalesce(..., false))
--    Same names and results as before for signed-in people, so every
--    Row Level Security policy keeps working unchanged.
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(public.my_role() = 'admin', false);
$$;

create or replace function public.is_manager_or_admin()
returns boolean
language sql
stable
as $$
  select coalesce(public.my_role() in ('admin', 'manager'), false);
$$;

create or replace function public.is_editor()
returns boolean
language sql
stable
as $$
  select coalesce(public.my_role() in ('admin', 'manager', 'member'), false);
$$;

create or replace function public.can_edit_tender(p_tender_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_manager_or_admin()
    or (
      public.my_role() = 'member'
      and exists (
        select 1
          from public.tenders t
         where t.id = p_tender_id
           and (
             t.owner_id = auth.uid()
             or exists (select 1 from public.tender_members m
                         where m.tender_id = t.id and m.user_id = auth.uid())
           )
      )
    ),
    false);
$$;


-- ---------------------------------------------------------------------
-- 2. Action functions: signed-in people (and the server's secret key)
--    only. Postgres lets everyone ("public") run new functions unless
--    told otherwise, so that is taken away first.
-- ---------------------------------------------------------------------
revoke execute on function public.export_user_data(uuid) from public, anon;
revoke execute on function public.anonymise_user(uuid)   from public, anon;
revoke execute on function public.change_tender_status(uuid, public.tender_status, text, date, text) from public, anon;

grant execute on function public.export_user_data(uuid) to authenticated, service_role;
grant execute on function public.anonymise_user(uuid)   to authenticated, service_role;
grant execute on function public.change_tender_status(uuid, public.tender_status, text, date, text) to authenticated, service_role;
