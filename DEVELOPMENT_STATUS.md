# CROW Development Status

## Public preview release

https://crowhub.pages.dev/ publishes a limited static discovery preview on Cloudflare Pages Free. Public signup and video uploads are disabled. Streaming and authenticated workspaces remain unavailable in this release. Production Edge Functions are deployed except payments. The 129/129 regression suite and production build passed. See [release handover](docs/FINAL_RELEASE_HANDOVER.md) for measured performance, remaining acceptance and February activation steps. Natural token refresh remains pending.

## Phase 9 — Free Early Access readiness

Home now routes completed students to discovery, with live landscape rooms first and portrait Daily Briefings. Empty states reflect the hosted development content. Signed-in desktop and a mobile-sized Home were inspected. Preparation remains separate.

The final local suite passed 129/129 across 19 files. The production build succeeded with remaining large PDF, LiveKit and main chunk warnings. The dependency audit reported zero vulnerabilities. Local static-shell load measurements do not establish hosted capacity.

Public launch remains **NO-GO**. Separate production infrastructure, SMTP, tested recovery, scoped staff provisioning, monitoring and outstanding independent/device acceptance remain required. Natural token refresh remains pending. No production deployment, hosted migration, record changes or payment activation occurred. See [Phase 9 readiness](docs/PHASE_9_READINESS.md) and [operations](docs/OPERATIONS.md).

**Phase 8 hosted acceptance — conditional.**
Implemented Public Interaction Box, Job and Recruitment Hub, unified search,
notification preferences and scoped moderation. See
[Phase 8 architecture](docs/PHASE_8_ARCHITECTURE.md).

- 124/124 application tests passed across 18 files on a serial rerun with a
  15-second timeout. The initial two-worker run timed out in one calendar test.
  Production build succeeded with Vite chunk-size warnings. Original logo blob
  unchanged.
- Hosted rollback-only Migration 014 rehearsal and SQL assertions passed
  after correcting SQL variable ambiguity. Migration SHA-256
  `6F9728D1354C0F58C3A4EDF63223E34370023606113248631EFB8B76279C3400`.
  Rehearsal SHA-256
  `AD1D183E9226EDD099B653BB88078CBD2BC182A89477D28BEE12AC59DDACA2D0`.
- Migration 014 was applied once and registered. History is 001–014. The
  updated academy-material function was deployed. No staff scopes were granted.
- Independent authenticated browser sessions verified discussions, anonymous
  presentation, voting, saving, reporting, search, unauthorized moderation and
  job verification denial, private PDF upload and signed access, unlinked PDF
  denial and notification isolation. Temporary fixtures were removed.
- Existing security fingerprints and all existing application table fingerprints
  except auth.users matched the baseline. Auth remains at three users, but its
  aggregate fingerprint changed during browser testing. The baseline cannot
  identify changed fields or establish the cause. The tests made no explicit
  Auth updates. Taxonomy remains 63 and the ledger has four rows. All 12 new
  private tables have RLS and the private bucket is empty.
- SQL assertions used transaction-local claims for ownership, anonymous
  presentation, votes, moderation, recruitment review, notification
  deduplication, private search and attachment checks. Positive staff review,
  moderation and verification workflows remain pending authorized scope
  provisioning. No administrator privileges were granted.
- Phase 7 genuine refunds, secure administrator provisioning, independent
  second-buyer HTTP checkout and financial isolation, concurrent authenticated
  checkout and exact webhook replay remain pending. Earlier media, classroom,
  faculty and automatic token-refresh checks remain open. Payments, withdrawals
  and settlements remain disabled.

**Phase 7 hosted checkpoint — conditional.** Migration 013 was applied once
and registered. History is 001–013. Both marketplace Edge Functions deployed.
All 19 marketplace tables have RLS, no direct client table grants, and
financial broker functions are denied to authenticated clients. Simulation
and gateway-test switches remain off; production payments and payouts are
unavailable.

Deployed rollback-only financial assertions passed, including refund
reconciliation, duplicate prevention and protected file authorization.
Additional rollback tests passed package consumption, restoration and
commission snapshots. Two independent PostgreSQL connections raced distinct
learners for one free seat and the second was rejected after overlap. A real
authenticated creator uploaded and read a signed private PDF. Temporary
files, listings and records were removed. Nine read-only authenticated HTTP
checks passed, and anonymous requests were rejected or the disabled broker
returned 503.

Existing application record fingerprints matched after migration fixture
cleanup. Auth still has three users; its aggregate fingerprint changed after
the user's sign-in, with the exact changed fields unverified. The three
intended authorization function replacements match Migration 013.

The owner configured Razorpay test credentials and webhooks. Authenticated
₹20 session and ₹10 PDF test checkouts succeeded. Razorpay-origin webhook
POSTs returned 200; each order has one captured attempt, one entitlement and
two ledger rows. The session split was ₹16 seller / ₹4 commission. The PDF
split was ₹8.50 / ₹1.50. A failed checkout was observed in the browser before
the successful PDF payment; a separate failed provider event was not verified.
Authenticated student HTTP checks passed for paid content, signed PDF reading
and denial of administrative, booking-management and private-ledger access.
Seller earnings and booking visibility passed with transaction-local SQL
claims. Two independent PostgreSQL connections verified overlapping paid-seat
reservation rejection; this was not concurrent HTTP checkout.

Genuine provider refunds remain blocked because no platform administrator
exists in the project. No roles were granted or security controls changed.
Independent second-buyer checkout and financial HTTP isolation, genuine
concurrent paid HTTP checkout, exact webhook replay and provider refund
confirmation remain pending. The labelled listings were archived, the test
session cancelled, the temporary PDF and its metadata removed, and the
test gateway switch returned to off. Paid orders and ledger rows are retained
as financial audit records. Independent checks found 63 taxonomy records,
three Auth users and no temporary PDF or race fixture. No real payment,
withdrawal or settlement was executed. Final regression passed 120/120 and
the production build succeeded with chunk-size warnings.

**Phase 7 source checkpoint — conditional.** Marketplace discovery, listing
management, checkout simulation, purchase access, booking management, earnings
and financial administration are implemented locally. Migration 013 passed a
hosted rollback-only rehearsal with transaction-local claims. Its rehearsal
SHA-256 is `4CCE4980117A1C465A0F529F00F333EB707B00DB67B48AD078CF2B398F9C69ED`.
An independent read-only query confirmed marketplace tables absent, three
Auth users, nine exams and migration history 001–012. Permanent migration
and Edge deployment await approval. No payment gateway was activated.

The application suite passed 120/120 tests and the production build passed
with chunk-size warnings. The original logo matches the Git blob. Hosted
authenticated checkout, true capacity races, gateway test payments, webhook
delivery and refund reconciliation remain pending. Real payments, withdrawals
and settlements remain disabled. See [Phase 7 architecture](docs/PHASE_7_ARCHITECTURE.md)
and [payment integration](docs/PAYMENT_INTEGRATION.md).

**Consolidated hosted acceptance — conditional.** The independent authenticated
HTTP checkpoint passed 26/26, and final regression passed 91/91 with a successful
production build. The scoped test content and Storage objects were removed,
creator privacy restored, and the labelled broadcast ended. All three existing
Auth accounts and 63 taxonomy records remain. Physical media, independent
faculty lifecycle and sufficient-identity capacity races, viewer-side sharing
revocation, and a directly observed automatic token refresh remain outstanding.
See [the consolidated acceptance checklist](docs/OUTSTANDING_ACCEPTANCE.md).

**Phase 6 — conditionally accepted for development.** Migration 012 was applied once and recorded; local and hosted history match 001–012. The academy-material function is deployed. All 20 academy tables have RLS and no direct client grants. The private PDF bucket remains private. Anonymous HTTP requests to the catalog, signing RPC and Edge Function returned 401. PostgreSQL claim-based authorization checks passed. Two independent database connections raced distinct eligible learners for one seat, producing one confirmation and one capacity rejection. The labelled fixtures were removed.

The final application regression passed 91/91 tests. The production build passed with chunk-size warnings. The CROW logo matches the original Git blob.

At the initial Phase 6 checkpoint independent authenticated HTTP and browser
acceptance was pending. The later consolidated run passed 26/26 independent
authenticated HTTP checks, with remaining limitations listed above. Existing
application record and policy fingerprints matched at the initial checkpoint.
The Auth fingerprint changed after the initial post-migration check, which
includes Auth's mutable updated timestamp. Both users at that checkpoint
remained confirmed and unbanned; no migration or fixture SQL writes Auth users.
The cause of the timestamp change was not independently established. See
[Phase 6 architecture](docs/PHASE_6_ARCHITECTURE.md) and
[outstanding acceptance](docs/OUTSTANDING_ACCEPTANCE.md).

**Phase 5 — conditionally accepted.** Migrations 010–011 passed rollback rehearsal and were applied to CROW Project. History matches 001–011. Classroom and live-room functions are deployed. Role-claim checks covered booking, annotation revocation, removal, answer protection and scoring. Two independent PostgreSQL connections raced a duplicate booking: one succeeded, one was rejected. The temporary fixture was removed. Independent authenticated HTTP classroom workflows, distinct-learner capacity races, physical media, screen sharing, moderation and automatic token refresh remain pending. 89/89 application tests passed and the production build passed with chunk warnings. See [Phase 5 architecture](docs/PHASE_5_ARCHITECTURE.md).

**Phase 4 — conditionally accepted for development.** Migration 009 passed a rollback-only PostgreSQL rehearsal after a name-ambiguity correction and was applied once. History matches 001–009. Existing record, policy and function fingerprints matched; all eight new tables have RLS and no direct client SELECT. The live-room function is deployed and the LiveKit webhook is configured. After replacing the LiveKit key pair, hosted room creation and deletion returned HTTP 200 and the labelled test room was verified ended. The webhook signing-key mismatch was corrected and real deliveries returned HTTP 200. Synthetic host/viewer video and audio transport passed in headless Chrome, including viewer publish denial. Physical media and independent CROW account checks remain pending. See [Phase 4 architecture](docs/PHASE_4_ARCHITECTURE.md).

Local regression passed 84/84 tests and the production build with large-chunk warnings. Desktop UI was checked at 1440 × 900 and 1366 × 768 using the labelled local simulation. The deployed endpoint returned 204 for preflight, 401 without authentication and 403 for unsigned webhooks. Synthetic hosted media passed. Physical device and screen sharing checks, cross-account HTTP checks and automatic Supabase token refresh remain pending.

**Worker security remediation** — Scoped worker and broker are deployed with Migration 007. Hosted processing and concurrent lease tests passed. Migration 008 closes the removed-content owner playback-ticket gap. Cross-account browser acceptance remains pending because the second account is unavailable. See [Phase 3 acceptance](docs/PHASE_3_ACCEPTANCE.md) and [worker security](docs/PHASE_3_WORKER_SECURITY.md).

**Prior checkpoint** — Phase 3 is conditionally accepted using private Supabase Storage. Phase 2A–2G and Phase 1C remain conditionally accepted. Three Phase 2 cross-account HTTP checks and automatic token refresh remain pending.

**Phase 3** — Daily Briefings discovery, playback, publishing, revision collections, creator impact and moderation are implemented using private Supabase Storage. Hosted scoped processing, concurrency and removed-content denial passed. Cross-account HTTP checks and automatic token refresh remain pending. See [acceptance](docs/PHASE_3_ACCEPTANCE.md).

**Last updated** — 2026-12-29

**Specification** — [V5.4](./PRODUCT_SPEC.md). See [Phase 2 architecture](./docs/PHASE_2_ARCHITECTURE.md).

**Phase 2A** — My Preparation and Creator Space link to the central Preparation Calendar. The calendar supports private dated tasks, recurring rules, historical moves and cancellations, topic and syllabus progress, targets and personal roadmaps. Existing records remain in place. No official syllabus content has been seeded.

The additive `003_preparation_foundation.sql` migration passed an authorized hosted rollback-only rehearsal with 32/32 PostgreSQL assertions and was subsequently applied once. Approved history repair registered 003 without replay; local and remote histories now match 001/002/003. See [database verification](docs/PHASE_2A_DATABASE_VERIFICATION.md).

**Phase 2B–2G** — Circular persistent timer, private daily diary and manual study, analytics and streaks, opt-in creator preparation explorer, and private PDF library and reader are implemented. The additive `004_study_workspace.sql` passed 18/18 PostgreSQL assertions in a rollback-only rehearsal and was applied once. History repair registered 004 without replay. Single-account HTTP testing passed the executed checks and marked fixtures were removed. Cross-account HTTP checks remain pending. The application suite passed 64/64. See [Phase 2 closure evidence](docs/PHASE_2_CLOSURE.md).

---

## 1. Foundation and approved Phase 1A checkpoint
- **Repository & Environment Setup:**
  - Inspected `https://github.com/Dhanunjayarao-dola/Crows` (`main` at `d055238`) and initialized local workspace without deleting or overwriting existing files.
  - Verified Node.js `v26.15.0`, npm `11.21.3`, and Git `2.56.1.windows.2`.
  - Preserved approved mascot untouched at `public/branding/logoCROW.jpeg` (normalized folder casing to lowercase `public/branding`).
- **Branding & Design System:**
  - Centralized branding config (`src/config/branding.js`) and `CrowLogo` component (`src/components/brand/CrowLogo.jsx`) with ~2s session-once entrance motion, gentle idle motion, and `prefers-reduced-motion` static fallback.
  - Dark theme (`#0D1018`, `#141824`, `#1B2030`, `#8B5CF6`, `#B8A5F5`, `#F1F2F6`, `#9DA5B5`, `#292E3D`, `#35B88A`, `#E5B45C`, `#E66B75`) and accessible Light theme, Inter & Manrope typography (`@fontsource/inter`, `@fontsource/manrope`), Lucide icons, and reusable UI primitives (`src/components/ui/Primitives.jsx`).
- **Database Schema, RLS & Seed Data:**
  - `supabase/migrations/001_phase1_foundation.sql` (roles, profiles, `user_roles`, `creator_profiles`, `institutes`, `institute_members`, `faculty_profiles`, `verification_requests`, extensible `exams`/`subjects`/`exam_subjects`/`languages`, `preparation_tasks`, `preparation_targets`, `notifications`, `audit_logs`, triggers, and Row Level Security policies).
  - `supabase/seed.sql` and `src/data/devSeeds.js` (clearly fictional development seeds only).
- **Authentication, Onboarding & RBAC:**
  - Email registration, verification flow, login, password reset, logout, session management, Student Onboarding, Profile editing, Account Settings, and Account Deletion workflow.
  - Same-account `student` -> `individual_creator` activation (`CreatorOnboardingPage`).
  - Institute onboarding (`AcademyOnboardingPage`) and least-privilege `AcademyDashboardPage` (`institute_admin` vs scoped `institute_faculty`).
- **Navigation, Student Home & Creator Space:**
  - Persistent collapsible desktop sidebar (`AppShell`) with all 12 destinations; Phase 2–5 modules are clearly labeled unavailable with honest `FuturePhasePage` previews.
  - Top bar with mascot, Phase 1 catalog search, Create menu, Notifications popover, Theme toggle, and Account menu.
  - Home opens on six fictional Daily Briefings with teaching diagrams, concept notes, creator links and exam, subject, topic and language filters. Playback, publishing and social actions remain unavailable until Phase 3.
  - My Preparation retains tasks, notes, manual duration, targets and All dates. Daily totals use Asia/Kolkata. Existing dates are preserved.
  - Creator Space leads with daily study and upcoming targets. Sharing, My Content and upcoming teaching have secondary phase previews. Analytics remain separate. Non-creators reach same-account activation.
  - Phase 1A temporarily paused live sharing. The Phase 1B client requires migration 002 for authenticated access.

## 2. Phase 1B implementation and limits

- Added transactional migration `002_phase1b_security.sql` after the original 001. It replaces the 25 foundation policies, restricts column privileges, adds active-account checks and scoped functions, and denies anonymous CROW data access. No remote migration was applied.
- Added atomic creator and academy operations, restricted task projections, membership-based dashboards and seven-day single-use invitations in Academies. Invitations require a verified email and are delivered in-app only.
- Centralized auth events, expiry checks, recovery and fail-closed configuration. Live deletion requests restrict access and retain records for review. No irreversible purge or retention timetable has been approved.
- Added normalized, checked database responses and client error states. No Phase 2 work, deployment, commit or push.
- Read [API and auth](docs/API_AND_AUTH.md) for authorization and retention responsibilities, [architecture](docs/ARCHITECTURE.md) for migration order and rollback, and [testing](docs/TESTING.md) for outstanding verification.

## 3. Remaining Phases (Scheduled After Phase 1 Approval)
- **Phase 2 — Preparation:** Full monthly/weekly/daily Preparation Calendar, Roadmaps & Timetables builder/independent copies, persistent timestamp-based Floating Study Timer, My Library, and PDF.js workspace with private annotations.
- **Phase 3 — Community:** Daily Briefings (~2m video upload/discovery), Creator follows/saves/reports, Public Interaction Box (Q&A), Resources Marketplace, Job Information Hub, and Global PostgreSQL FTS Search.
- **Phase 4 — Live:** Study Rooms (one-way broadcast) and Unified Live Classroom (LiveKit backend tokens, AV, screen sharing, synchronized whiteboard, PDF/PPTX presentation tools, polls/breakouts, attendance/recording).
- **Phase 5 — Teaching:** Hourly Learning scheduling & booking workflow, CROW Academies course/module/lesson builder, batches, enrolments, assessments, and Weekly Group Discussions.
- **Phase 6 — Monetization:** Razorpay test-mode orders, signature/webhook verification, idempotent ledger, refunds, and Razorpay Route provider onboarding/settlements.
- **Phase 7 — Production:** Platform Administration, moderation, audit trails, security hardening, performance/accessibility tuning, E2E suite, and Vercel/Supabase/Cloudflare/LiveKit deployment.

## 4. Dependencies, Credentials & Known Limitations
- **Supabase** — Only local development with both public settings absent permits sample accounts. Production builds require a valid HTTPS endpoint and browser publishable or legacy anonymous key. The unconfigured build shows a configuration error.
- **Google OAuth:** Disabled with clear UI status (`Google Sign-In (Unconfigured)`) until Supabase Google provider + `VITE_ENABLE_GOOGLE_AUTH=true` are configured.
- **Future Integrations:** LiveKit, Cloudflare R2, PDF.js, and Razorpay are not active in Phase 1.

## 5. Phase 1B verification

- `npm.cmd test` passed 41 of 41 tests across six files in 6.77 seconds. This includes all 21 original tests plus 20 new local and mocked cases.
- `npm.cmd run build` without credentials succeeded in 3.84 seconds. The error-state build included the expected configuration diagnostic and no checked development-account markers.
- A second build with synthetic public configuration succeeded in 4.73 seconds. The 679.66 kB JavaScript chunk (188.77 kB gzip) triggered Vite’s 500 kB warning. The checked build contained application RPCs and no tested seed identifiers or unrelated environment marker.
- The original JPEG matches `3d73e92`. Migration 001, dependencies and product specification V5.1 remain unchanged.
- `supabase/tests/phase1b.sql` was not executed. No suitable authorized local Supabase, PostgreSQL or container tooling was found. The SQL, effective privileges, live Auth, concurrency and PostgREST behavior remain unverified.

## 6. Historical Phase 1B approval checkpoint

Stop after Phase 1B. Phase 1C requires approval and an isolated test stack, configured Auth return URLs, verification and recovery email templates, public browser settings and a protected migration-owner connection. Review existing grants, memberships, legacy shared flags, verification decisions and recovery procedures before any rollout. Remote migration or deployment requires separate authorization.

## 7. Phase 1C closure

- Migrations 001 and 002 were applied manually to the hosted development project. The taxonomy seed was applied separately. Approved CLI history reconciliation subsequently registered 001 and 002 as applied without replaying SQL. See the evidence and limitations in [architecture](docs/ARCHITECTURE.md).
- The rollback-only PostgreSQL suite passed 54/54 and rollback was independently verified before registration. Real authenticated HTTP checks passed 23 assertions plus faculty revocation and expired invitation rejection (403). Browser workflows verified Creator Space and Academy Dashboard rendering.
- The closure read-only query returned 9 exams, 10 subjects, 7 languages and 37 exam-subject mappings, with all expected keys and mappings matching. RLS was enabled on the expected tables, 10 public policies were present, restricted RPC grants passed, and the checked anonymous, sensitive-table, private-invite and protected-column privileges were denied. This is a structural snapshot, not a repeat of the full security suite.
- Two confirmed Auth accounts and two profiles remain. The database contains three preparation tasks, one target, two test academies, one revoked test faculty membership and one expired test invitation. Preserve these records for development testing.
- Password recovery succeeded after an earlier one-time-token failure. Auth logs showed update 200, logout 204, new-password login 200 and old-password rejection 400. Session restoration was observed. **Automatic token refresh near expiration remains pending independent verification.**
- The final application suite passed 44/44 across six files. The production build succeeded with a Vite chunk-size warning. Isolated configured, unconfigured and privileged-key build checks confirmed fail-closed behavior and no checked sample-account or unrelated-secret markers.
- Desktop review at 1440 × 900 covered Home, preparation, creator activation and academy navigation. Hosted Home displays the Phase 3 briefing placeholder until live publishing exists. The original logo matches the committed blob.
- No migrations, seed operations, policy changes, commits, pushes or deployments were performed during closure. Phase 2 remains unauthorized.
