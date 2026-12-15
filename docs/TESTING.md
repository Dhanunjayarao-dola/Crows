# CROW Testing Strategy & Phase 1 Verification

## 1. Test Runner
- **Vitest** + **React Testing Library** (`@testing-library/react`, `@testing-library/user-event`, `jsdom`).
- Run with `npm test` (or `npm.cmd test` on Windows PowerShell when ExecutionPolicy restricts `.ps1`).

## 2. Phase 1 Test Coverage (`src/test/`)
1. **Design System & Branding (`brandingAndTheme.test.jsx`)**:
   - Approved mascot path `public/branding/logoCROW.jpeg` renders via centralized config without redesign.
   - Entrance animation plays once per session and respects `prefers-reduced-motion`.
   - Dark (`#0D1018`) and accessible Light theme toggle persists properly.
2. **Authentication, Onboarding & Deletion (`authAndOnboarding.test.jsx`)**:
   - Registration, email verification, login, password reset, logout, and account deletion workflow.
   - Student onboarding persists target exams, subjects, languages, preparation stage, and privacy.
3. **RBAC, Same-Account Creator Activation & Privacy (`rbacAndPrivacy.test.jsx`)**:
   - Student activates `individual_creator` within the same account without losing student data.
   - Creator `private` preparation mode blocks private preparation tasks from public profile views, while `public` mode exposes only explicitly public preparation items.
   - Institute onboarding creates `coaching_institute` + `institute_admin` membership, supports inviting `institute_faculty`, and enforces least-privilege faculty scoping.
4. **Navigation, Student Home & Academy Foundation (`navigationAndHome.test.jsx`)**:
   - Collapsible sidebar renders all 12 destinations; future phases (Phase 2–6) are clearly labeled unavailable rather than falsely functional.
   - Home opens on fictional Daily Briefings, supports cross-exam discovery, filters by exam, subject, language and topic, and excludes personal preparation.
   - Catalog search assertions cover subjects and creators. Academy discovery navigation is checked separately.
   - Verify Indian midnight rollover, prior records, manual logging, creator study totals, activation redirects, private profile display and the approved JPEG SHA-256.

## Phase 1A visual review

Run `npm.cmd run dev`. Open the printed local address in development mode. Select Meera Nair, inspect Home, My Preparation and Creator Space at 1440 × 900 and 390 × 844. Toggle themes, expand a topic and check All dates. Sign out, choose Aarav Kulkarni and open /creator and /creator/analytics to verify activation. Use Rohan Deshmukh for private mode.

## Phase 1B verification

Run `npm.cmd test` for the original 21 regressions plus 20 Phase 1B cases. Vitest deliberately ignores backend settings. The new `phase1b.test.js` checks environment validation, key rejection, adapter normalization, failure handling, creator privacy, role boundaries, invitations, account status and scope. `sessionSync.test.jsx` uses a mocked Supabase SDK for event ordering, recovery, expired sessions, access failures, public RPC selection, academy failures and pending deletion. No test in this command contacts a live backend.

Build with `npm.cmd run build`. With no backend values, verify the configuration error instead of a sample login. Separately build with a synthetic HTTPS origin and a synthetic publishable key, and a noncredential marker in an unrelated environment variable. Verify the resulting JS includes the application RPCs and excludes the marker and sample accounts. This is a bundle check only.

### Local database integration suite — prepared, unexecuted

Use a disposable local Supabase database with standard `auth` and API roles. Follow [migration order](ARCHITECTURE.md) and verify that the connection is local. Use a migration-owner session able to set local roles. For example, with an existing authorized local Postgres service alias and local authentication configured:

```powershell
psql -X -v ON_ERROR_STOP=1 -d "service=crow_local" -f supabase/tests/phase1b.sql
```

Never point this fixture suite at a remote project. The script inserts four fictional Auth fixtures in a transaction, switches between anonymous and authenticated roles and sets transaction-local identity claims. It checks denied reads and writes, role and verification protections, isolated public fields, future and private records, creator mode changes, transactional bootstrap and rollback, unrelated administrators, recipient binding, expiry, reuse, faculty assignments, revocation, suspension and pending deletion. Success requires exit code zero and final ROLLBACK. On failure terminate the isolated session to abort the transaction. Do not reset existing databases.

### Phase 1C acceptance still needed

- Execute the SQL suite. Inspect effective ACLs for inherited grants and check PostgREST and any enabled GraphQL routes with separate real sessions. Compare the exact returned field lists.
- Exercise simultaneous invitation acceptance in independent sessions. Verify one membership, one audit event, one failure and no remaining invitation. Check expiry, reissue, membership revocation and switching institutes.
- Test confirmed signup, OAuth if enabled, recovery links including expired links, cross-tab sign-out, suspended sessions and pending deletion against a configured test project. Confirm no unintended purge and no notes or hidden records in public responses.
- Validate migration recovery on a disposable copy and check authenticated role switching and historical preparation data before release.
