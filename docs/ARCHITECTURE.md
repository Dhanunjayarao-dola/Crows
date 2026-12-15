# CROW Technical Architecture (Phase 1: Foundation)

**Tagline:** Learn. Teach. Discuss. Grow.

## 1. Stack Alignment
- **Frontend:** React 19 + Vite (JavaScript), Tailwind CSS v4, React Router, TanStack Query, Lucide React, `@fontsource/inter`, `@fontsource/manrope`.
- **Backend / Database:** Supabase PostgreSQL, Supabase Auth, Row Level Security (RLS), Supabase Realtime (Phase 2+ live sync).
- **Future Phases (2–7):** PDF.js (Phase 2), Cloudflare R2 + CDN (Phase 3+), LiveKit Cloud WebRTC/HLS (Phase 4), Razorpay test & Route settlement adapters (Phase 6), Vercel deployment.

## 2. Modular Directory Structure
```text
public/
  branding/
    logoCROW.jpeg         # Approved standalone CROW mascot (preserved unmodified)
supabase/
  migrations/
    001_phase1_foundation.sql
  seed.sql
src/
  config/
    branding.js           # Centralized mascot path & motion settings
    navigation.js         # Persistent sidebar destinations & phase availability flags
    taxonomy.js           # Extensible exam, subject, language defaults (mirrored in DB)
  components/
    brand/                # CrowLogo (entrance + floating motion + reduced-motion fallback)
    layout/               # AppShell, Sidebar, TopBar, NotificationsMenu, CreateMenu
    ui/                   # Reusable Button, Input, Card, Badge, Modal, Alert, States
  context/
    ThemeContext.jsx      # Dark (#0D1018/#8B5CF6) & accessible Light theme + reduced-motion
    AuthContext.jsx       # Supabase Auth + clearly labeled Local Development Auth Adapter
  data/
    devSeeds.js           # Clearly fictional development creators, academies & prep samples
  lib/
    supabase.js           # Safe Supabase client initialization (env-guarded)
    dataAdapter.js        # Unified Phase 1 data/auth/RBAC service (Supabase or Dev Adapter)
  pages/
    auth/                 # Login, Register, VerifyEmail, ResetPassword, Onboarding
    home/                 # Daily Briefings preview, teaching diagrams and discovery filters
    preparation/          # MyPreparation (today's tasks, targets, notes)
    creator/              # CreatorSpace, CreatorOnboarding, CreatorAnalytics (separate)
    academies/            # AcademiesDiscovery, AcademyPublicProfile, AcademyOnboarding, AcademyDashboard
    account/              # AccountSettings (profile, roles, sessions, account deletion)
    common/               # FuturePhasePreview (honest Phase 2-6 previews), NotFound
```

## 3. Core Architectural Rules
1. **Extensible Taxonomy:** Exams, subjects, and languages are stored as normalized records (`exams`, `subjects`, `exam_subjects`, `languages`) rather than hardcoded conditionals in components.
2. **Same-Account Role Evolution:** A `student` activates `individual_creator` on the same `profiles` record via `user_roles` and `creator_profiles`, never a separate account.
3. **Preparation privacy.** The development adapter filters sample tasks and omits private notes from external previews. Supabase public task reads are paused in the UI pending Phase 1B. The current row policy does not isolate private columns.
4. **Honest Adapter Boundaries:** When `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are absent, the app runs explicitly in **Local Development Mode** (persisted in `localStorage`) with clear status indicators and never claims live remote persistence, OAuth, or payments.

## Phase 1A data flow

Home calls `listBriefingPreviews()` for six fictional examples from `src/data/devBriefings.js` bound to sample creator handles. Supabase mode returns an empty collection. No personal preparation data enters the feed. The separate Phase 3 route remains unavailable.

My Preparation and Creator Space use `src/lib/studyDate.js` with Asia/Kolkata for date-only keys. Both derive daily summaries from matching records. All dates retains existing records without rewriting stored dates. The UI refreshes its study day on focus and every ten seconds.

The CreatorRoute guard directs non-creators to activation for both the workspace and analytics. This guard governs presentation only. See API_AND_AUTH.md for outstanding database work.
