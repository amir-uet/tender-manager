-- =====================================================================
--  TENDER MANAGEMENT APP — Migration 0001: Initial schema
--  Target : Supabase (PostgreSQL 15+), EU region project
--  Run    : Supabase Dashboard → SQL Editor → paste → Run
--           (or save as supabase/migrations/0001_initial_schema.sql
--            and run `supabase db push`)
--
--  Sections
--    0. Extensions
--    1. Enum types
--    2. Profiles (users + roles) and auth hook
--    3. Permission helper functions (used by RLS + app)
--    4. Core tables: tenders, members, status history
--    5. Tasks
--    6. Documents + version history
--    7. Comments
--    8. Activity log (automatic, trigger-based)
--    9. Notifications + reminder log
--   10. Tags, settings, saved filters
--   11. Status-change RPC (business rules)
--   12. Dashboard view
--   13. Row Level Security policies
--   14. Storage bucket + policies
--   15. GDPR helpers (export / anonymise)
--   16. Seed data + first-run instructions
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. EXTENSIONS
-- ---------------------------------------------------------------------
create extension if not exists "pgcrypto";   -- gen_random_uuid()
create extension if not exists "pg_trgm";    -- fuzzy ILIKE search on client names


-- ---------------------------------------------------------------------
-- 1. ENUM TYPES
--    Enums keep the data clean and make dropdowns trivial in the UI.
-- ---------------------------------------------------------------------
create type public.user_role          as enum ('admin', 'manager', 'member', 'viewer');
create type public.tender_status      as enum ('identified', 'qualifying', 'in_progress',
                                               'under_review', 'submitted', 'won', 'lost',
                                               'cancelled', 'no_bid');
create type public.priority_level     as enum ('low', 'medium', 'high');
create type public.task_status        as enum ('open', 'done');
create type public.document_category  as enum ('rfp', 'proposal', 'pricing', 'legal', 'other');
create type public.tender_member_role as enum ('lead', 'contributor');


-- ---------------------------------------------------------------------
-- 2. PROFILES
--    One row per login user. Mirrors auth.users; holds the app role.
--    Personal data kept to a minimum (GDPR data-minimisation).
-- ---------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name     text not null default '',
  email         text not null unique,
  role          public.user_role not null default 'viewer',
  is_active     boolean not null default true,      -- deactivate instead of delete
  avatar_url    text,
  notify_email  boolean not null default true,      -- user opt-out for reminder emails
  anonymised_at timestamptz,                        -- set by anonymise_user()
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Generic "touch updated_at" trigger function, reused by several tables
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile when someone signs up / is invited.
-- The VERY FIRST user becomes admin; everyone after that starts as viewer
-- and an admin promotes them.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when not exists (select 1 from public.profiles) then 'admin' else 'viewer' end::public.user_role
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------------------------------------------------------------------
-- 3. PERMISSION HELPERS
--    SECURITY DEFINER so they can read profiles without triggering RLS
--    recursion. Marked STABLE so Postgres caches them per statement.
-- ---------------------------------------------------------------------

-- Role of the logged-in user, or NULL if not logged in / deactivated
create or replace function public.my_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active = true;
$$;

create or replace function public.is_admin()
returns boolean language sql stable as $$
  select public.my_role() = 'admin';
$$;

create or replace function public.is_manager_or_admin()
returns boolean language sql stable as $$
  select public.my_role() in ('admin', 'manager');
$$;

-- Anyone allowed to create/modify content (everyone except viewer)
create or replace function public.is_editor()
returns boolean language sql stable as $$
  select public.my_role() in ('admin', 'manager', 'member');
$$;

-- NOTE: can_edit_tender() is defined in section 4, AFTER the tenders and
-- tender_members tables, because SQL-language functions are validated
-- at creation time and must find the tables they read.


-- ---------------------------------------------------------------------
-- 4. TENDERS, TEAM MEMBERS, STATUS HISTORY
-- ---------------------------------------------------------------------
create table public.tenders (
  id                  uuid primary key default gen_random_uuid(),
  reference_no        text not null unique,                 -- e.g. TND-2026-014
  title               text not null,
  client_name         text not null,
  description         text,
  category            text,                                 -- free text for now; tags cover the rest
  status              public.tender_status not null default 'identified',
  priority            public.priority_level not null default 'medium',
  estimated_value     numeric(14, 2),
  currency            char(3) not null default 'EUR',
  submission_deadline timestamptz,
  owner_id            uuid references public.profiles (id) on delete set null,
  outcome_date        date,                                 -- required for won / lost
  outcome_reason      text,                                 -- dropdown value (price, timing, ...)
  outcome_note        text,                                 -- free text
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  archived_at         timestamptz,                          -- soft delete

  -- Full-text search column, maintained automatically by Postgres
  search_vector tsvector generated always as (
       setweight(to_tsvector('english', coalesce(reference_no, '')), 'A')
    || setweight(to_tsvector('english', coalesce(title, '')),        'A')
    || setweight(to_tsvector('english', coalesce(client_name, '')),  'B')
    || setweight(to_tsvector('english', coalesce(description, '')),  'C')
  ) stored,

  -- Business rule: Won / Lost must carry an outcome date
  constraint tenders_outcome_date_required
    check (status not in ('won', 'lost') or outcome_date is not null)
);

create index tenders_status_idx      on public.tenders (status);
create index tenders_owner_idx       on public.tenders (owner_id);
create index tenders_deadline_idx    on public.tenders (submission_deadline);
create index tenders_search_idx      on public.tenders using gin (search_vector);
create index tenders_client_trgm_idx on public.tenders using gin (client_name gin_trgm_ops);

create trigger tenders_set_updated_at
  before update on public.tenders
  for each row execute function public.set_updated_at();

-- Extra people working on a tender (besides the owner)
create table public.tender_members (
  tender_id      uuid not null references public.tenders (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  role_on_tender public.tender_member_role not null default 'contributor',
  added_by       uuid references public.profiles (id) on delete set null,
  added_at       timestamptz not null default now(),
  primary key (tender_id, user_id)
);

-- Can the current user edit a specific tender?
--   admin / manager : any tender
--   member          : only tenders they own or are a team member of
--   viewer          : never
-- (Placed here because it reads tenders + tender_members, created above.)
create or replace function public.can_edit_tender(p_tender_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager_or_admin()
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
      );
$$;

-- Immutable trail of every status change (who, when, why)
create table public.tender_status_history (
  id          bigint generated always as identity primary key,
  tender_id   uuid not null references public.tenders (id) on delete cascade,
  from_status public.tender_status,                       -- NULL on creation
  to_status   public.tender_status not null,
  changed_by  uuid references public.profiles (id) on delete set null,
  note        text,
  changed_at  timestamptz not null default now()
);

create index tender_status_history_tender_idx on public.tender_status_history (tender_id, changed_at);

-- Trigger: write a history row on creation and on every status change.
-- The note comes from a transaction-local setting written by
-- change_tender_status() (section 11); direct updates get a NULL note.
create or replace function public.record_status_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.tender_status_history (tender_id, from_status, to_status, changed_by, note)
    values (new.id, null, new.status, auth.uid(), 'Tender created');
  elsif new.status is distinct from old.status then
    insert into public.tender_status_history (tender_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(),
            nullif(current_setting('app.status_note', true), ''));
  end if;
  return new;
end $$;

create trigger tenders_status_history
  after insert or update of status on public.tenders
  for each row execute function public.record_status_change();


-- ---------------------------------------------------------------------
-- 5. TASKS
-- ---------------------------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  tender_id    uuid not null references public.tenders (id) on delete cascade,
  title        text not null,
  description  text,
  assignee_id  uuid references public.profiles (id) on delete set null,
  due_date     date,
  priority     public.priority_level not null default 'medium',
  status       public.task_status not null default 'open',
  completed_at timestamptz,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index tasks_tender_idx   on public.tasks (tender_id);
create index tasks_assignee_idx on public.tasks (assignee_id, status);
create index tasks_due_idx      on public.tasks (due_date) where status = 'open';

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- Keep completed_at in sync with status
create or replace function public.set_task_completed_at()
returns trigger language plpgsql as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := now();
  elsif new.status = 'open' then
    new.completed_at := null;
  end if;
  return new;
end $$;

create trigger tasks_completed_at
  before insert or update of status on public.tasks
  for each row execute function public.set_task_completed_at();

-- In-app notification when a task is assigned to someone else
create or replace function public.notify_task_assignee()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and new.assignee_id is distinct from auth.uid() then
    insert into public.notifications (user_id, tender_id, task_id, kind, title, body)
    values (new.assignee_id, new.tender_id, new.id, 'assigned', 'New task assigned to you', new.title);
  end if;
  return new;
end $$;
-- (trigger created in section 9, after the notifications table exists)


-- ---------------------------------------------------------------------
-- 6. DOCUMENTS + VERSION HISTORY
--    A "document" is the logical file (e.g. "Technical Proposal").
--    Every upload adds a document_versions row; nothing is overwritten.
--    Storage path convention: <tender_id>/<document_id>/v<n>-<file_name>
-- ---------------------------------------------------------------------
create table public.documents (
  id                 uuid primary key default gen_random_uuid(),
  tender_id          uuid not null references public.tenders (id) on delete cascade,
  name               text not null,
  category           public.document_category not null default 'other',
  current_version_id uuid,                                  -- FK added below
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.document_versions (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents (id) on delete cascade,
  version_no   integer not null,                            -- set by trigger
  storage_path text not null unique,                        -- path inside the bucket
  file_name    text not null,
  file_size    bigint not null check (file_size >= 0),
  mime_type    text,
  change_note  text,                                        -- "what changed in this version"
  uploaded_by  uuid references public.profiles (id) on delete set null,
  uploaded_at  timestamptz not null default now(),
  unique (document_id, version_no)
);

alter table public.documents
  add constraint documents_current_version_fk
  foreign key (current_version_id) references public.document_versions (id) on delete set null;

create index documents_tender_idx          on public.documents (tender_id);
create index document_versions_doc_idx     on public.document_versions (document_id, version_no desc);

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

-- BEFORE insert: give the new version the next number (locks the parent
-- document row so two simultaneous uploads cannot get the same number)
create or replace function public.assign_version_no()
returns trigger language plpgsql as $$
begin
  perform 1 from public.documents where id = new.document_id for update;
  select coalesce(max(version_no), 0) + 1
    into new.version_no
    from public.document_versions
   where document_id = new.document_id;
  return new;
end $$;

create trigger document_versions_assign_no
  before insert on public.document_versions
  for each row execute function public.assign_version_no();

-- AFTER insert: point the document at its newest version
create or replace function public.set_current_version()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.documents
     set current_version_id = new.id
   where id = new.document_id;
  return new;
end $$;

create trigger document_versions_set_current
  after insert on public.document_versions
  for each row execute function public.set_current_version();


-- ---------------------------------------------------------------------
-- 7. COMMENTS (threaded, with @mentions)
-- ---------------------------------------------------------------------
create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  tender_id  uuid not null references public.tenders (id) on delete cascade,
  parent_id  uuid references public.comments (id) on delete cascade,   -- NULL = top level
  body       text not null check (length(body) between 1 and 5000),
  author_id  uuid references public.profiles (id) on delete set null,
  mentions   uuid[] not null default '{}',                             -- profile ids mentioned
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);

create index comments_tender_idx on public.comments (tender_id, created_at);


-- ---------------------------------------------------------------------
-- 8. ACTIVITY LOG
--    Filled ONLY by triggers → cannot be skipped or forged from the app.
--    Rows survive tender deletion (tender_id becomes NULL, details stay).
-- ---------------------------------------------------------------------
create table public.activity_log (
  id          bigint generated always as identity primary key,
  tender_id   uuid references public.tenders (id) on delete set null,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,          -- insert | update | delete
  entity_type text not null,          -- tender | task | document | document_version | comment
  entity_id   uuid,
  details     jsonb,                  -- update: {field: {from, to}}   insert/delete: {summary, ...}
  created_at  timestamptz not null default now()
);

create index activity_log_tender_idx on public.activity_log (tender_id, created_at desc);
create index activity_log_actor_idx  on public.activity_log (actor_id, created_at desc);

create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_json    jsonb;
  v_tender  uuid;
  v_details jsonb;
begin
  -- Snapshot of the affected row (OLD for deletes, NEW otherwise)
  if tg_op = 'DELETE' then v_json := to_jsonb(old); else v_json := to_jsonb(new); end if;

  -- Resolve the parent tender for this row
  v_tender := case tg_table_name
                when 'tenders'           then (v_json ->> 'id')::uuid
                when 'document_versions' then (select d.tender_id from public.documents d
                                                where d.id = (v_json ->> 'document_id')::uuid)
                else (v_json ->> 'tender_id')::uuid
              end;

  -- If that tender no longer exists (it is being deleted right now), do not
  -- reference it — the FK would fail. The details still say what it was.
  if v_tender is not null
     and not exists (select 1 from public.tenders where id = v_tender) then
    v_tender := null;
  end if;

  if tg_op = 'UPDATE' then
    -- Store only the fields that actually changed
    select jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value))
      into v_details
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o on o.key = n.key
     where n.value is distinct from o.value
       and n.key not in ('updated_at', 'search_vector', 'current_version_id');
    if v_details is null then
      return null;                       -- nothing meaningful changed
    end if;
  else
    v_details := jsonb_strip_nulls(jsonb_build_object(
      'summary',      coalesce(v_json ->> 'title', v_json ->> 'name',
                               v_json ->> 'file_name', left(v_json ->> 'body', 120)),
      'reference_no', v_json ->> 'reference_no'
    ));
  end if;

  insert into public.activity_log (tender_id, actor_id, action, entity_type, entity_id, details)
  values (v_tender, auth.uid(), lower(tg_op), rtrim(tg_table_name, 's'),
          (v_json ->> 'id')::uuid, v_details);
  return null;
end $$;

create trigger tenders_log_activity
  after insert or update or delete on public.tenders
  for each row execute function public.log_activity();
create trigger tasks_log_activity
  after insert or update or delete on public.tasks
  for each row execute function public.log_activity();
create trigger documents_log_activity
  after insert or update or delete on public.documents
  for each row execute function public.log_activity();
create trigger document_versions_log_activity
  after insert or update or delete on public.document_versions
  for each row execute function public.log_activity();
create trigger comments_log_activity
  after insert or update or delete on public.comments
  for each row execute function public.log_activity();


-- ---------------------------------------------------------------------
-- 9. NOTIFICATIONS (in-app bell) + REMINDER LOG (email de-duplication)
-- ---------------------------------------------------------------------
create table public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  tender_id  uuid references public.tenders (id) on delete cascade,
  task_id    uuid references public.tasks (id) on delete cascade,
  kind       text not null,   -- deadline_reminder | task_due | mention | assigned | status_change
  title      text not null,
  body       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_unread_idx on public.notifications (user_id) where read_at is null;

-- Written by the daily reminder Edge Function so the same reminder is
-- never emailed twice. rule examples: deadline_7d, deadline_3d,
-- deadline_1d, overdue, task_1d, task_due
create table public.reminder_log (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  entity_type text not null,          -- tender | task
  entity_id   uuid not null,
  rule        text not null,
  sent_at     timestamptz not null default now(),
  unique (user_id, entity_type, entity_id, rule)
);

-- Now the notifications table exists, attach the task-assignment trigger
create trigger tasks_notify_assignee
  after insert or update of assignee_id on public.tasks
  for each row execute function public.notify_task_assignee();

-- Notify everyone @mentioned in a comment (except the author)
create or replace function public.notify_mentions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, tender_id, kind, title, body)
  select u, new.tender_id, 'mention', 'You were mentioned in a comment', left(new.body, 200)
    from unnest(new.mentions) as u
   where u is distinct from new.author_id;
  return new;
end $$;

create trigger comments_notify_mentions
  after insert on public.comments
  for each row execute function public.notify_mentions();


-- ---------------------------------------------------------------------
-- 10. TAGS, APP SETTINGS, SAVED FILTERS
-- ---------------------------------------------------------------------
create table public.tags (
  id    uuid primary key default gen_random_uuid(),
  name  text not null unique,
  color text                                     -- hex, optional
);

create table public.tender_tags (
  tender_id uuid not null references public.tenders (id) on delete cascade,
  tag_id    uuid not null references public.tags (id) on delete cascade,
  primary key (tender_id, tag_id)
);

-- Key/value settings editable from the Admin → Settings screen
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

insert into public.app_settings (key, value, description) values
  ('company_name',                   '"Your Company"', 'Shown in header and exports'),
  ('default_currency',               '"EUR"',          'Pre-selected currency on new tenders'),
  ('reminder_days_before_deadline',  '[7, 3, 1]',      'Days before submission deadline to send reminders'),
  ('task_reminder_days_before',      '[1, 0]',         'Days before task due date to send reminders (0 = on the day)'),
  ('max_upload_mb',                  '25',             'Maximum document upload size in MB'),
  ('retention_years_closed_tenders', '5',              'Years to keep Won/Lost/Cancelled tenders before archiving');

-- Per-user saved filter presets for the tender list
create table public.saved_filters (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  name       text not null,
  filters    jsonb not null,                     -- {status:[...], owner:[...], ...}
  created_at timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 11. STATUS-CHANGE RPC
--     The app calls this instead of updating tenders.status directly so
--     the business rules and the "why" note are always enforced.
--     Call from the app:  supabase.rpc('change_tender_status', {...})
-- ---------------------------------------------------------------------
create or replace function public.change_tender_status(
  p_tender_id      uuid,
  p_new_status     public.tender_status,
  p_note           text,
  p_outcome_date   date default null,
  p_outcome_reason text default null
)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_old public.tender_status;
begin
  if not public.can_edit_tender(p_tender_id) then
    raise exception 'You are not allowed to change this tender' using errcode = '42501';
  end if;

  if coalesce(trim(p_note), '') = '' then
    raise exception 'A note is required when changing status';
  end if;

  select status into v_old from public.tenders where id = p_tender_id for update;
  if v_old is null then
    raise exception 'Tender not found';
  end if;

  if p_new_status = 'submitted' and not exists (
       select 1 from public.documents
        where tender_id = p_tender_id and category = 'proposal') then
    raise exception 'Upload a proposal document before marking the tender as Submitted';
  end if;

  if p_new_status in ('won', 'lost') and p_outcome_date is null then
    raise exception 'An outcome date is required for Won / Lost';
  end if;

  -- Hand the note to the history trigger (transaction-local setting)
  perform set_config('app.status_note', p_note, true);

  update public.tenders
     set status         = p_new_status,
         outcome_date   = coalesce(p_outcome_date, outcome_date),
         outcome_reason = coalesce(p_outcome_reason, outcome_reason)
   where id = p_tender_id;
end $$;


-- ---------------------------------------------------------------------
-- 12. DASHBOARD VIEW
--     security_invoker = the caller's RLS applies (Postgres 15+)
-- ---------------------------------------------------------------------
create or replace view public.tender_stats
with (security_invoker = true) as
select
  count(*) filter (where status in ('identified', 'qualifying', 'in_progress', 'under_review')) as open_count,
  count(*) filter (where status = 'submitted')                                                  as submitted_count,
  count(*) filter (where status = 'won')                                                        as won_count,
  count(*) filter (where status = 'lost')                                                       as lost_count,
  count(*) filter (where status in ('cancelled', 'no_bid'))                                     as dropped_count,
  round(100.0 * count(*) filter (where status = 'won')
        / nullif(count(*) filter (where status in ('won', 'lost')), 0), 1)                     as win_rate_pct,
  coalesce(sum(estimated_value) filter (where status in
        ('identified', 'qualifying', 'in_progress', 'under_review', 'submitted')), 0)            as pipeline_value,
  coalesce(sum(estimated_value) filter (where status = 'won'), 0)                                as won_value
from public.tenders
where archived_at is null;


-- ---------------------------------------------------------------------
-- 13. ROW LEVEL SECURITY
--     Rule of thumb: everyone logged in can READ everything (single team),
--     WRITE depends on role, history tables are append-only.
-- ---------------------------------------------------------------------
alter table public.profiles              enable row level security;
alter table public.tenders               enable row level security;
alter table public.tender_members        enable row level security;
alter table public.tender_status_history enable row level security;
alter table public.tasks                 enable row level security;
alter table public.documents             enable row level security;
alter table public.document_versions     enable row level security;
alter table public.comments              enable row level security;
alter table public.activity_log          enable row level security;
alter table public.notifications         enable row level security;
alter table public.reminder_log          enable row level security;   -- no policies = service role only
alter table public.tags                  enable row level security;
alter table public.tender_tags           enable row level security;
alter table public.app_settings          enable row level security;
alter table public.saved_filters         enable row level security;

-- profiles ------------------------------------------------------------
create policy "profiles: read all" on public.profiles
  for select to authenticated using (public.my_role() is not null);

create policy "profiles: edit own (not role)" on public.profiles
  for update to authenticated
  using  (id = auth.uid())
  with check (id = auth.uid() and role = public.my_role() and is_active = true);

create policy "profiles: admin manage" on public.profiles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- tenders -------------------------------------------------------------
create policy "tenders: read all" on public.tenders
  for select to authenticated using (public.my_role() is not null);

create policy "tenders: editors create" on public.tenders
  for insert to authenticated
  with check (public.is_editor()
              and created_by = auth.uid()
              and (public.is_manager_or_admin() or owner_id = auth.uid()));

create policy "tenders: owners/managers update" on public.tenders
  for update to authenticated
  using (public.can_edit_tender(id)) with check (public.can_edit_tender(id));

create policy "tenders: admin delete" on public.tenders
  for delete to authenticated using (public.is_admin());

-- tender_members --------------------------------------------------------
create policy "members: read all" on public.tender_members
  for select to authenticated using (public.my_role() is not null);

create policy "members: manage if can edit tender" on public.tender_members
  for all to authenticated
  using (public.can_edit_tender(tender_id)) with check (public.can_edit_tender(tender_id));

-- tender_status_history (append-only via trigger) ------------------------
create policy "status history: read all" on public.tender_status_history
  for select to authenticated using (public.my_role() is not null);

-- tasks -----------------------------------------------------------------
create policy "tasks: read all" on public.tasks
  for select to authenticated using (public.my_role() is not null);

create policy "tasks: create if can edit tender" on public.tasks
  for insert to authenticated
  with check (public.can_edit_tender(tender_id) and created_by = auth.uid());

create policy "tasks: update if can edit tender or assignee" on public.tasks
  for update to authenticated
  using (public.is_editor() and (public.can_edit_tender(tender_id) or assignee_id = auth.uid()))
  with check (public.is_editor() and (public.can_edit_tender(tender_id) or assignee_id = auth.uid()));

create policy "tasks: delete if can edit tender" on public.tasks
  for delete to authenticated using (public.can_edit_tender(tender_id));

-- documents -------------------------------------------------------------
create policy "documents: read all" on public.documents
  for select to authenticated using (public.my_role() is not null);

create policy "documents: create if can edit tender" on public.documents
  for insert to authenticated
  with check (public.can_edit_tender(tender_id) and created_by = auth.uid());

create policy "documents: update if can edit tender" on public.documents
  for update to authenticated
  using (public.can_edit_tender(tender_id)) with check (public.can_edit_tender(tender_id));

create policy "documents: managers delete" on public.documents
  for delete to authenticated using (public.is_manager_or_admin());

-- document_versions (append-only; admin may delete) ----------------------
create policy "versions: read all" on public.document_versions
  for select to authenticated using (public.my_role() is not null);

create policy "versions: upload if can edit tender" on public.document_versions
  for insert to authenticated
  with check (uploaded_by = auth.uid() and exists (
    select 1 from public.documents d
     where d.id = document_id and public.can_edit_tender(d.tender_id)));

create policy "versions: admin delete" on public.document_versions
  for delete to authenticated using (public.is_admin());

-- comments --------------------------------------------------------------
create policy "comments: read all" on public.comments
  for select to authenticated using (public.my_role() is not null);

create policy "comments: editors create" on public.comments
  for insert to authenticated
  with check (public.is_editor() and author_id = auth.uid());

create policy "comments: edit own" on public.comments
  for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

create policy "comments: delete own or admin" on public.comments
  for delete to authenticated using (author_id = auth.uid() or public.is_admin());

-- activity_log (read-only) ----------------------------------------------
create policy "activity: read all" on public.activity_log
  for select to authenticated using (public.my_role() is not null);

-- notifications (own only; inserted by triggers / service role) ---------
create policy "notifications: own" on public.notifications
  for select to authenticated using (user_id = auth.uid());

create policy "notifications: mark own read" on public.notifications
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "notifications: delete own" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

-- tags ------------------------------------------------------------------
create policy "tags: read all" on public.tags
  for select to authenticated using (public.my_role() is not null);

create policy "tags: managers manage" on public.tags
  for all to authenticated
  using (public.is_manager_or_admin()) with check (public.is_manager_or_admin());

create policy "tender_tags: read all" on public.tender_tags
  for select to authenticated using (public.my_role() is not null);

create policy "tender_tags: manage if can edit tender" on public.tender_tags
  for all to authenticated
  using (public.can_edit_tender(tender_id)) with check (public.can_edit_tender(tender_id));

-- app_settings ----------------------------------------------------------
create policy "settings: read all" on public.app_settings
  for select to authenticated using (public.my_role() is not null);

create policy "settings: admin manage" on public.app_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- saved_filters (private to each user) ----------------------------------
create policy "saved filters: own" on public.saved_filters
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());


-- ---------------------------------------------------------------------
-- 14. STORAGE BUCKET + POLICIES
--     Private bucket; files are served through short-lived signed URLs.
--     Object path: <tender_id>/<document_id>/v<n>-<file_name>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('tender-documents', 'tender-documents', false, 26214400)   -- 25 MB
on conflict (id) do nothing;

-- Storage policies are wrapped in a DO block: on some Supabase projects
-- the SQL editor role may not own storage.objects. If so, this block is
-- skipped with a NOTICE instead of rolling back the whole migration, and
-- the 3 policies can be added via Dashboard → Storage → Policies.
-- Re-running is safe: existing policies are dropped first.
do $storage$
begin
  drop policy if exists "docs bucket: read for logged-in users"   on storage.objects;
  drop policy if exists "docs bucket: upload if can edit tender"  on storage.objects;
  drop policy if exists "docs bucket: admin delete"               on storage.objects;

  create policy "docs bucket: read for logged-in users" on storage.objects
    for select to authenticated
    using (bucket_id = 'tender-documents' and public.my_role() is not null);

  -- First folder in the path is the tender id → reuse can_edit_tender()
  create policy "docs bucket: upload if can edit tender" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'tender-documents'
                and public.can_edit_tender(((storage.foldername(name))[1])::uuid));

  create policy "docs bucket: admin delete" on storage.objects
    for delete to authenticated
    using (bucket_id = 'tender-documents' and public.is_admin());
exception
  when insufficient_privilege then
    raise notice 'Storage policies skipped (no privilege) — add them in Dashboard → Storage → Policies';
end
$storage$;


-- ---------------------------------------------------------------------
-- 15. GDPR HELPERS
-- ---------------------------------------------------------------------

-- Right of access / portability: everything we hold about one user.
-- Admins can export anyone; a user can export themselves.
create or replace function public.export_user_data(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v jsonb;
begin
  if not (public.is_admin() or p_user_id = auth.uid()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'exported_at',    now(),
    'profile',        (select to_jsonb(p) from public.profiles p where p.id = p_user_id),
    'tenders_owned',  (select coalesce(jsonb_agg(jsonb_build_object(
                          'id', id, 'reference_no', reference_no, 'title', title)), '[]')
                         from public.tenders where owner_id = p_user_id),
    'tasks_assigned', (select coalesce(jsonb_agg(to_jsonb(t)), '[]')
                         from public.tasks t where t.assignee_id = p_user_id),
    'comments',       (select coalesce(jsonb_agg(to_jsonb(c)), '[]')
                         from public.comments c where c.author_id = p_user_id),
    'activity',       (select coalesce(jsonb_agg(to_jsonb(a)), '[]')
                         from public.activity_log a where a.actor_id = p_user_id)
  ) into v;

  return v;
end $$;

-- Right to erasure: strip personal data but keep business records intact.
-- The server should ALSO disable the auth account (Admin API "ban") after
-- calling this — the profile row is kept so history shows "Former user".
create or replace function public.anonymise_user(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot anonymise your own account';
  end if;

  update public.profiles
     set full_name     = 'Former user',
         email         = 'anonymised-' || left(p_user_id::text, 8) || '@example.invalid',
         avatar_url    = null,
         is_active     = false,
         notify_email  = false,
         anonymised_at = now()
   where id = p_user_id;

  delete from public.notifications where user_id = p_user_id;
  delete from public.saved_filters where user_id = p_user_id;
  delete from public.reminder_log  where user_id = p_user_id;
end $$;


-- ---------------------------------------------------------------------
-- 16. SEED DATA (optional) + FIRST-RUN INSTRUCTIONS
--
--   1. Run this whole file.
--   2. Sign up the first user in the app (or Dashboard → Auth → Add user).
--      That first user automatically becomes admin.
--   3. Optional demo data:   select public.seed_sample_data();
--   4. Promote others later:  update public.profiles set role = 'manager'
--                             where email = 'colleague@example.com';
-- ---------------------------------------------------------------------
create or replace function public.seed_sample_data()
returns text language plpgsql security definer set search_path = public as $$
declare
  v_admin uuid;
  v_t1 uuid; v_t2 uuid; v_t3 uuid;
begin
  select id into v_admin from public.profiles where role = 'admin' order by created_at limit 1;
  if v_admin is null then
    return 'No admin user found — sign up the first user, then run again.';
  end if;
  if exists (select 1 from public.tenders) then
    return 'Tenders already exist — seed skipped.';
  end if;

  insert into public.tenders (reference_no, title, client_name, status, priority,
                              estimated_value, submission_deadline, owner_id, created_by,
                              outcome_date, outcome_reason)
  values
    ('TND-2026-001', 'ERP Implementation for Logistics Firm',   'Nordic Freight AB',      'in_progress',  'high',   120000, now() + interval '12 days', v_admin, v_admin, null, null),
    ('TND-2026-002', 'Warehouse Automation Feasibility Study',  'Baltic Retail Group',    'qualifying',   'medium',  45000, now() + interval '25 days', v_admin, v_admin, null, null),
    ('TND-2026-003', 'Fleet Telematics Platform',               'CityMove GmbH',          'submitted',    'high',    98000, now() - interval '5 days',  v_admin, v_admin, null, null),
    ('TND-2026-004', 'Customer Portal Redesign',                'Alpine Insurance SA',    'won',          'medium',  62000, now() - interval '40 days', v_admin, v_admin, current_date - 20, null),
    ('TND-2026-005', 'Data Migration Services',                 'Harbour Bank NV',        'lost',         'low',     30000, now() - interval '60 days', v_admin, v_admin, current_date - 35, 'price'),
    ('TND-2026-006', 'IoT Monitoring for Cold Chain',           'FreshLine Logistics',    'identified',   'medium',  75000, now() + interval '45 days', v_admin, v_admin, null, null);
  -- (No RETURNING INTO here: PL/pgSQL rejects it for multi-row inserts.
  --  The ids we need are looked up by reference number below.)

  select id into v_t1 from public.tenders where reference_no = 'TND-2026-001';
  select id into v_t2 from public.tenders where reference_no = 'TND-2026-002';
  select id into v_t3 from public.tenders where reference_no = 'TND-2026-003';

  insert into public.tasks (tender_id, title, assignee_id, due_date, priority, created_by) values
    (v_t1, 'Draft technical proposal',        v_admin, current_date + 5,  'high',   v_admin),
    (v_t1, 'Prepare pricing sheet',           v_admin, current_date + 8,  'high',   v_admin),
    (v_t1, 'Collect reference letters',       v_admin, current_date + 3,  'medium', v_admin),
    (v_t2, 'Go / no-go meeting',              v_admin, current_date + 2,  'high',   v_admin),
    (v_t3, 'Follow up with client on result', v_admin, current_date + 10, 'low',    v_admin);

  insert into public.tags (name, color) values
    ('Public sector', '#2563eb'), ('Software', '#16a34a'), ('Consulting', '#f59e0b')
  on conflict (name) do nothing;

  return '6 sample tenders, 5 tasks and 3 tags created.';
end $$;

-- Only runnable from the SQL editor / service role, never from the app
revoke all on function public.seed_sample_data() from public, anon, authenticated;

-- =====================================================================
--  END OF MIGRATION 0001
-- =====================================================================
