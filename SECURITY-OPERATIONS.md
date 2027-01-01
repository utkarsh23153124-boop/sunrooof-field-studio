# Field Studio security rollout

## Before publishing

1. Check the target project, the current migrations, private bucket, Auth session settings, approved email redirects, rate limits and recovery contacts. Take independent backups of Postgres and original Storage objects. Keep a separate recovery operator with access to the Supabase dashboard.
2. Enable authenticator app enrollment and verification in Supabase Auth. Run `npm run check:push` locally with synthetic data. Review applied migrations before running any missing SQL in filename order. The access migration `20261230043157_field_access_and_retention.sql` expects the two earlier migrations, Supabase Auth sessions and a dedicated project. The final migration `20261231000000_revision_reviews.sql` adds review receipts. Confirm that all existing staff and rooms belong to `sunrooof` before applying this backfill. Never assign a mixed dataset to one company.
3. Release the new application, API and policies together in a maintenance window. Have staff sync pending work first. An old cached app cannot perform the new admin challenge. Close old tabs and reopen the online app to update. Preserve any pending drafts. If the cutover fails, pause writes and restore the last verified compatible release under operator supervision.
4. Test two companies using separate accounts. Check the owner, assigned designer, unassigned designer, disabled staff and admins before and after MFA. Verify drawings, assignments, revisions, media download and export. Test an admin publishing and manually disabling a sample quotation. Anyone holding an active client link can still open it without a code or automatic expiry. Pricing configuration remains deployment-wide. Use separate deployments for different price books.
5. Verify a second device can resume a synced survey and open its media. Run a recovery drill with a disposable survey before relying on scheduled backups. Monitor failed backups, overdue scheduled removals, and claims that remain in progress.

## Staff and devices

- Enter each new staff member's lowercase work email, role and explicit company slug. Disable retired entries instead of recycling them. A role or enabled-state change requires a fresh sign-in. Keep separate identities across companies.
- Admins sign in and enroll their own authenticator on a trusted device. Keep the QR and setup key private. For a lost factor, an independent operator verifies the person, disables staff access, revokes sessions, removes the lost factor through trusted Auth administration, secures the work email and supervises re-enrollment after reactivation. Record the recovery. Never downgrade a role to bypass MFA.
- Online access is checked on requests, reconnect, return to the tab and every five minutes while active. A previously verified browser session can use cached drafts offline for up to 24 hours from its last successful check. After that, reconnect. Remote revocation cannot erase offline copies, exports or screenshots.
- Under **Sign in** or **Cloud rooms**, use **Device privacy** to enable the five-minute idle lock. A PIN protects the screen only. Use managed, encrypted devices and separate OS profiles. Keep the PIN safe and sync before handover. Never clear browser data while offline work is pending.
- For a demo, use **Sign in → Start private guest session**. This uses tab storage with capture and cloud sync off. Export any wanted drawings and choose **End private session** before handing back the device. The original workspace returns. Close other tabs and lock the OS profile before a different person takes over. A browser may restore tabs after closing.
- **Skip photos & video** hides room prompts. **Cloud rooms → Pause site uploads** pauses that account's pending media across rooms in this browser. A request already started may finish. Other devices and room edits continue syncing. Resume uploads and verify the queue is empty before signing out.

## Operator jobs

Use a restricted runner separate from the browser and Vercel build. Install with `npm ci --prefix ops --ignore-scripts`. Run `npm --prefix ops test` for a disposable PostgreSQL policy check. Run `npm test` and `npm run build` from the project root. The local tests need no service credential.

For live jobs inject `FIELD_MAINTENANCE_KEY` only from the runner's secret manager. Confirm the project origin in `ops/maintenance.mjs` first. This privileged operator spans all companies. Never put its key in the app, command line, source control or logs.

### Backup and recovery

Schedule a daily `node ops/maintenance.mjs backup /encrypted/new-folder.field-backup` to a fresh directory on an encrypted volume outside the checkout. Snapshots contain personal data in plaintext. Restrict permissions, keep an immutable copy with a separately protected manifest, and apply an approved retention period. Do not overlap with removal jobs. Retry incomplete or changing snapshots in a fresh folder.

Run `node ops/maintenance.mjs verify /encrypted/new-folder.field-backup` offline. It reparses editable drawings and history and verifies media against file and part hashes. In an isolated workspace import a sample .field.json and compare its measurements. Use records.json to match original media, placement, revisions and designer reviews. A review belongs only to its recorded room ID and revision. A null review count means the snapshot lacks review coverage. Check the revision review migration and PostgREST schema cache before treating the backup as complete. A zero count means the review table was available and empty. Verify a photo and play a video. Record time, counts and discrepancies. These exports supplement database and storage backups. They exclude Auth, staff, published quotations, incomplete uploads and device-only work. There is no automatic production restore.

### Offline verification and monitoring

Each backup reopens the drawings, revision history, review records and media before writing its completion manifest. An incomplete directory cannot pass verification. Set `FIELD_BACKUP_ROOT` to the absolute path of the encrypted parent directory outside this repo. Use the suffix `.field-backup` for each new snapshot folder. Run `npm run backup:check` to verify the newest completed snapshot offline. The command checks review coverage, a newer unfinished snapshot, timestamps and a maximum age of 24 hours by default. Set `FIELD_BACKUP_MAX_HOURS` to change the threshold. This command never connects to the service. With no folder configured the local push checks run synthetic recovery tests only. No job is scheduled by a push.

For signed-in users, **Cloud rooms → Sync on this tab** shows room save attempts, conflicts, the last request duration, how long this tab has observed work waiting, sent files and repeated upload attempts. Reopening the panel refreshes the figures. Reloading the tab resets them. The two Vercel handlers emit `api_response` events containing a fixed route name, elapsed milliseconds, HTTP status and whether the connection ended early. The application log events exclude customer data, request URLs, tokens and bodies. No external analytics service is configured.

### Retention

Capture only with permission. Admins may schedule an uploaded item for removal seven days ahead or cancel before collection. Database policy enforces a minimum of six days to allow for clock differences. The database operator can place a legal hold before the removal claim. No blanket age limit is applied.

Run `node ops/maintenance.mjs retention` for counts only. After policy approval, a single scheduled runner can use `node ops/maintenance.mjs retention --apply` to permanently remove due, unheld items. This is never enabled by deploying the web app. Review `field_private.removal_log` for completed removals. Failed storage confirmation retains the metadata and claim for retry. Deleting cloud media cannot remove copies already downloaded or retained in backups.

Run the read-only `ops/partial-upload-report.sql` in the operator SQL console to count old unpublished parts. Reconcile with the uploader and pending devices. Protect resumable uploads and holds. Remove only individually confirmed abandoned files through Storage administration after approval. Never delete from the Storage metadata table directly.

See the Supabase guides on [authenticator enrollment](https://supabase.com/docs/guides/auth/auth-mfa/totp), [session management](https://supabase.com/docs/guides/auth/sessions) and [row security](https://supabase.com/docs/guides/database/postgres/row-level-security).
