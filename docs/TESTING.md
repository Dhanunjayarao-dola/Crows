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

Vitest uses the local adapter. Passing these tests does not verify PostgreSQL policies, live authentication, account deletion, delivery of invitations or secure production configuration.
