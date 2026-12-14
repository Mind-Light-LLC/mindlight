---
surface: phil-inbox
purpose: Tell a person what Phil did for them in the background, without making them go and check.
audience: operator
status: shipped
authority: >-
  phil_notifications_select_own and phil_notifications_update_read_own: the person's
  own rows (user_id = auth.uid()), not deleted, while they hold an active seat (team,
  admin or owner) in the row's organization. The browser holds SELECT, and UPDATE on
  read_at only, with no INSERT or DELETE, so dismissing a notice means marking it read.
  phil_notify_prefs_select_own, phil_notify_prefs_insert_own and phil_notify_prefs_update_own
  scope delivery preferences to the caller's own row on granted columns only.
  Verified on production by object 2026-11-10 and 2026-11-22.
reads:
  - '@api (philNotificationsApi)'
  - 'public.phil_notifications'
  - 'public.phil_notify_prefs'
writes:
  - 'public.phil_notifications (read_at only)'
  - 'public.phil_notify_prefs (inbox_enabled, sms_enabled, email_enabled, quiet_start_minute, quiet_end_minute, timezone, daily_cap)'
upstream: []
downstream: [chats, dashboard]
information_budget:
  primary: 'What Phil did for this person in this workspace that they have not read yet: the count on the rail button, and the notices behind it, newest first.'
  secondary:
    - How urgent each notice is, when it came, and which other channels carried it
    - Mark read, mark unread and mark all read
    - Per-workspace delivery preferences (channels, local quiet hours, IANA timezone and daily cap)
    - A small card in the top right when a notice arrives while the workspace is open, with Open and Later
  deferred:
    - The page a notice is about, one click away through its Open button
proven_by:
  - 'src/features/phil-inbox/PhilInboxRailButton.test.tsx'
  - 'src/features/phil-inbox/PhilNoticeAlertCard.test.tsx'
  - 'src/features/phil-inbox/usePhilNoticeAlert.test.tsx'
  - 'src/features/phil-inbox/PhilInboxPanel.test.tsx'
  - 'src/features/phil-inbox/PhilNotifyPrefsSection.test.tsx'
  - 'src/features/phil-inbox/usePhilInbox.test.tsx'
  - 'src/features/phil-inbox/usePhilNotifyPrefs.test.tsx'
  - 'src/features/phil-inbox/noticeModel.test.ts'
  - 'src/features/phil-inbox/notifyPrefsModel.test.ts'
  - 'supabase/tests/philNotifications.test.sql'
---

# Phil inbox (AO6)

Where Phil's background work shows up in the app, plus the per-person delivery
preferences for how Phil may reach them outside the app. Task runs and other
jobs write `phil_notifications` rows (service role only); this feature reads
them for the signed-in person and the current workspace, and lets the person
read and upsert their own `phil_notify_prefs` row.

- `PhilInboxRailButton`, the rail door. It takes the rail row's classes and
  icon size, and hosts the alert card. It renders nothing until the person has
  at least one notice, and nothing when the read fails, so it never shows a
  false zero. The badge is the unread count. Its mount in the V8 rail footer
  (after Memory and files) lands as a separate change.
- `PhilInboxPanel`, the dialog it opens: newest notices first, urgency, time,
  which other channels carried them (only a `sent` outcome counts), Open for a
  notice with an in-app `link_path` ("Open task" when the path names a task),
  mark read, mark unread, mark all read, and a toggle into
  `PhilNotifyPrefsSection`. Open marks the notice read and follows the path.
- `PhilNoticeAlertCard` and `usePhilNoticeAlert`, the in-app alert. The first
  successful read of a workspace is the baseline; a notice that appears on a
  later read pops up top right ("Phil finished a task", its title and body,
  the "Also sent by" line, Open and Later). Later hides it and leaves it unread.
  It is a polite live region, not a dialog, and drops away once read anywhere.
  `phil_notifications` is not in the `supabase_realtime` publication (checked
  on production 2026-12-09), so `usePhilInbox` polls every 30 seconds while
  the tab is visible, and reads nothing without a signed-in person.
- `PhilNotifyPrefsSection`, `usePhilNotifyPrefs`, and `notifyPrefsModel`, the
  AO6 part 2 delivery preferences surface for channels (`inbox_enabled`,
  `sms_enabled`, `email_enabled`), local quiet hours (`0..1439`), validated
  IANA timezone, and daily delivery cap (`0..20`).
- `usePhilInbox` and `noticeModel`, the react-query inbox reader and pure
  notice formatting rules.

Rules this feature respects:

- Data access through `@api` (`philNotificationsApi`) only.
- On `phil_notifications`, the browser holds UPDATE on `read_at` and nothing
  else, so "dismiss" means mark read. There is no delete.
- On `phil_notify_prefs`, the browser holds SELECT, INSERT, and UPDATE on its
  own row's granted columns only, keyed on `(nonprofit_id, user_id)` with
  `user_id` defaulting to `auth.uid()`. Channel toggles do not bypass SMS
  consent or suppression checks enforced by the delivery worker.
