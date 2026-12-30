# Phase 6 — Academy ecosystem

## Design

The existing institutes, memberships, invitations and account roles remain authoritative. Migration 012 adds private academy courses, modules, lessons, batches, faculty assignments, enrolments, material links, submissions, announcements, reviews and an audit trail. The private tables deny direct client access. Security-definer RPCs check the active account and institute, course or batch scope before returning data or changing records.

Academy administrators manage their own institute; faculty receive explicit course or batch assignments. Platform administrators review verification applications and private supporting PDFs. Approval is never automatic. Suspension prevents new enrolment and removes student and faculty access. Existing institute verification values remain compatible with the original schema, with suspension recorded in the review history.

Published, verified courses are discoverable by exam, subject, language, duration and price. Free enrolment locks the batch before checking capacity and duplicate enrolments. Paid enrolment is test-pending and grants no access. Course completion, classroom attendance and personal study duration are separate.

## Shared services

The existing classroom and assessment RPCs use academy membership checks for academy-owned sessions and assessments. Assessment answers and scoring remain server-side. The preparation calendar displays authorized academy classes without copying them into personal study records. Private PDF links are signed for 60 seconds by the academy-material function after current authorization. Already issued links can remain usable until expiry. Verification documents and assignment submissions use separate authorization checks.

Lessons can reference linked course PDFs, published Daily Briefings, scoped classrooms and course assessments. Recorded lessons currently reuse published briefings; automatic classroom recording remains disabled. Assignment text and owned PDF submissions are supported. The academy workspace exposes actions and identifiers for administration; richer batch-specific material presentation and teaching performance views need further acceptance.

## Deployment and verification

Migration 012 is additive and depends on 001–011. It changes shared authorization functions to recognize academy classes and assessments. The hosted rehearsal ran the migration and transaction-local claim-based assertions inside a transaction ending in ROLLBACK. It used existing users only as temporary claims and did not create Auth users. A record fingerprint comparison ran before rollback. Independent read-only checks confirmed academy objects absent, history 001–011, two Auth users and 63 taxonomy rows after rollback.

Migration 012 was applied once to the designated CROW development project, then registered using CLI migration repair. Local and remote history match 001–012. The `academy-material` function was deployed with the existing backend configuration. No earlier migrations or seeds were replayed.

Post-deployment checks found 20 academy tables with RLS enabled, no direct client table grants, service-only signing access and a private PDF bucket. Anonymous HTTP catalog, signing RPC and Edge Function requests returned 401. Two independent database connections raced distinct eligible learners for a single seat. One confirmed and one received “Batch full”. The labelled fixture was removed and verified absent.

Post-deployment PostgreSQL claim-based checks passed for scoped administration, faculty, enrolment, classroom permissions, assessment scoring and revocation. Existing application and policy fingerprints matched. The Auth fingerprint later changed; it includes mutable Auth update metadata. Both users remained confirmed and unbanned, and no migration or fixture SQL writes Auth users. The cause of the change was not independently established.

Independent authenticated HTTP authorization and browser acceptance remain pending because no signed-in CROW session was available in the accessible browser. Database claims do not establish HTTP authorization. Physical media and earlier cross-account checks remain outstanding.

The final local migration SHA-256 is `BC4C3EE908E934C743C5ACDE66DCF92F3C25A70258E9255E9CCD311FD5BD3205`. The generated rollback rehearsal SHA-256 is `9EEAF6AE51A10AC1A02125B531251E9B09C81BE11EEEC2EA75B85678B065AD86`. The rehearsal includes the migration body with transaction wrappers replaced, claim-based fixture checks and a final ROLLBACK.

Faculty subject restrictions apply when membership has an assigned subject list. Course and batch assignments further restrict access. Academy teaching is excluded from individual classroom impact totals. Academy analytics report scoped teaching counts and subject/topic assessment aggregates.
