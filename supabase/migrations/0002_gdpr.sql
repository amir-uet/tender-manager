-- =====================================================================
--  supabase/migrations/0002_gdpr.sql                          Step 8.1
--  GDPR helpers, improved. Run ONCE in Supabase → SQL Editor → Run.
--  Safe to run again (it only replaces the two functions).
--
--  Step 8.2 update: both permission checks are now NULL-safe — re-run
--  this file after installing Step 8.2 (see 0003_null_safe_checks.sql).
--
--  1. export_user_data(user)  — right of access / portability
--     Now includes EVERYTHING the app holds about a person: profile,
--     team memberships, tenders owned/created, status changes made,
--     tasks, uploaded documents, comments written, comments that
--     mention them, their activity, notifications, saved filters and
--     reminder history. Admins can export anyone; people can export
--     themselves.
--
--  2. anonymise_user(user)    — right to erasure
--     Replaces name and email with "Former user" (business records stay
--     intact, so history still makes sense), and now ALSO:
--       • replaces "@Their Name" in comments with "@Former user" — in
--         the comment text, in the activity log copy of it, and in
--         "you were mentioned" notifications
--       • only works on a DEACTIVATED account (deactivate first: a
--         two-step safety net against anonymising the wrong person)
--       • does nothing if the account is already anonymised
--     The app then also changes the login email and blocks the login in
--     Supabase Auth (that part needs the secret key, so it runs in the
--     app, not here).
--
--  Not covered automatically: a name typed as plain text (without @)
--  inside a comment or description. Admins are told so in the app.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Export everything about one person (JSON)
-- ---------------------------------------------------------------------
create or replace function public.export_user_data(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  -- Admins can export anyone; a person can export themselves.
  -- coalesce(..., false): when nobody is signed in the test is "unknown",
  -- which must mean NO (security fix, Step 8.2 — see 0003).
  if not coalesce(public.is_admin() or p_user_id = auth.uid(), false) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'exported_at', now(),
    'about', 'Personal data held by the Tender Manager app about one person (GDPR Articles 15 and 20). '
             || 'Business records they worked on are listed by reference; other people''s data is left out.',

    -- Who they are
    'profile', (
      select jsonb_build_object(
        'id', p.id, 'full_name', p.full_name, 'email', p.email, 'role', p.role,
        'is_active', p.is_active, 'email_reminders', p.notify_email, 'avatar_url', p.avatar_url,
        'created_at', p.created_at, 'updated_at', p.updated_at, 'anonymised_at', p.anonymised_at)
      from public.profiles p where p.id = p_user_id),

    -- Tenders they are on, own or created
    'tender_memberships', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', t.reference_no, 'title', t.title, 'role_on_tender', m.role_on_tender, 'added_at', m.added_at)
        order by m.added_at), '[]')
      from public.tender_members m join public.tenders t on t.id = m.tender_id
      where m.user_id = p_user_id),
    'tenders_owned', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', reference_no, 'title', title, 'status', status) order by reference_no), '[]')
      from public.tenders where owner_id = p_user_id),
    'tenders_created', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', reference_no, 'title', title, 'created_at', created_at) order by created_at), '[]')
      from public.tenders where created_by = p_user_id),
    'status_changes_made', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', t.reference_no, 'from', h.from_status, 'to', h.to_status, 'note', h.note, 'changed_at', h.changed_at)
        order by h.changed_at), '[]')
      from public.tender_status_history h join public.tenders t on t.id = h.tender_id
      where h.changed_by = p_user_id),

    -- Work items
    'tasks_assigned', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', t.reference_no, 'title', k.title, 'description', k.description, 'due_date', k.due_date,
        'priority', k.priority, 'status', k.status, 'completed_at', k.completed_at, 'created_at', k.created_at)
        order by k.created_at), '[]')
      from public.tasks k join public.tenders t on t.id = k.tender_id
      where k.assignee_id = p_user_id),
    'tasks_created', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', t.reference_no, 'title', k.title, 'created_at', k.created_at) order by k.created_at), '[]')
      from public.tasks k join public.tenders t on t.id = k.tender_id
      where k.created_by = p_user_id),
    'documents_uploaded', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', t.reference_no, 'document', d.name, 'version', v.version_no, 'file_name', v.file_name,
        'file_size', v.file_size, 'change_note', v.change_note, 'uploaded_at', v.uploaded_at)
        order by v.uploaded_at), '[]')
      from public.document_versions v
      join public.documents d on d.id = v.document_id
      join public.tenders t on t.id = d.tender_id
      where v.uploaded_by = p_user_id),

    -- Conversations
    'comments_written', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', t.reference_no, 'id', c.id, 'body', c.body, 'created_at', c.created_at, 'edited_at', c.edited_at)
        order by c.created_at), '[]')
      from public.comments c join public.tenders t on t.id = c.tender_id
      where c.author_id = p_user_id),
    -- Written by others, so only WHERE they were mentioned, not the text
    'mentioned_in_comments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tender', t.reference_no, 'comment_id', c.id, 'created_at', c.created_at)
        order by c.created_at), '[]')
      from public.comments c join public.tenders t on t.id = c.tender_id
      where p_user_id = any(c.mentions) and c.author_id is distinct from p_user_id),

    -- What they did (the audit trail) and what the app sent them
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'when', a.created_at, 'action', a.action, 'what', a.entity_type, 'tender', t.reference_no, 'details', a.details)
        order by a.id), '[]')
      from public.activity_log a left join public.tenders t on t.id = a.tender_id
      where a.actor_id = p_user_id),
    'notifications', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'kind', n.kind, 'title', n.title, 'body', n.body, 'read_at', n.read_at, 'created_at', n.created_at)
        order by n.created_at), '[]')
      from public.notifications n where n.user_id = p_user_id),
    'saved_filters', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', s.name, 'filters', s.filters, 'created_at', s.created_at) order by s.created_at), '[]')
      from public.saved_filters s where s.user_id = p_user_id),
    'reminder_emails', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'about', r.entity_type, 'rule', r.rule, 'sent_at', r.sent_at) order by r.sent_at), '[]')
      from public.reminder_log r where r.user_id = p_user_id)
  ) into v;

  return v;
end $$;


-- ---------------------------------------------------------------------
-- 2. Anonymise one person (right to erasure)
-- ---------------------------------------------------------------------
create or replace function public.anonymise_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name     text;
  v_active   boolean;
  v_done     timestamptz;
  v_mention  text;
  c_former   constant text := '@Former user';
begin
  -- coalesce(..., false): "nobody signed in" must mean NO (Step 8.2)
  if not coalesce(public.is_admin(), false) then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot anonymise your own account';
  end if;

  -- Lock the row so two admins can't run this at the same time
  select full_name, is_active, anonymised_at
    into v_name, v_active, v_done
    from public.profiles where id = p_user_id
     for update;
  if not found then
    raise exception 'User not found';
  end if;
  if v_done is not null then
    return;                                  -- already anonymised: nothing to do
  end if;
  if v_active then
    raise exception 'Deactivate the account first';
  end if;

  -- 1. "@Their Name" in comment text → "@Former user"
  if coalesce(trim(v_name), '') <> '' then
    v_mention := '@' || v_name;

    update public.comments
       set body = replace(body, v_mention, c_former)
     where p_user_id = any(mentions)
       and position(v_mention in body) > 0;

    -- That update was auto-logged as "comment edited" (with the old text
    -- inside). Those entries were made in THIS transaction (created_at =
    -- now()) — remove them; the erasure itself isn't a real edit.
    delete from public.activity_log
     where entity_type = 'comment'
       and action = 'update'
       and created_at = now()
       and actor_id is not distinct from auth.uid();

    -- Earlier log entries and notifications that quote the comment text
    update public.activity_log
       set details = replace(details::text, v_mention, c_former)::jsonb
     where entity_type = 'comment'
       and position(v_mention in details::text) > 0;

    update public.notifications
       set body = replace(body, v_mention, c_former)
     where kind = 'mention'
       and position(v_mention in body) > 0;
  end if;

  -- 2. The profile: no name, no email, can't sign in, no emails
  update public.profiles
     set full_name     = 'Former user',
         email         = 'anonymised-' || left(p_user_id::text, 8) || '@example.invalid',
         avatar_url    = null,
         is_active     = false,
         notify_email  = false,
         anonymised_at = now()
   where id = p_user_id;

  -- 3. Personal items with no business value
  delete from public.notifications where user_id = p_user_id;
  delete from public.saved_filters where user_id = p_user_id;
  delete from public.reminder_log  where user_id = p_user_id;
end $$;
