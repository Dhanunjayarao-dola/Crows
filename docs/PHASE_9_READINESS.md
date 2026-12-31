# Phase 9 — Free Early Access readiness

Target 1 January 2027. **NO-GO for public launch** until the gates below are closed. No production deployment was authorized or performed. The current hosted Supabase project is a development project with test identities and records. Do not point a public deployment at it.

## Product correction

Successful onboarding returns to `/`, which renders discovery. Completed users visiting `/onboarding` are redirected to Home. Home leads with live landscape rooms, followed by portrait Daily Briefings, hourly learning, academies, resources, assessments, roadmaps, community and recruitment. Discovery uses exam, subject and language preferences. Preparation, calendar, timer and syllabus remain in their own workspace. Briefings use the existing dedicated player and mobile vertical navigation; live rooms use the landscape player. Hosted read-only checks found no published briefings or active/scheduled rooms at inspection time. Empty states are expected. The standalone development briefing preview remains explicitly labelled fictional.

Signed-in desktop and mobile Home were inspected in Chrome. The mobile view was approximately 400 × 642, not the full requested viewport matrix. Full journeys at 360 × 800, 390 × 844, 412 × 915, 768 × 1024, 1366 × 768 and 1440 × 900, including keyboards, orientation, touch and low bandwidth, remain a launch gate. Physical camera, microphone, screen sharing and independent media interaction require real devices and sessions.

## Performance and capacity

Routes for preparation, PDF, classroom, creator, assessment and other workspaces load on demand. Discovery caches requests, initially displays 12 briefings and reveals more on demand. Thumbnails load lazily. The backend currently returns a bounded discovery result, so this is display pagination rather than cursor-based server pagination. A larger catalogue needs a server cursor and stable ordering.

The main JS chunk fell from 863.16 kB (241.46 kB gzip) to 784.53 kB (222.44 kB gzip). PDF and LiveKit remain separate large chunks. Vite still warns about chunks above 500 kB. Measure real device load time and network use before setting capacity.

`node scripts/benchmark-static.mjs` uses a local static HTML shell with at most 128 sockets. Results from one run:

| Simulated requests | p95 ms | Requests/s | Errors | CPU ms | RSS MiB |
|---:|---:|---:|---:|---:|---:|
| 50 | 33 | 1262 | 0 | 63 | 66 |
| 100 | 37 | 2398 | 0 | 47 | 68 |
| 500 | 72 | 5648 | 0 | 125 | 75 |
| 1000 | 79 | 10822 | 0 | 110 | 86 |

This measures local static requests, not simultaneous authenticated users, database capacity or streaming. Registered accounts, monthly active users, concurrent browsers, database connections, Realtime connections, LiveKit participants and bandwidth are separate limits. No safe public concurrency number is established. Start with a small invite cohort only after the launch gates pass and measure real usage.

## Hosting and infrastructure

The [Supabase pricing page](https://supabase.com/pricing) lists Free allowances of 50,000 MAU, 500 MB database, 1 GB storage and 5 GB each of standard and cached egress. These are plan allowances, not concurrency guarantees. [Free file limits](https://supabase.com/docs/guides/storage/uploads/file-limits) cap a file at 50 MB. The inspected development database used approximately 4.1% of the database allowance, storage rounded to 0.0%, 10 connections including platform connections and zero processing jobs. Usage can change. Free projects can pause after inactivity and lack automatic backups/PITR. Check actual dashboard limits before launch.

LiveKit is metered separately by participant minutes and data transfer. Check the workspace plan and [LiveKit pricing](https://livekit.io/pricing) and [quotas](https://docs.livekit.io/deploy/admin/quotas-and-limits/) before setting room admission. No plan change or billing activation was made.

Cloudflare Pages is a candidate for static commercial hosting. [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) list 500 free builds per month, 20,000 files and one concurrent build. [SPA routing](https://developers.cloudflare.com/pages/configuration/serving-pages/) falls back to the root when no top-level 404 exists. Review the provider's [terms](https://www.cloudflare.com/terms/) and [current pricing](https://www.cloudflare.com/plans/developer-platform-pricing/) with the owner before provisioning. Free hosting has limits and no guaranteed capacity. Paid options require separate approval.

Use `npm ci`, `npm run build`, output `dist`. Set only the public Supabase URL and publishable key in the frontend build. Keep service-role, LiveKit and other privileged values in backend secrets. Configure the exact HTTPS application origin, Supabase site URL and redirect allowlist, function CORS and webhook endpoints. Provision a separate clean production project, apply reviewed migrations and taxonomy only with approval, and verify security before traffic. Do not copy development Auth users or financial fixtures. No domain, hosting account, production project or public deployment was created.

## Authentication and administration

Supabase's [built-in email service](https://supabase.com/docs/guides/auth/auth-smtp) restricts recipients to project team members and has a [low rate limit](https://supabase.com/docs/guides/auth/rate-limits). It is unsuitable for open registration. Evaluate [Resend](https://resend.com/pricing?product=transactional) (free 3,000/month, 100/day) or [Brevo](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) (free 300/day). Both require sender verification and provider approval; confirm current quotas and deliverability before adoption. Configure custom SMTP only with owner approval and a verified sender domain. Disable link tracking for Auth messages and keep confirmation enabled. Test signup, confirmation, recovery, logout, expired sessions and natural token refresh against production before launch. Natural refresh remains pending.

Existing staff scopes cover community operations. Financial administration and platform administration must remain separate. Dedicated support-case handling and narrowly scoped creator/academy verification provisioning need further review. No privileges were granted. See [operations](OPERATIONS.md) for the approval procedure.

## Media and financial restrictions

Recording remains off by default for live rooms, mentorship and classrooms. Only explicit reusable content is stored. Existing database admission uses serialized reservations, per-creator/global budgets and rate limits. The media function now defaults to 50 MiB declared upload admission and accepts `CROW_BRIEFING_MAX_UPLOAD_BYTES` up to the existing 100 MiB bucket limit. The existing bucket is 100 MiB and signed upload URLs do not bind the declared size; reservations conservatively account for the bucket maximum. In a new production project set the actual bucket hard limit to the approved plan and verify enforcement. Other upload buckets need their own reviewed budgets. No hosted settings were changed.

Run the existing trusted worker on an always-available controlled host with FFmpeg/ffprobe, scoped job capabilities, restricted storage access, timeouts and cleanup. A borrowed laptop is not production infrastructure. Disable new publishing until the worker, quota alarms and safe orphan cleanup are operational. Never generically delete purchased or active resources. Storage and egress can exhaust long before the MAU allowance. Evaluate dedicated media storage only with owner approval.

Production frontend payment controls are disabled. The local payment broker now also requires explicit development deployment and test-only credentials. This correction has not been deployed. Keep database simulation and gateway switches off in production, and verify direct RPCs reject paid orders before launch. Rotate previously exposed Razorpay test credentials securely before any future sandbox use. Real payments, withdrawals and settlements remain disabled. Refund, independent buyer, replay, concurrency, seller verification, merchant approval, settlement eligibility and tax/consumer review remain outstanding.

## Monitoring and security

Use `ops/usage-readonly.sql` with an authorized read-only database connection and pipe aggregate CLI JSON to `node scripts/assess-usage.mjs`. Thresholds 70/85/95% and plan quotas live in `ops/monitoring.json`. This is an operator tool, not an installed alert service. Configure provider alerts for egress, Auth failures, API/Edge errors and latency, LiveKit usage and worker queue depth. Monitor application errors with redaction. At 85% restrict new media admission; at 95% pause affected features while leaving preparation available. Do not assume a frontend switch enforces backend restrictions.

Existing RLS and restricted RPCs remain in place. No hosted policies, users or records were modified. The historical Auth fingerprint change lacks field-level before/after evidence, so its cause remains unknown. Signed media URLs remain usable until expiry. Review production function deployment, key isolation, scoped access, rate limits, sanitization and logs independently before launch. No new migrations were applied.

## Acceptance gates

The existing 26/26 authenticated checks and previous phase evidence are retained without repetition. Phase 9 adds Home and upload admission tests. Physical media, independent host/viewer and classroom workflows, faculty invitation/revocation, distinct-learner capacity races and natural token refresh remain pending where not independently observed. Test the full [consolidated checklist](OUTSTANDING_ACCEPTANCE.md) against a clean production-like environment. Do not treat local tests or SQL claims as authenticated HTTP or physical media evidence.

Legal/support pages are labelled drafts. Confirm actual operator contact, retention, copyright process and legal review before publication. Recovery is unvalidated; GitHub is a source backup only. See [operations](OPERATIONS.md) for the recovery and launch procedure.
