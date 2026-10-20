-- =====================================================================
--  supabase/migrations/0006_active_accounts_only.sql
--  *** SECURITY FIX ***                                       Step 8.4
--  Run ONCE in Supabase → SQL Editor → Run. Safe to run again.
--
--  The problem (found in the Step 8.4 security review):
--    Almost every access rule asks "is this an ACTIVE team member?"
--    (through my_role(), which ignores deactivated people). Six small
--    "your own records" rules only asked "is this your record?":
--      notifications   read / mark read / delete your own
--      saved filters   your own
--      comments        edit your own, delete your own
--    Deactivating someone did not block their Supabase login, so a
--    deactivated person who still knew their password could — outside
--    the app, using the public API directly — read, mark or delete
--    their old notifications (tender titles, comment snippets) and
--    their saved filters. The app itself always turned them away, and
--    everything else (tenders, documents, comments…) stayed closed.
--    (Comment edits were already stopped by the comments read rule;
--    those two rules are tightened too, so every rule says the same.)
--
--  The fix — two independent layers:
--    1. This file: those six rules now also require an ACTIVE account.
--    2. The app (admin/users/actions.ts): deactivating someone now also
--       blocks their login in Supabase Auth; reactivating unblocks it.
--  Nothing changes for active users.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Notifications: your own, while your account is active
-- ---------------------------------------------------------------------
drop policy if exists "notifications: own" on public.notifications;
create policy "notifications: own" on public.notifications
  for select to authenticated
  using (user_id = auth.uid() and public.my_role() is not null);

drop policy if exists "notifications: mark own read" on public.notifications;
create policy "notifications: mark own read" on public.notifications
  for update to authenticated
  using      (user_id = auth.uid() and public.my_role() is not null)
  with check (user_id = auth.uid() and public.my_role() is not null);

drop policy if exists "notifications: delete own" on public.notifications;
create policy "notifications: delete own" on public.notifications
  for delete to authenticated
  using (user_id = auth.uid() and public.my_role() is not null);


-- ---------------------------------------------------------------------
-- 2. Saved filters (tender list views): your own, while active
-- ---------------------------------------------------------------------
drop policy if exists "saved filters: own" on public.saved_filters;
create policy "saved filters: own" on public.saved_filters
  for all to authenticated
  using      (user_id = auth.uid() and public.my_role() is not null)
  with check (user_id = auth.uid() and public.my_role() is not null);


-- ---------------------------------------------------------------------
-- 3. Comments: edit / delete your own while active; admins may delete
--    any (is_admin() already means "active admin")
-- ---------------------------------------------------------------------
drop policy if exists "comments: edit own" on public.comments;
create policy "comments: edit own" on public.comments
  for update to authenticated
  using      (author_id = auth.uid() and public.my_role() is not null)
  with check (author_id = auth.uid() and public.my_role() is not null);

drop policy if exists "comments: delete own or admin" on public.comments;
create policy "comments: delete own or admin" on public.comments
  for delete to authenticated
  using ((author_id = auth.uid() and public.my_role() is not null) or public.is_admin());
