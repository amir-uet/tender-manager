-- =====================================================================
--  supabase/migrations/0004_retention.sql                     Step 8.2
--  The retention rule: closed tenders are archived automatically after
--  a set number of years. Run ONCE in Supabase → SQL Editor → Run.
--  Safe to run again (adds one column if missing, replaces three functions).
--
--  The number of years is the existing setting
--  "retention_years_closed_tenders" (default 5; 0 = never archive),
--  changed by admins on Admin → Settings.
--
--  "Closed" = Won, Lost, Cancelled or No bid. The closing date is:
--    1. the result date (outcome_date) for Won / Lost, otherwise
--    2. the date the tender moved to its current status, otherwise
--    3. the date it was last changed.
--
--  Archiving = archived_at is set. Nothing is deleted: the tender just
--  disappears from lists, dashboard, search and exports, and an admin
--  can restore it at any time (Admin → Settings). A restored tender is
--  marked retention_exempt, so the daily job doesn't archive it again.
-- =====================================================================


-- ---------------------------------------------------------------------
-- New column: "keep this one" (set when an admin restores a tender)
-- ---------------------------------------------------------------------
alter table public.tenders
  add column if not exists retention_exempt boolean not null default false;


-- ---------------------------------------------------------------------
-- The setting, as a whole number of years (0 = never archive)
-- ---------------------------------------------------------------------
create or replace function public.retention_years()
returns integer
language sql
stable
set search_path = public
as $$
  select greatest(0, coalesce(
    (select (value #>> '{}')::integer
       from public.app_settings
      where key = 'retention_years_closed_tenders'),
    5));
$$;


-- ---------------------------------------------------------------------
-- Which tenders the rule would archive right now (for the preview on
-- the Settings page, and for the archiving below — one rule, one place)
-- ---------------------------------------------------------------------
create or replace function public.tenders_due_for_archive()
returns table (
  id           uuid,
  reference_no text,
  title        text,
  client_name  text,
  status       public.tender_status,
  closed_on    date
)
language sql
stable
set search_path = public
as $$
  select t.id, t.reference_no, t.title, t.client_name, t.status, c.closed_on
    from public.tenders t
   cross join lateral (
     select coalesce(
              t.outcome_date,
              (select max(h.changed_at)::date
                 from public.tender_status_history h
                where h.tender_id = t.id and h.to_status = t.status),
              t.updated_at::date) as closed_on
   ) c
   where public.retention_years() > 0
     and t.archived_at is null
     and not t.retention_exempt
     and t.status in ('won', 'lost', 'cancelled', 'no_bid')
     and c.closed_on < (current_date - make_interval(years => public.retention_years()))::date
   order by c.closed_on, t.reference_no;
$$;


-- ---------------------------------------------------------------------
-- Archive them. Allowed for admins ("Archive now" on the Settings page)
-- and for the daily job (secret key = service_role). Returns how many.
-- ---------------------------------------------------------------------
create or replace function public.archive_due_tenders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  -- coalesce(..., false): "nobody signed in" must mean NO
  if not coalesce(
    public.is_admin()
    or coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') = 'service_role',
    false
  ) then
    raise exception 'Admins only' using errcode = '42501';
  end if;

  update public.tenders
     set archived_at = now()
   where id in (select d.id from public.tenders_due_for_archive() d);

  get diagnostics v_count = row_count;
  return v_count;
end $$;


-- ---------------------------------------------------------------------
-- Signed-in people (and the server's secret key) only — never visitors
-- who aren't signed in (same rule as 0003_null_safe_checks.sql)
-- ---------------------------------------------------------------------
revoke execute on function public.retention_years()         from public, anon;
revoke execute on function public.tenders_due_for_archive() from public, anon;
revoke execute on function public.archive_due_tenders()     from public, anon;

grant execute on function public.retention_years()         to authenticated, service_role;
grant execute on function public.tenders_due_for_archive() to authenticated, service_role;
grant execute on function public.archive_due_tenders()     to authenticated, service_role;
