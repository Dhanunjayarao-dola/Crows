# Production activation

## Public preview status

The limited public preview is live at https://crowhub.pages.dev/. Production initialization was completed separately. Signup and video upload admission remain disabled, and payments are not deployed. The full authenticated application is not publicly released. See [final handover](FINAL_RELEASE_HANDOVER.md) for outstanding gates and hosting details. The historical runbook below describes broader launch requirements.

## Initialization completed — 31 December 2026

The authorized production-only initialization completed. The full rollback
rehearsal passed and independent preflight confirmed the original empty state.
Rehearsal SHA-256: `17B106B8F1E908B9C4FC370A78C84BEF037731FC3BE7879C126C53BF8FF0DC39`.
All 15 manifest entries matched. The Data API was temporarily disabled and
restored. Migration history contains 001–014 exactly once. Reference data
contains 7 languages, 9 exams, 10 subjects and 37 mappings. Auth users, market
orders, ledger rows and briefings remain zero. No development records were
copied. Payment simulation and gateway switches remain off.

Postflight verified RLS on all application tables and private buckets. The
authenticated role cannot update account status, insert roles or read the
private ledger directly. Anonymous profile access and worker/gateway function
execution were denied. After API restoration, anonymous HTTP requests for
profiles, exams and roles returned 401. No Edge Functions or frontend were
deployed, no paid services activated and no accounts created. Authenticated
production journeys remain untested.

## Remaining launch checklist

- [ ] Select existing controlled domain and DNS access; authorize Cloudflare
  Pages hosting and production deployment separately.
- [ ] Configure Cloudflare Pages build, HTTPS and SPA fallback. Verify custom
  domain DNS and certificate, redirect canonical host and enforce exact CORS
  and Auth site/redirect URLs.
- [ ] Configure verified transactional sender and SMTP securely. Test
  registration, confirmation, recovery, session restoration and natural refresh.
- [ ] Deploy authorized production Edge Functions with scoped secrets and
  LiveKit configuration. Keep payments and sandbox checkout disabled.
- [ ] Provision approved scoped administrators and verify revocation.
- [ ] Establish encrypted database and separate Storage object backups;
  validate restoration in an isolated environment. Configure quota and error
  alerts, worker health and upload admission controls.
- [ ] Prepare a public sitemap containing only canonical, published,
  indexable pages. Add `robots.txt` and page titles/descriptions and canonical
  URLs. Exclude private account, preparation and authenticated routes from
  indexing. Robots rules do not provide access control. Confirm rendered
  public pages and status codes before submitting the sitemap.
- [ ] Verify domain ownership in Google Search Console using approved DNS
  records; submit the sitemap and inspect representative public URLs.
- [ ] Run PageSpeed Insights and Lighthouse on mobile and desktop against the
  actual HTTPS site. Record performance, accessibility, SEO and Core Web
  Vitals, including lab versus field-data limitations.
- [ ] Measure production response latency and errors with a bounded authorized
  load test. Run authenticated tests only with approved test identities and
  quotas. Monitor database, Realtime and LiveKit separately; stop on errors or
  quota pressure.
- [ ] Complete independent account, physical media and mobile acceptance.
  Validate trusted video processing before enabling uploads.
- [ ] Review privacy, legal and operational handover before public launch.

Public launch remains **NO-GO** until these gates pass.

## Production database preparation checkpoint

The authenticated CLI (3.8.0) identified **CROW Production** in CROW Org as
`ngfkncxzpedwlwioyscr` in `eu-central-1` (Frankfurt), healthy. The development
project is `afasykrqtgkhqofdmcpp` in `eu-west-1`. The refs differ. The CLI
does not expose the subscription plan in project or organization metadata;
confirm Free in the dashboard before authorizing. No project was relinked.

Read-only production SQL returned zero Auth users, zero public relations,
no `crow_private` schema, no migration history, zero Storage buckets and
seven enabled event triggers. `ensure_rls` is enabled and its function
contains the RLS-enabling operation. This does not replace explicit RLS and
grant verification after installation. The public-key Data API returned a
PostgREST missing-table response, establishing that the API is reachable.
Auth settings responded successfully with email enabled and signup allowed.
Email confirmation is enabled, OTP length is eight, the site URL is localhost,
and no extra redirects are configured. Production HTTPS redirects and SMTP
remain to be configured after hosting and sender selection.

All 14 migration files and the reference seed are checksummed in
[the manifest](production-initialization.sha256). Fourteen isolated copies
match the originals byte for byte. The seed contains 7 languages, 9 exams,
10 subjects and 37 mappings. It contains no Auth users, content or ledger
transactions. Migration 013 creates default pricing/rate configuration and
disabled payment switches, not sandbox transactions. Static review found
no concurrent index build or external HTTP/cron execution in the migration
files. Existing development rehearsals are supporting evidence, not a
fresh-install production test.

### Authorized execution procedure — do not run before approval

The isolated CLI workspace is `.local-tools/production-init`, with copied
migrations, seed disabled and a transaction-wrapped reference seed. It has
no linked project or credentials. All remote commands must use the explicit
production ref. Recheck the manifest and empty database immediately before
execution. Stop on any mismatch, unexpected object or plan change.

First obtain authorization to temporarily disable the production Data API
during initialization in the Supabase dashboard, so intermediate grants
cannot be exposed. Record the original setting and restore it only after
security verification. Do not change the development project. Then preview
the migration list and SQL application plan.

```powershell
npx.cmd supabase db query --remote=ngfkncxzpedwlwioyscr --read-only --file ops/production-preflight.sql
npx.cmd supabase migration list --workdir .local-tools/production-init --remote=ngfkncxzpedwlwioyscr
npx.cmd supabase db push --workdir .local-tools/production-init --remote=ngfkncxzpedwlwioyscr --dry-run
```

The preview must list exactly 001–014 in order. After approval, execute the
same push without `--dry-run`, with no seed or `--include-all`. Stop on
failure and inspect history and schema before any retry. Never reset. Run
the separately reviewed `taxonomy-transaction.sql` only after the migrations
and their security checks pass.

```powershell
# Authorized writes only
npx.cmd supabase db push --workdir .local-tools/production-init --remote=ngfkncxzpedwlwioyscr
npx.cmd supabase db query --remote=ngfkncxzpedwlwioyscr --file .local-tools/production-init/taxonomy-transaction.sql
npx.cmd supabase migration list --workdir .local-tools/production-init --remote=ngfkncxzpedwlwioyscr
npx.cmd supabase db query --remote=ngfkncxzpedwlwioyscr --read-only --file ops/production-postflight.sql
```

Verify all RLS policies, grants, functions, private buckets and empty Auth,
financial transaction and content tables. Verify 63 reference rows and
disabled `simulation_enabled` and `gateway_test_enabled`. Restore the
Data API to its original setting after verification. Probe anonymous and
authenticated access using controlled accounts only after separately
authorized account creation.

The migrations create private buckets including `crow-study-pdfs`,
`crow-briefings` and `crow-community-pdfs`; inspect all bucket policies and
limits after applying. Prepare `academy-material`, `briefing-media`,
`briefing-worker`, `live-room`, `classroom` and `market-file` Edge Functions.
Do not deploy `market-payments` for free early access. The worker requires
gateway JWT verification off because it validates scoped opaque capabilities;
live-room requires it off for signed LiveKit webhooks and independently
validates user JWTs on user routes. Other functions retain gateway verification
where supported. Use `functions deploy <name> --remote=<ref> --use-api` and
add `--no-verify-jwt` only for the two documented exceptions. Deploy only
after authorization, set exact production origin and backend secrets, and
verify signed and unauthenticated rejection paths. Disable upload admission
until a trusted worker is ready. No payment keys belong in production.

Starting source checkpoint `1d676a01f173cbc73b0c1eade2e8260e65c7a861`. Free Early Access is targeted for 1 January 2027. Status remains **NO-GO** until the production gates below pass. This is a runbook, not authorization to deploy or apply migrations.

## Minimum infrastructure

- Separate Supabase production project in an existing authorized organization. Never reuse the development project containing test accounts and financial fixtures. Free has 500 MB database, 1 GB storage, 50,000 MAU and limited egress; low-activity projects can pause. Free lacks scheduled database backups. Pro starts at $25/month with daily backups and no inactivity pausing. Confirm budget and actual organization slots before creating anything. [Pricing](https://supabase.com/pricing) · [Billing](https://supabase.com/docs/guides/platform/billing-faq) · [Pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- Cloudflare Pages static hosting is a candidate for the public frontend. Free includes 500 builds/month, 20,000 files and one concurrent build. Static asset delivery and Functions have different quotas. Review [limits](https://developers.cloudflare.com/pages/platform/limits/) and [terms](https://www.cloudflare.com/terms/) before provisioning. Use a provider HTTPS URL initially; no domain purchase authorized. Build with `npm ci` then `npm run build`, output `dist`. Preserve SPA fallback without a top-level 404 file.
- Transactional email requires a verified sender domain and custom SMTP. Supabase default delivery is restricted to project team recipients and heavily rate limited. Resend Free lists 3,000/month and 100/day with SMTP relay. Existing domain control and DNS verification are required; do not buy a domain or create a provider account without approval. [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Resend limits](https://resend.com/docs/knowledge-base/account-quotas-and-limits)
- Reuse the existing LiveKit account only if a separate production project can be configured safely. Build is $0 with limited usage; Ship starts at $50/month. Participant minutes, transfer and recording have separate meters. No automatic recording. Set admission limits from actual plan quotas. [LiveKit pricing](https://livekit.com/pricing)
- Video processing needs an always-on trusted Node.js + FFmpeg/ffprobe host using the scoped job broker. No reliable free compute or 24/7 worker is established. Do not activate uploads until the worker is operational. Enforce a backend upload admission block while preserving playback, with a reviewed change if needed. Never put a service-role key on the borrowed laptop.

No paid services, external accounts, production resources or deployments have been created by this runbook. Free tiers do not guarantee availability or public launch capacity. Provider terms and Indian account eligibility must be checked at account activation.

## Database initialization gate

1. Confirm the new project ref and organization against the dashboard, and prove it differs from development. Confirm empty application and Auth data, migration history and a recovery plan. Check the exact reviewed SQL hashes and dependencies.
2. Review migrations 001–014 in order against a clean isolated environment, including Supabase-managed schemas, event triggers, grants, RLS, bucket settings and transactional behavior. Request explicit authorization identifying the production project before permanent application. Never reset or push to the development project.
3. After approval apply exactly once in order using the reviewed CLI workflow. Inspect history and actual schema independently. Seed only reviewed reference data from `supabase/seed.sql` after separate approval. It inserts languages, exams, subjects and mappings. Verify expected 7/9/10/37 counts and absence of development users, fixtures and sandbox ledger rows. Never use a database dump of development as initialization.
4. Deploy reviewed Edge Functions only to the verified production project after approval. Configure project-local secrets through the dashboard or a trusted secret manager. Do not print values. Disable sandbox and live payment configuration, and keep financial database switches off. Verify paid RPCs reject orders.

## Frontend and authentication

Set `VITE_APP_ENV=production`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the production public endpoint and browser publishable key only. Keep Google disabled unless separately configured. Set `CROW_APP_ORIGIN` to the exact HTTPS origin in backend functions. Configure the exact site URL and narrow redirect allowlist including the reset-password path. Configure custom SMTP, retain confirmation and refresh-token protection, disable email link tracking, and test signup and recovery with controlled accounts. Backend credentials stay in backend secrets.

## Recovery and monitoring

Agree recovery objectives before launch. Schedule encrypted off-site database backups to approved managed storage, separately copy storage objects and inventory configuration/secrets in an approved secret manager. Supabase database backups omit Storage objects. Restore only into an authorized isolated project; verify Auth dependencies, RLS, ledger, object checksums and application journeys. No dumps on the borrowed laptop. [Backup limitations](https://supabase.com/docs/guides/platform/backups)

Configure alerts for database/storage/egress, Auth and Edge failures, latency, LiveKit usage and processing backlog. Use 70/85/95% thresholds and stop affected admissions before exhaustion. Provider alerts and a successful restore rehearsal are required before launch. See [operations](OPERATIONS.md).

## Acceptance and owner authorization

Request explicit founder account identity and exact scopes before provisioning. Test unauthorized and revoked scopes. Complete independent Auth, media, mobile and token refresh acceptance with controlled identities. Test free resources, academy enrolment, assessments, bookings, private files, moderation and search. Do not use fake public content. Invite real educators to submit consented, rights-cleared material and verify before publishing. Real payments, sandbox checkout, withdrawals and settlements remain disabled.

Public deployment, permanent migrations, paid infrastructure and external account creation each require the applicable owner authorization. Do not declare GO until the critical gates have evidence.
