# CROW authentication, privacy and authorization

## Phase 1B verification boundary

The contract below was checked on the isolated hosted development project in Phase 1C. The rollback-only PostgreSQL suite passed 54/54 assertions, and real authenticated HTTP checks covered two-account isolation, creator privacy, academy scope and invitation handling. Local browser data remains fictional and editable and cannot certify authorization.

## Authentication and access

- The signup trigger creates a student profile. Enable email confirmation and configure a signup email template containing the Supabase OTP. Google sign-in also requires a configured provider and the browser flag.
- The provider handles initial session, sign-in, sign-out, refresh and recovery events. It checks the Auth identity and reads the active profile, roles and current memberships. Focus, expiry and one-minute refreshes recheck access. Generations prevent old requests restoring a user after logout. A failed check clears protected UI. Database authorization applies independently to each new request.
- Recovery uses the Supabase email link returning to `/reset-password`. Only the SDK recovery event for the matching session opens the live change form. A successful update signs out the local session. The development token form is simulated. The recovery screen is a UI boundary, not a separate authorization mechanism for Supabase Auth.
- The development Site URL is `http://localhost:5173/`, with that URL and `http://localhost:5173/reset-password` allowlisted. Signup returns to the root and recovery to the reset route. A failed verification returned HTTP 403 with “One-time token not found”. A later fresh link reached the update form, the update returned 200, the new password logged in with 200 and the old password was rejected with 400. The cause of the earlier token failure was not established.
- The built-in Supabase mail provider is limited to organization members and two emails per hour per project on the documented default. Signup and recovery share the quota. Delivery is best effort. Use only controlled eligible identities for this development project. Production delivery needs separately approved SMTP or a Send Email hook. See [email delivery](https://supabase.com/docs/guides/auth/auth-smtp) and [rate limits](https://supabase.com/docs/guides/auth/rate-limits).
- Session restoration and normal login were observed. Automatic refresh near expiry is still pending independent verification. Do not force refresh to claim a pass.
- Anonymous clients receive no privileges on CROW tables or application RPCs. The actor check requires a confirmed, non-anonymous, active account without a current Auth ban. Service credentials and privileged operator access belong outside the browser.

## Database contract

| Resource or RPC | Authority and data |
|---|---|
| profiles, user_roles, creator_profiles | Active owner reads. Profile editing uses a column allowlist. Only the preparation mode is directly editable on creator rows. |
| preparation_tasks, preparation_targets | Owner reads and constrained writes. Direct access to another account’s rows is denied even for shared records. |
| notifications, taxonomy | Owners read and mark their notifications read. Authenticated users can read active catalogs and mappings. |
| roles, institutes, institute_members, faculty_profiles, verification_requests, audit_logs, private invites | No direct client grants. Verification, suspension, platform administration and audit review require trusted operations. |
| crow_activate_creator | Upserts the caller’s profile and unique individual_creator role atomically. Caller-supplied roles and verification decisions have no authority. |
| crow_creators, crow_shared_tasks | Authenticated discovery by public handle. Personal profile columns and verification notes stay out. Shared tasks expose only ID, title, exam slug, subject slug, task date and status. |
| crow_create_institute | Creates institute, original administrator membership, institutional role associations, review metadata and optional initial invitation in one transaction. An institution starts pending. |
| crow_memberships, crow_dashboard | Active membership is authoritative. Administrators receive their institution’s roster. Faculty receive only their own assignment. No global role bypass. |
| crow_academies | Verified directory plus a caller’s own active memberships. Public faculty entries require a public profile and show a teaching handle or generic label. No personal contacts, internal subjects, batches or verification documents. |
| crow_invite, crow_invitations, crow_accept | Active institute admins can invite faculty or another scoped administrator. Only the recipient can accept the stored role and assignments. |
| crow_request_deletion | Compares the signed-in Auth email, changes status to pending_deletion and records an audit event. |

A public creator can select tasks in My Preparation. The projection requires both public mode and an explicit task flag. Future-dated tasks stay hidden. Private mode hides all previously selected tasks on the next read while keeping the teaching profile available. Returning to public mode restores existing selections. Remove a selection to keep it private. Switching modes cannot recall an earlier response already viewed or copied. Notes, durations and personal targets never enter the shared projection.

## In-app invitations

Recipients open CROW Academies after verifying the invited email. No external email dispatch is configured. Invitations expire after seven days. Reissuing for the same address in the same academy cancels the previous pending invitation. Acceptance locks the row, checks the current confirmed Auth email, expiration, consumption and issuing administrator’s current membership and account status, then writes the membership, role and audit entry atomically. A new invite is required after revocation. Assignment labels are metadata only. There is no course or batch authorization engine yet.

## Account deletion and retention

1. The owner enters the current account email. The trusted request marks the profile private and pending deletion. CROW data access stops and the client attempts sign-out. This does not itself delete the Auth identity or invalidate every outstanding token.
2. A designated administrator must verify account ownership, restrict Auth sessions, check institute ownership and assign a successor where necessary. Record the decision and coordinate a reviewed cancellation or reinstatement if appropriate. Never grant users direct status writes.
3. No retention interval, irreversible deletion, automatic anonymization or scheduled purge is authorized. Records remain pending. Before any purge the product owner must approve identity verification, timing, appeals, legal holds, treatment of preparation and published records, institutional dependencies, audit retention, backups and recovery. Operators must document completion and independently review the outcome.
4. The legacy local sample deletion workflow only affects the browser’s fictional data.

## Open operational risks

Review existing verification decisions, shared flags, role grants, previously orphaned institutes, legacy invited memberships and status records before rollout. Migration 002 does not infer consent, repair historical identities or retroactively undo exposure. Old membership rows are not redeemable invitation tokens. Reissue invitations after review. Verification documents remain metadata only. Account review, invitation abuse controls, independent audit monitoring and production rate limits need operational validation.
