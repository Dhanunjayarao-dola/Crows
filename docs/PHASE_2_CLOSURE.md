# Phase 2 hosted acceptance evidence

Migration 004 was applied once to the designated CROW development project and its history reconciled. Local and hosted versions 001–004 match. The reviewed migration matched the rehearsal body. The 004 rollback rehearsal passed 18/18 PostgreSQL assertions. Post-migration checks found 8/8 matching function bodies, RLS on 11/11 relevant tables, no anonymous or authenticated direct write grants on the checked tables, five valid indexes, no unvalidated constraints and a private document bucket with restrictive policies. Existing records and all 63 taxonomy records were preserved.

## Hosted HTTP acceptance

The single-account browser harness reported 17 passed and 3 pending. It used real authenticated requests, including overlapping recurrence generation and revision requests and concurrent timer starts. Executed checks covered dated task history, roadmaps and targets, timer persistence and pause/resume, analytics metric availability, private PDF upload/download, reading state, bookmarks and annotations, and opt-in profile projection and revocation. The creator's sharing mode was restored to private. Its update timestamp changed as a consequence of the mode changes. Other baseline record fingerprints matched. Marked temporary fixtures were removed and independently checked.

Cross-account HTTP isolation for preparation, document access and public sharing remains pending because two usable authenticated sessions were unavailable. PostgreSQL role-based checks do not replace these HTTP tests. The single-account workspace check does not independently prove the Creator Space UI flow. Analytics checks did not establish exhaustive numerical correctness, and PDF rendering and highlights were not independently exercised end to end. Automatic token refresh remains pending.

## Regression and visual review

The application suite passed 64/64, the production build succeeded with a bundle-size warning, and both full and production-only npm audits reported zero vulnerabilities. The logo is unchanged. Desktop and mobile screenshots are in [screenshots](screenshots/phase2/) and use fictional local development data. They show Home, the preparation calendar, Creator Space, Study Workspace, the floating timer and the shared profile preview. Daily Briefings retain portrait previews and Live Study Rooms landscape previews. Their streaming infrastructure remains future work.

## Recovery and closure

Previously observed recovery limitations include no listed physical backups, disabled PITR and an unvalidated recovery reference. No destructive recovery was tested. No hosted records were reset or seeded during acceptance. Historical migration evidence limitations from earlier reconciliation remain documented in the database verification notes.

The product owner approved conditional Phase 2 closure with the three cross-account HTTP checks and automatic token refresh outstanding. No deployment or Phase 3 work is included.
