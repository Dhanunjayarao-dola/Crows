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

### Database integration suite

Use a disposable local Supabase database with standard `auth` and API roles. Follow [migration order](ARCHITECTURE.md) and verify that the connection is local. Use a migration-owner session able to set local roles. For example, with an existing authorized local Postgres service alias and local authentication configured:

```powershell
psql -X -v ON_ERROR_STOP=1 -d "service=crow_local" -f supabase/tests/phase1b.sql
```

### Isolated hosted development alternative

1. Match the dashboard organization, project name, region and reference against the approved development target and local URL. Never use production or a shared database. Run only `supabase/tests/phase1c_preflight.sql` before migrations. Review any false or null flag, enabled event triggers (including automatic RLS), Auth hooks and external webhooks. Stop on conflicts. Do not clear existing data.
2. Obtain explicit migration approval. Apply 001 then 002 as one transaction on a fresh target, using a single outer BEGIN and the final COMMIT of 002. Review effective grants before testing. Keep crow_private outside exposed API schemas. Seed reference data separately with approval.
3. With separate fixture approval, before registrations, use a fresh postgres SQL Editor session with no other writers or external side effects. Run all of `supabase/tests/phase1b.sql` as one batch, never a selection. Guards check for existing users, institutes and unexpected triggers. Rollback cannot undo external calls. Never remove guards to force a pass.
4. Four fictional Auth rows exercise transaction-local claims under anon and authenticated roles, including privacy, escalation, onboarding, invitations and account restrictions. Require no errors, ROLLBACK and fixtures_absent=true. On error roll back or close the session and run only the final read-only postcondition in a fresh session. Investigate any residue without deleting records. These checks cannot establish HTTP token behavior or concurrent acceptance.

### Phase 1C closure results

- The approved empty-database PostgreSQL suite passed 54/54 with rollback verified. It is intentionally guarded against occupied databases. Do not rerun it on the current hosted project.
- Two real authenticated sessions passed 23 HTTP assertions covering student isolation, creator activation and privacy, scoped academy access, invitation recipient restrictions and concurrent redemption. Separate scoped test fixtures confirmed revocation and expired invitation denial with HTTP 403. These HTTP checks supplemented the PostgreSQL role tests.
- The read-only `supabase/tests/phase1c_closure_readonly.sql` checks structural privileges, RLS, RPC restrictions and the 63 taxonomy records. It also returns aggregate counts and migration-history presence. It does not compare full policy expressions or prove all application behavior.
- The final `npm.cmd test` passed 44 tests across six files. `npm.cmd run build` succeeded with a 680.39 kB JavaScript chunk warning. In-memory production builds with synthetic configured, missing and privileged-key inputs confirmed the expected modes, configuration error, and absence of the checked sample and unrelated-secret markers.
- Signup, login, logout, restoration and password recovery were observed in the hosted development environment. The first recovery link failed with HTTP 403; a fresh link succeeded. Automatic token refresh near expiration remains pending independent verification. No forced refresh was used. OAuth remains unverified when unconfigured.
- The built-in email provider is restricted to organization members and two emails per hour per project by default. Allow the shared quota to clear and use the newest link once. Do not disable confirmation or add accounts to bypass limits.
- Desktop Home, preparation, creator and academy navigation were reviewed. Live Home has a Phase 3 placeholder until publishing is implemented. Test records are preserved as documented in [development status](../DEVELOPMENT_STATUS.md).
# Phase 3 worker and media acceptance


See [Phase 3 acceptance](PHASE_3_ACCEPTANCE.md) for actual hosted results and pending cross-account checks. The proposed `supabase/tests/phase3_removed_media_checks.sql` runs in a transaction and rolls back its temporary briefing rows. Run it only after Migration 008 has been applied, or combine its body with the migration body in a rollback-only rehearsal. It requires an active creator and a second active confirmed user. It never creates Auth users.

## Phase 4 Live Study Rooms

The local suite covers room grants, input validation, simulated lifecycle, moderation, follow isolation and screen layout geometry. Local simulation does not establish WebRTC transport or database security. The 84-test suite and production build passed. Migration 009 passed the hosted rollback rehearsal and was applied; the claim-based SQL checks passed in the rehearsal.

The hosted rollback rehearsal passed after a SQL name-ambiguity fix. Independent fingerprints matched after rollback and after application; migration history matches 001–009. Real broadcast was attempted with the existing creator account and failed. LiveKit room management returned HTTP 401. Verify the server-side LiveKit URL and matching key/secret, then end the labelled verification room. Use independent authenticated browser contexts for media, viewer publishing denial, chat, removal, reconnect and timer checks. No new accounts were created. Automatic token refresh remains pending.
