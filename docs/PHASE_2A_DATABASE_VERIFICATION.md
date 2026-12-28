# Phase 2A database verification

## Status

Source review completed against 001 and 002. No isolated PostgreSQL/Supabase instance was available in the shell. CLI 3.8.0 was used against CROW Project (reference ending `cpp`, dashboard production label, designated development project). Migration 003 was permanently executed once on 2026-12-28. Automatic token refresh remains pending.

The hosted migration list showed 001 and 002 matched and 003 absent. The schema preflight at 05:24 UTC on 2026-12-28 found no missing or mismatched expected columns, the actor function present, Phase 2A objects absent and RLS enabled on the checked existing tables. The taxonomy counts were 9 exams, 10 subjects, 37 exam/subject pairs and 7 languages, totaling 63. Aggregate counts were 2 Auth users, 2 profiles, 3 tasks, 0 recorded minutes, 1 target, 2 institutes, 3 memberships and 2 invitations. These are point-in-time counts, not proof of record equivalence.

The privilege preflight confirmed the exam/subject composite primary key and required referenced keys, existing task and target constraints, and no anonymous task access or shared RPC execution. Authenticated users cannot update account status, insert roles or read invitations. Existing task title insert and notes update remain permitted, while direct task-date update is denied. All seven expected event triggers were present and enabled. Read-only checks do not prove runtime RLS, trigger behavior or complete schema equivalence.

The source review found additive tables, nullable task/target references, defaults for existing task schedule state and no data deletion, reset or replay. Existing IDs, dates, notes, statuses and recorded minutes are not rewritten by 003. New tables enable RLS, grant authenticated reads only and use active-account ownership checks. Writes use the actor-scoped RPC. Catalog changes are restricted to trusted database operators. Mapping triggers enforce compatible global topics and prevent cycles and mapped identity changes. Unique rule/nominal-date keys and conflict handling protect generation from duplicates. A moved or cancelled occurrence retains its identity and history and loses any legacy sharing flag. New Phase 2 tasks cannot be shared through the legacy projection.

These are static findings. Foreign keys, triggers, effective grants, event hooks and SQL syntax still require PostgreSQL execution. Existing creator and academy policies are not changed by 003. Existing restricted creator sharing remains available for legacy records. No new public profile projection is introduced.

## Isolated verification

Use an authorized empty, disposable Supabase database with 001 and 002 applied and taxonomy seeded. Do not run `supabase/tests/phase2a.sql` on the occupied hosted project. Apply 003 only after explicit approval for the isolated environment. Run the entire test file as postgres after checking external triggers. It creates fictional identities and catalog fixtures within a transaction and ends with ROLLBACK. Verify rollback independently. Test both anon and authenticated roles, including denied writes, cross-owner links, inactive accounts, progress separation, moved/cancelled work and existing Phase 1 creator and academy tests.

The SQL suite checks sequential retry. Concurrent generation requires two independent connections to a disposable database with a committed test fixture visible to both. Issue the same rule/date generation concurrently, then verify one occurrence per rule/nominal date and clean up by discarding the isolated environment. Also test revision versus generation races, cross-owner direct API reads and existing-record field and minute comparisons. No concurrent or HTTP database test has been run here.

## Hosted rollback-only rehearsal — completed 2026-12-28

The verified project had history 001/002 only. Read-only baseline fingerprints covered public/private relation metadata, columns, constraints, indexes, policies, functions, triggers, event triggers and existing application records. The seven event-trigger definitions were reviewed and fingerprinted. The RLS trigger enables RLS on new public tables; extension-specific hooks do not apply to 003. PostgREST notifications are transactional. Server log messages may persist.

The exact reviewed [hosted rehearsal](../supabase/tests/phase2a_hosted_rehearsal.sql) ran in one transaction with a 2-second lock timeout and 60-second statement timeout. Its SHA256 is `15b16f35052d3c36badc24d3a3a076f9983580e1774a0829ec11241888cf2611`. It incorporates the unmodified 003 body without its transaction wrapper. Temporary synthetic identities and catalogue fixtures ran inside a savepoint and were rolled back before the final transaction rollback. No migration history was written.

The CLI returned 32/32 passing assertions, plus the structural RLS, privilege and record checks. [Individual expected and actual results](../supabase/tests/phase2a_hosted_rehearsal_results.json) are retained. Independent read-only verification found all Phase 2A objects absent, zero fixture users, creators and institutes, unchanged schema/security and application record fingerprints, history 001/002, two existing Auth users and all 63 taxonomy records. Auth user count was checked, not a full Auth session fingerprint.

This was PostgreSQL role-based testing, not authenticated HTTP testing. Sequential generation retries passed. Concurrent generation, revision/generation races and full recurrence revision behavior remain unverified. The original empty-database suite was not run directly against the occupied project.

## Hosted rehearsal procedure reference

1. Confirm CROW Org → CROW Project and its approved development project reference in the dashboard. Do not infer identity from the database name or the branch label. Confirm current connectivity, availability, backup/recovery readiness and a quiet maintenance window. Inspect enabled event-trigger definitions and external hooks; the known seven names alone do not prove absence of external side effects.
2. In SQL Editor as postgres, run the entire `supabase/tests/phase2a_preflight_readonly.sql`. Expect history 001 and 002, no 003, no Phase 2A objects, nine exams and the established taxonomy counts. Compare other counts and policy fingerprint to the accepted baseline. Stop on unexpected results or permissions. Keep aggregate results privately.
3. Regenerate the rehearsal locally with `node supabase/tests/build_phase2a_rehearsal.mjs`. Compare the SHA256 header with `Get-FileHash supabase/migrations/003_preparation_foundation.sql -Algorithm SHA256`. Inspect the complete generated file. It removes the migration's outer transaction and wraps the body in BEGIN/ROLLBACK with lock and statement timeouts. It fingerprints existing records inside the transaction and checks RLS and privileges. It does not insert fixtures or disable event triggers.
4. Only after explicit rehearsal approval, run the **entire** `supabase/tests/phase2a_rehearsal.generated.sql` in one SQL Editor execution. Never run selected fragments. DDL can take locks and invoke event triggers. If any error occurs, stop, preserve the error and issue ROLLBACK in the same session if it remains in an aborted transaction. Do not retry until reviewed.
5. Independently rerun the read-only preflight in a fresh query. Expect Phase 2A absent, unchanged history, counts, recorded minutes, policy fingerprint and event-trigger inventory. The success message precedes rollback and is not proof of rollback. Investigate any differences, including concurrent activity.

The hosted rehearsal verifies structural application and record preservation only. It cannot replace isolated multi-user RLS and concurrency testing.

The read-only CLI alternatives already used here are `supabase db query --remote=<confirmed-project-ref> --read-only --file supabase/tests/phase2a_schema_preflight.sql` and the same command with `phase2a_privileges_preflight.sql`. Use the workspace CLI and verify the printed project name and reference. The CLI may write local connection metadata under `supabase/.temp`; never commit it.

## Permanent hosted execution — 2026-12-28

The reviewed 003 file was executed once with the workspace CLI SQL query command. Its SHA256 was `08ea47ee57b512a88dc20e0c60f2a3c9b49cced907fad96217853ec254e24107`; its body matched the accepted rehearsal. The rehearsal SHA256 was `15b16f35052d3c36badc24d3a3a076f9983580e1774a0829ec11241888cf2611`. The preflight matched the previous baseline. The command exited successfully. No seeds, 001/002 replay or migration-history repair ran.

Read-only verification found all 10 new tables with RLS enabled, 10 policies, no anonymous table reads or authenticated direct writes on those tables, restricted RPC execution, 33 indexes, and 59 validated constraints in the new-table/occurrence check. Ten constraints on existing preparation tables also validated, and the task guard trigger was present. Existing application fingerprints and old security definitions matched the preflight. All 63 taxonomy rows and both Auth users remained. No new public tasks were found.

The interactive HTTP test stopped at the second sign-in. The local report recorded token endpoint statuses 200 and 400, with no preparation requests or created preparation records. A temporary synthetic catalogue fixture was removed and independently verified absent. The user elected to keep authenticated workflow and concurrency tests pending. The successful sign-in may have created a normal Auth session; it was not revoked. No password recovery was performed.

The backup list returned no physical backups and PITR disabled. Transaction failure rolls back automatically. A guarded, rollback-default [recovery reference](../supabase/tests/phase2a_recovery_guarded.sql) was prepared for the case where new structures remain empty; it has not been executed or validated. If data exists, use a separately reviewed forward correction.

SQL execution initially left 003 local-only in migration history. The separately approved reconciliation subsequently registered 003 as applied. See the reconciliation record below.

## Migration-history reconciliation — 2026-12-28

CLI 3.8.0 confirmed `migration repair <version> --status applied --remote=<ref>` syntax. The verified CROW development project displayed the dashboard production label. Before repair, local versions were 001/002/003 and remote history contained 001/002 only.

The accepted 003 SHA256 and rehearsal checksum matched. All 89 checked column names and types and nine function bodies matched the migration. The table, policy, grant, constraint and index inventory matched the accepted post-migration inventory. Existing record and security fingerprints matched the prior baseline.

The authorized repair marked only 003 applied. Independent migration listing then matched 001/002/003 locally and remotely. Existing record and security fingerprints remained unchanged, with 63 taxonomy records and two Auth users. No migration SQL, seeds or resets were executed during reconciliation.

## Authentication and integration status

The prior Auth log window recorded HTTP 200 for the first sign-in and HTTP 400 for the second with code `invalid_credentials` and message `Invalid login credentials`. This does not distinguish an incorrect email from an incorrect password. No new sign-in, password reset, account creation or auth setting changes were attempted during reconciliation.

Authenticated preparation workflows, cross-account HTTP isolation, concurrent recurrence generation and revision races remain pending until two authorized sessions are available. The earlier 32/32 PostgreSQL assertions include sequential generation retries only. Automatic token refresh remains pending.

The backup listing returned no physical backups and PITR was disabled. The guarded recovery reference remains unvalidated and must not be executed without separate review and approval. No destructive recovery or infrastructure purchase occurred.

## Historical permanent hosted procedure

Do not reapply 003. The procedure below predates the successful execution recorded above.

1. Obtain separate approval after isolated security acceptance and successful rollback rehearsal. Reconfirm project identity, schema/history, backup readiness and preflight immediately before execution. Stop if 003 exists or is tracked.
2. In the confirmed project's SQL Editor, execute the full reviewed `supabase/migrations/003_preparation_foundation.sql` once. It includes BEGIN/COMMIT. Do not use db reset, db push or replay 001/002. On error, roll back an aborted session and investigate. Do not run seed data or fixtures.
3. Independently inspect new table RLS, grants, function EXECUTE grants, foreign keys, indexes and triggers. Compare existing counts, minute totals, policy fingerprint and event triggers with the preflight, allowing only the expected new objects/policies. Check all 63 taxonomy records and existing accounts, tasks, targets, institutions and memberships. Stop if discrepancies appear.
4. SQL Editor does not necessarily register migration history. After verifying actual schema equivalence and receiving approval for tracking repair, use the workspace CLI. First run `$env:SUPABASE_TELEMETRY_DISABLED='1'`, then `& .\node_modules\.bin\supabase.cmd migration list --remote=<confirmed-project-ref>`. If 003 is absent and 001/002 match, the proposed command is `& .\node_modules\.bin\supabase.cmd migration repair 003 --status applied --remote=<confirmed-project-ref>`. Replace the placeholder with the verified development reference. CLI 3.8.0 help confirms this syntax. Repair registers history without executing migration SQL. Do not put passwords or tokens on the command line.
5. Rerun migration list and independent read-only integrity checks. Record the actual outcome. Keep the application rollout gated until database and HTTP security acceptance passes. Any corrective migration or reversal needs separate review. Preserve new and existing records.
