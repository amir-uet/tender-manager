-- =====================================================================
--  supabase/checks/security_check.sql                         Step 8.4
--  READ-ONLY security check of the database. Changes nothing.
--  Run in Supabase → SQL Editor → Run, any time (e.g. after every
--  database change, and before handover).
--
--  It returns ONE table: one row per check, with
--    result  = OK, or CHECK (look at "details")
--    check   = what was checked
--    details = what was found
--  Expected for this app: every row says OK.
-- =====================================================================

with
-- 1. Every app table must have Row Level Security switched on
no_rls as (
  select c.relname as name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
),
-- 2. No rule may let EVERYONE (incl. signed-out visitors) read or write
open_policies as (
  select tablename || ': "' || policyname || '"' as name
    from pg_policies
   where schemaname = 'public'
     and (roles && array['anon', 'public']::name[])
     and coalesce(qual, 'true') in ('true', '(true)')
),
-- 3. Functions that run with elevated rights must not be callable by
--    signed-out visitors (trigger functions can't be called directly;
--    the small role helpers are safe and needed by the access rules)
anon_definer_functions as (
  select p.proname as name
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prosecdef
     and p.prorettype <> 'trigger'::regtype
     and p.proname not in ('my_role', 'can_edit_tender')
     and has_function_privilege('anon', p.oid, 'execute')
),
-- 4. Views skip Row Level Security unless created "security_invoker"
risky_views as (
  select c.relname as name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'v'
     and not coalesce('security_invoker=true' = any(c.reloptions), false)
),
-- 5. The documents bucket must be private (files only via short links)
public_buckets as (
  select id as name from storage.buckets where public
),
-- 6. The audit log must not be writable through the API (only the
--    server's secret key and the database's own trigger write it)
editable_logs as (
  select t.privilege_type || ' for ' || t.grantee as name
    from information_schema.role_table_grants t
   where t.table_schema = 'public'
     and t.table_name = 'audit_events'
     and t.grantee in ('anon', 'authenticated')
     and t.privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
),
-- 8. Every rule must also require an ACTIVE account: it has to call one
--    of the role helpers, which ignore deactivated people (0006)
inactive_access as (
  select schemaname || '.' || tablename || ': "' || policyname || '"' as name
    from pg_policies
   where schemaname in ('public', 'storage')
     and coalesce(qual, '') || ' ' || coalesce(with_check, '')
         !~ '(my_role|is_admin|is_editor|is_manager_or_admin|can_edit_tender)\('
)
select result, "check", details from (
  select 1 as n, case when count(*) = 0 then 'OK' else 'CHECK' end as result,
         'Row Level Security on every table' as "check",
         coalesce(string_agg(name, ', '), 'all tables protected') as details from no_rls
  union all
  select 2, case when count(*) = 0 then 'OK' else 'CHECK' end,
         'No rule open to signed-out visitors',
         coalesce(string_agg(name, ', '), 'none') from open_policies
  union all
  select 3, case when count(*) = 0 then 'OK' else 'CHECK' end,
         'Elevated functions closed to signed-out visitors',
         coalesce(string_agg(name, ', '), 'none callable') from anon_definer_functions
  union all
  select 4, case when count(*) = 0 then 'OK' else 'CHECK' end,
         'No views that bypass the access rules',
         coalesce(string_agg(name, ', '), 'none') from risky_views
  union all
  select 5, case when count(*) = 0 then 'OK' else 'CHECK' end,
         'Storage buckets private',
         coalesce(string_agg(name, ', '), 'all private') from public_buckets
  union all
  select 6, case when count(*) = 0 then 'OK' else 'CHECK' end,
         'Audit log can''t be edited through the API',
         coalesce(string_agg(name, ', '), 'read-only') from editable_logs
  union all
  -- 7. The role helpers must answer true/false, never "unknown" (0003)
  select 7, case when public.is_admin() is not null and public.is_editor() is not null
                   and public.is_manager_or_admin() is not null then 'OK' else 'CHECK' end,
         'Role checks are NULL-safe (0003 installed)',
         case when public.is_admin() is not null then 'installed' else 'run 0003_null_safe_checks.sql' end
  union all
  select 8, case when count(*) = 0 then 'OK' else 'CHECK' end,
         'Deactivated people can''t reach any data (0006 installed)',
         coalesce(string_agg(name, ', '), 'every rule requires an active account') from inactive_access
) checks
order by n;
