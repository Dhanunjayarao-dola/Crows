# CROW Development Status

**Current Phase:** Phase 1 — Foundation (Implemented & Tested; Awaiting Visual Review & Approval)  
**Last Updated:** 2026-12-13  
**Specification Reference:** [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) (All 38 sections preserved intact)

---

## 1. Completed (Phase 1 — Foundation)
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
  - `StudentHomePage` (personalized by target exams/subjects/languages + cross-exam exploration toggle, Today's Preparation tasks, Upcoming Targets, seeded Creators & Academies).
  - `MyPreparationPage` (add/update tasks, manual duration logging, upcoming targets).
  - `CreatorSpacePage` (preparation-first layout, Public/Private mode toggle, separate `CreatorAnalyticsPage`) and `CreatorPublicProfilePage` (enforcing Private Mode data hiding).

## 2. In Progress / Awaiting Approval
- **Phase 1 Visual Inspection:** Local dev server launched for user review.
- **GitHub Push:** Held per instruction (`Do not proceed to Phase 2 or push changes to GitHub without my approval`).

## 3. Remaining Phases (Scheduled After Phase 1 Approval)
- **Phase 2 — Preparation:** Full monthly/weekly/daily Preparation Calendar, Roadmaps & Timetables builder/independent copies, persistent timestamp-based Floating Study Timer, My Library, and PDF.js workspace with private annotations.
- **Phase 3 — Community:** Daily Briefings (~2m video upload/discovery), Creator follows/saves/reports, Public Interaction Box (Q&A), Resources Marketplace, Job Information Hub, and Global PostgreSQL FTS Search.
- **Phase 4 — Live:** Study Rooms (one-way broadcast) and Unified Live Classroom (LiveKit backend tokens, AV, screen sharing, synchronized whiteboard, PDF/PPTX presentation tools, polls/breakouts, attendance/recording).
- **Phase 5 — Teaching:** Hourly Learning scheduling & booking workflow, CROW Academies course/module/lesson builder, batches, enrolments, assessments, and Weekly Group Discussions.
- **Phase 6 — Monetization:** Razorpay test-mode orders, signature/webhook verification, idempotent ledger, refunds, and Razorpay Route provider onboarding/settlements.
- **Phase 7 — Production:** Platform Administration, moderation, audit trails, security hardening, performance/accessibility tuning, E2E suite, and Vercel/Supabase/Cloudflare/LiveKit deployment.

## 4. Dependencies, Credentials & Known Limitations
- **Supabase:** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are currently blank in `.env.example`; the app runs in an explicitly labeled **Local Development Auth & Data Adapter** (`localStorage`) until live Supabase project credentials are supplied.
- **Google OAuth:** Disabled with clear UI status (`Google Sign-In (Unconfigured)`) until Supabase Google provider + `VITE_ENABLE_GOOGLE_AUTH=true` are configured.
- **Future Integrations:** LiveKit, Cloudflare R2, PDF.js, and Razorpay are not active in Phase 1.

## 5. Verification & Test Results
- `npm.cmd test` (`vitest run`): **4 test files passed, 12/12 tests passed** (`brandingAndTheme.test.jsx`, `authAndOnboarding.test.jsx`, `rbacAndPrivacy.test.jsx`, `navigationAndHome.test.jsx`).
- `npm.cmd run build` (`vite build`): **Succeeded** (`dist/` built in 8.75s, 0 errors).

## 6. Next Task
- Await user visual review of the running Phase 1 application and explicit approval to proceed to **Phase 2 (Preparation)**.
