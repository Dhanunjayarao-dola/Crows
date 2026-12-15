# CROW Authentication, RBAC & Data API (Phase 1)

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
