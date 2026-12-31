# Consolidated outstanding acceptance

## Phase 8

- Passed locally: 124/124 tests and production build, with chunk-size warnings.
- Passed on the designated development database in a rollback-only transaction:
  SQL permission, anonymity, ownership, voting, search, recruitment review,
  notification deduplication and attachment authorization checks.
- Migration 014 was applied once and registered; history matches 001–014.
  The updated academy-material function was deployed. Final counts are 63
  taxonomy records, three Auth users and four financial ledger rows.
- Two independent authenticated browser sessions passed discussion creation,
  anonymous projection, voting, saving, reporting, search, unauthorized staff
  actions, private PDF upload/read and cross-account unlinked PDF and notification
  denial. Temporary content and files were removed. SQL claim tests also covered
  recruitment review and notification deduplication.
- Existing security and application fingerprints matched except auth.users.
  The Auth count remained three; aggregate fingerprint evidence cannot identify
  changed fields or establish their cause. No explicit Auth updates were made.
- Positive staff moderation, recruitment verification and document review over
  authenticated HTTP remain pending. Staff provisioning requires separate owner
  approval. The broker's direct client execution is denied.
- Notification delivery occurs on app visits. Production scheduling and
  attachment malware scanning remain unverified operational work.
- Prior Phase 7 refund, administrator provisioning, second-buyer HTTP,
  concurrent authenticated checkout and exact webhook replay remain pending.
  Earlier media, faculty, classroom and natural token refresh checks remain open.
  Production payments, withdrawals and settlements remain disabled.

## Consolidated hosted acceptance checkpoint

The previous independent authenticated HTTP run passed 26/26 checks. It covered
identity validation, foreign preparation/task/topic/document and annotation
denial, private PDF signing denial, foreign task/progress mutation denial,
private draft denial, published video ticket/decoding/seeking, follow/save,
classroom booking and duplicate rejection, student presentation restrictions,
server-side assessment scoring and answer protection, foreign academy and
material denial, unverified enrolment denial, and an independent LiveKit
connection. These were real authenticated requests and browser media decoding.
They do not establish physical device capture or independent classroom media.

Final local regression passed 91/91 tests and the production build succeeded
with chunk-size warnings. Migration history remains 001–012. The final
read-only check returned 9 exams, 10 subjects, 7 languages and 37 mappings
(63 total), three Auth users, 20 academy tables with RLS and no direct client
table grants, and a private PDF bucket. The labelled acceptance content and
four associated Storage objects were removed. The creator returned to private
mode with sharing disabled and no selected tasks, topics or days. The labelled
room was ended and the local host client disconnected. Existing Auth accounts
were retained.

The earlier two-connection, distinct-learner PostgreSQL capacity race passed.
This does not replace concurrent authenticated HTTP capacity tests. Earlier
transaction-local privacy, recurrence and timer checks and synthetic LiveKit
transport also passed within their respective scopes.

### Still required

- Physical camera/microphone, screen capture and all four broadcast layouts.
  Independent classroom audio/video, publishing permission changes and
  whiteboard synchronization; real host/viewer chat mute and removal.
- Independent authenticated faculty invitation, assignment, revocation and
  post-revocation access checks. Existing HTTP denial checks do not establish
  the full faculty lifecycle. Verified academy eligibility may also be needed.
- Concurrent authenticated booking and enrolment capacity races with enough
  distinct eligible learners. Only two controlled working sessions were
  available; the inaccessible existing account was left untouched.
- Independent viewer observation of public preparation sharing and immediate
  revocation remains unconfirmed in this resumed run. The owner-side privacy
  restoration and earlier transaction-local checks passed.
- Natural automatic Supabase token refresh remains pending. Session validity
  after an earlier expiry was observed, but the refresh event itself was not
  captured. Do not force a refresh or change token expiry to pass the check.

Physical interaction was requested but no device or layout result was
received before cleanup. No new accounts, credential resets, payment
activation or Phase 7 work were performed. The historical Auth fingerprint
change remains unexplained. Database recovery remains unvalidated, with no
listed physical backups and PITR disabled.

## Remaining Phase 6 browser workflows

- Exercise faculty revocation, private course and verification PDF, assignment
  submission and assessment isolation over authenticated HTTP.
- Run concurrent enrolment requests against a limited-capacity batch. Verify
  one seat per learner and no overbooking.
- Verify academy classroom participation, whiteboard, attendance, live quizzes
  and calendar links with independent teacher and student sessions.
- Verify academy storefront, course progress, reviews, follow and scoped
  analytics in browser workflows. Validate linked media after removal and
  signed URL expiry.

## Earlier phases and launch

- Automatic Supabase token refresh remains pending. Selected cross-account preparation, Daily Briefings and private PDF HTTP checks passed in the 26-check checkpoint above.
- Verify physical camera, microphone, screen sharing and broadcast layouts, independent Live Study Room host/viewer moderation and classroom workflows, and distinct-learner booking capacity races.
- Arrange permanent trusted video-processing worker hosting. Validate production capacity, quotas, monitoring, security, retention and operational recovery.
- No physical database backups were previously listed, PITR was disabled, and the guarded recovery reference remains unvalidated. Establish and independently validate recovery before launch.
- Real payments and settlements remain disabled pending Phase 7.

See [production readiness](PRODUCTION_READINESS.md) and [Phase 6 architecture](PHASE_6_ARCHITECTURE.md).
## Phase 7 marketplace acceptance

- Passed locally: 120/120 automated tests and production build, with chunk-size
  warnings. Original logo Git blob unchanged.
- Passed in a hosted rollback-only transaction: Migration 013 and its
  transaction-local authorization and simulated financial assertions. The
  independent post-rollback query found no marketplace tables, history
  001–012, three Auth users and nine exams. Rehearsal checksum is recorded in
  DEVELOPMENT_STATUS.md.
- Migration 013 is applied and recorded, and both Edge Functions are deployed.
  All 19 tables have RLS and no direct client grants. Deployed rollback tests
  passed package consumption, restoration, commission snapshots and financial
  authorization. Two independent PostgreSQL connections verified overlapping
  distinct-learner free-seat contention. A creator's authenticated HTTP session
  verified private PDF upload, signed read and cleanup.
- Passed: authenticated Razorpay test checkout for a ₹20 session and ₹10 PDF;
  Razorpay-origin webhook POSTs returned 200. Both orders have one captured
  attempt, one entitlement and two ledger rows. The ₹20 split is ₹16/₹4.
  Student HTTP checks passed for purchased content and signed PDF access,
  and denied admin, booking-management and private-ledger access.
- Passed: seller visibility under transaction-local claims and overlapping
  paid-seat contention on independent PostgreSQL connections. These do not
  establish seller HTTP visibility or concurrent authenticated HTTP checkout.
- Pending: independent second-buyer checkout and financial HTTP isolation,
  concurrent authenticated paid checkout, exact webhook replay and genuine
  provider refund confirmation. No platform administrator exists to authorize
  a refund through the application. Do not grant privileges without approval.
- Sandbox listings archived, temporary PDF removed and test switch disabled.
  Paid test orders and ledger entries retained for audit. Verify provider
  minimums, fees, tax treatment, seller KYC and Route eligibility before launch.
- Real payments, withdrawals and settlements remain disabled. Review proposed
  cancellation and refund policies before activation. Scheduled notification
  delivery and production reconciliation operations require implementation
  and validation. Prior physical media, faculty lifecycle and natural token
  refresh limitations remain open.
