# CROW Development Status

**Current phase** — Phase 1B source changes prepared. Database execution and security acceptance outstanding.

**Last updated** — 2026-12-15

**Specification** — [V5.1](./PRODUCT_SPEC.md), based on revision `3d73e92`.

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

## 6. Approval checkpoint

Stop after Phase 1B. Phase 1C requires approval and an isolated test stack, configured Auth return URLs, verification and recovery email templates, public browser settings and a protected migration-owner connection. Review existing grants, memberships, legacy shared flags, verification decisions and recovery procedures before any rollout. Remote migration or deployment requires separate authorization.
