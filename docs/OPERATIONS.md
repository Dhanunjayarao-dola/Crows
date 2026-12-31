# Free Early Access operations

## Ownership and launch

Public URL and operator contact are not configured. The repository remote is the source of truth for the code. Use the organization's approved access controls for GitHub, Supabase and LiveKit. Do not share service-role keys or personal passwords with staff.

Before inviting users, approve the production project and HTTPS host, verified email sender, privacy and retention terms, recovery procedure, monitoring and media worker. Apply only reviewed migrations to the separate production project. Set exact origins and redirect URLs. Keep payment switches off and verify protected endpoints against ordinary accounts. No public deployment has been made.

## Team access

Use existing scoped staff permissions for community operations. Creator and academy verification, recruitment, support and finance require separate scope reviews. Keep financial administration separate from moderation. Never grant platform-wide access to promotion staff. Staff should use normal authenticated accounts.

For initial provisioning, obtain the founder's explicit approval of the account identifier and exact scopes. An authorized operator verifies identity out of band, records the approval, grants only the required existing scope using the reviewed backend procedure, and checks both allowed and denied actions. Record actor, recipient, scope, time and reason in the audit trail. On departure revoke the scope, verify the next request is denied, and record the result. Do not use broad service-role access as a staff login. Missing support-case tooling must be resolved before promising support.

## Daily

- Check Auth delivery failures, API/Edge errors and latency, LiveKit usage and active rooms.
- Check database/storage/egress and video queue. Use the read-only aggregate query and threshold tool described in [Phase 9](PHASE_9_READINESS.md).
- Review community reports, recruitment source verification and creator/academy requests through authorized interfaces. Refer private or financial issues to the appropriate owner.
- Check support reports and record incidents without tokens, passwords or private attachments.

## Weekly

- Review access grants and revoke stale scopes with approval. Review audit events and moderation appeals.
- Review capacity trends, quota alerts, failed media jobs and backup evidence. Increase invitations only within measured capacity.
- Review dependency advisories and outstanding acceptance. Schedule a short founder summary with decisions needing approval.

## Incident handling

For suspected exposure, restrict the affected feature at the backend, preserve redacted evidence and notify the owner. Avoid deleting records or changing access policies without review. Restore service only after the cause is understood and authorization tests pass. For quota exhaustion, pause new uploads or live admissions while keeping preparation available. Document timing, affected scope and follow-up.

## Recovery

The development project has no listed physical backups, PITR is disabled and the guarded recovery reference has not been validated. GitHub does not back up database or storage. Before launch agree recovery objectives and a backup schedule with the owner. Use an approved secure backup destination for schema, application and Auth dependencies, financial audit records and storage metadata. Back up media objects separately and keep a protected inventory of Edge Function configuration and secrets in the approved secret manager. Never place dumps on a borrowed laptop or in Git.

Restore only into a separately authorized isolated environment. Verify schema, RLS, Auth integration, record counts, ledger balance and object checksums; document measured recovery time and recovery point. Never run the guarded recovery reference against the occupied project. Recovery frequency and retention remain owner decisions. Test the procedure before public launch.

## Future commercial activation

Real checkout, withdrawals and settlements remain disabled. Commercial activation requires separate approval, provider onboarding, seller verification, tax and consumer review, finalized refund terms and independent payment acceptance. Rotate exposed sandbox credentials securely before future sandbox use.
