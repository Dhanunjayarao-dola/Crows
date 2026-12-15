# CROW Authentication, RBAC & Data API (Phase 1)

## Phase 1A verification boundary

The flows below describe intended behavior and local simulations. Live Supabase has not been validated. The interface pauses Supabase public preparation reads and disables new public sharing. Existing database access and previously shared records remain subject to the unchanged migration.

Phase 1B must address the following before backend acceptance.

- Decide anonymous profile visibility. Limit public profile and preparation responses to approved fields, excluding email, private notes and verification metadata. Restrict writes to account status, verification and review fields.
- Validate institute and member policies for cyclic reads and correct institute correlation. Create the institute and first administrator atomically, check write errors, reconcile roles, normalize dashboard records and implement invitations and verification document handling.
- Verify atomic creator activation, session synchronization and recovery callbacks. Confirm deletion identity and define retention, purge and suspension enforcement. The current live deletion branch only requests deletion and signs out.
- Prevent unintended production fallback to local simulation. Validate permissions using real database roles, including negative cases, and record sensitive operations.

## 1. Roles
Defined in `public.roles` and `public.user_roles`:
- `student` (default on signup)
- `individual_creator` (self-activated from same student account via Creator Onboarding)
- `coaching_institute` (institutional entity)
- `institute_admin` (least-privilege admin for a specific `institutes` row)
- `institute_faculty` (assigned subjects/batches within an institute)
- `platform_admin` (trust, verification, moderation — never self-assigned)

## 2. Authentication Workflows
Implemented in `src/lib/dataAdapter.js` and `src/context/AuthContext.jsx`:
- Email registration + verification flow (`register`, `verifyEmail`)
- Email + password login (`login`)
- Password reset request + completion (`requestPasswordReset`, `completePasswordReset`)
- Google OAuth (`signInWithGoogle` — active only when Supabase + `VITE_ENABLE_GOOGLE_AUTH=true` are configured; otherwise disabled with clear status message)
- Session management & logout (`getSession`, `logout`)
- Account profile editing & explicit account deletion confirmation (`updateProfile`, `deleteAccount`)

## 3. Database-Level Authorization (Supabase RLS)
See `supabase/migrations/001_phase1_foundation.sql`:
- `profiles`: self read/update; public read only when `privacy_level = 'public'`.
- `user_roles`: self-insertion restricted strictly to `student` and `individual_creator`.
- `preparation_tasks`: other users may read only tasks where `is_public = true` AND the owner's `creator_profiles.preparation_mode = 'public'`.
- `institutes` & `institute_members`: edits restricted to active `institute_admin` members of that institute or `platform_admin`.
- `audit_logs`: readable only by `platform_admin`.
