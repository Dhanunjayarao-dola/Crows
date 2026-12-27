# CROW Technical Architecture (Phase 1B)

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
    002_phase1b_security.sql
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
3. **Preparation privacy.** Owner tables and authenticated public projections are separate. See [API and auth](API_AND_AUTH.md).
4. **Runtime boundaries.** Only unconfigured local development uses fictional storage. Production requires explicit public Supabase configuration.

## Phase 1A data flow

Home calls `listBriefingPreviews()` for six fictional examples from `src/data/devBriefings.js` bound to sample creator handles. Supabase mode returns an empty collection. No personal preparation data enters the feed. The separate Phase 3 route remains unavailable.

My Preparation and Creator Space use `src/lib/studyDate.js` with Asia/Kolkata for date-only keys. Both derive daily summaries from matching records. All dates retains existing records without rewriting stored dates. The UI refreshes its study day on focus and every ten seconds.

The CreatorRoute guard directs non-creators to activation for both the workspace and analytics. This guard governs presentation only. Authorization lives in grants, policies and scoped functions.

## Phase 1B runtime

Vite loads and validates a narrow public configuration using `src/lib/runtimeConfig.js`. Automatic VITE variable exposure is disabled. A production build without valid configuration renders a configuration error. The development server accepts an HTTP URL only on loopback. Tests force fictional configuration. The adapter retains its existing public entry points, delegating checked requests, nested response normalization and authenticated public task projections to `src/lib/database.js`.

## Migration sequence and rollback

1. Use a disposable local Supabase stack containing Auth, the standard Supabase roles, auth.uid(), auth.users with confirmation, anonymous and ban fields, and a trusted migration owner with access to Auth and authority to bypass owner RLS. Do not expose crow_private through PostgREST. Keep the migration owner separate from browser roles.
2. For a new isolated database apply 001, then 002, then the existing taxonomy seed. For an existing 001 database inspect migration history and privileges, take a verified protected backup and apply only 002 after approval. Never replay 001 or reset an existing project. Review legacy records listed in [API and auth](API_AND_AUTH.md). Missing or unexpected policies abort the transaction. Check for custom inherited grants and older exposed views or functions separately.
3. Migration 002 replaces 001’s 25 policies, restricts grants, fixes function search paths, adds private invitation storage and uses security-definer functions with explicit caller checks. Membership decisions read base rows without mutually recursive policies. Application clients require the new functions before login. Coordinate the schema and client rollout, refresh the API schema cache and run the isolation tests before release.
4. An error before commit rolls back 002. After commit, isolate affected traffic and prefer a reviewed forward fix preserving all records and invitations. Do not restore 001’s permissive policies or drop the private schema. If recovery is required, rehearse recovery to a separate database from the verified backup, reconcile later writes and obtain approval before cutover. Never apply to a remote project without explicit permission.

## Phase 1C manual migration history reconciliation

The hosted development schema was applied manually. The read-only closure check initially found no `supabase_migrations.schema_migrations` relation. Structural equivalence was accepted by the project owner. The original permanent combined execution script was unavailable, so the exact executed text cannot be independently established. The taxonomy seed was executed separately and is not a migration history entry.

1. Verify the project identity and obtain a protected backup. Preserve the SQL Editor execution evidence and the exact executed scripts. Compare them with `001_phase1_foundation.sql` and `002_phase1b_security.sql`, including any transaction wrappers. Review schema, functions, grants, policies, triggers and seed separately against the committed definitions. Stop if provenance or equivalence cannot be established.
2. With separate approval for tracking changes, use an authorized Supabase CLI version and a separately prepared work directory linked to the verified development project. Confirm the CLI recognizes the existing `001` and `002` versions without renaming files. Inspect `supabase migration list` and the remote history. Do not run `db push`, reset or replay SQL.
3. Only if both exact versions are proven applied and no conflicting history exists, use the CLI's documented `migration repair` with `--status applied` for those verified versions. This writes history without executing the migrations. Review the CLI's target and confirmation carefully. Stop on any version mismatch or unexpected row. Never mark an unverified version applied or reverted.
4. Recheck the history and the read-only closure assertions. Record the actual execution time, operator, evidence and repair result. If evidence is incomplete, leave tracking absent and escalate for review.

### Reconciliation outcome

The authorized operator used the workspace-local Supabase CLI 3.8.0 against CROW Project (Ireland, project reference `afasykrqtgkhqofdmcpp`). The dashboard labels its branch production; the owner designated it as the hosted development environment. The CLI recognized the existing filenames without renaming and initially listed no remote versions. After read-only checks, `migration repair 001 002 --status applied` was run with the explicit project reference. The CLI reported both versions applied; a subsequent list showed 001/001 and 002/002 locally/remotely. No migration SQL or seed was replayed.

Read-only checks at the December 27, 2026 verification checkpoint found 63 taxonomy records with expected keys and mappings, 10 public policies, enabled RLS, restricted RPCs and no checked prohibited privileges. Aggregate fingerprints of application records and security definitions matched before and after repair. These checks do not establish the exact historical script text or replace the previously performed behavioral security tests.

See the [Supabase migration CLI reference](https://supabase.com/docs/reference/cli/supabase-migration-repair). Future history changes require separate approval.
