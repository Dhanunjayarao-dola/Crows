# CROW early-access handover

## Published release

The public preview is at https://crowhub.pages.dev/ on Cloudflare Pages Free. It is a static discovery page with responsive navigation, theme switching, learning-space search and honest empty states. It does not provide authenticated learning, publishing or live broadcasting. No real or sandbox payments, withdrawals or settlements are enabled. No paid services were activated.

The Pages project uses Direct Upload. GitHub holds the source, but automatic Git deployments are not connected. Publish changes with `node scripts/build-public-release.mjs` followed by Wrangler Pages deployment of `dist-public` to the existing project. For automatic deployment, configure a narrowly scoped CI token in GitHub secrets or create a Git-integrated Pages project and plan the URL transition. Never commit tokens.

Production Supabase is separate from development. Signup and briefing upload admission are disabled. Six reviewed Edge Functions are deployed; payment functions are not deployed. Live streaming is not activated without production LiveKit configuration. The public preview does not use the private app or send user data.

## Resume after the first week of February 2027

1. Obtain a controlled sender domain and configure transactional SMTP, confirmation and recovery templates. Verify delivery, redirects, session restoration and natural token refresh before enabling signup. Configure exact HTTPS origins. A provider subdomain does not give control of its DNS.
2. Review the authenticated app for production deployment, including independent accounts, physical camera, microphone and screen sharing, mobile journeys and access boundaries. Verify actual recovery and operational monitoring before opening access. Retain outstanding historical acceptance items.
3. Establish a trusted always-on scoped video worker and upload quotas before enabling uploads. Provision separate production LiveKit credentials, verify signed webhooks and usage limits. Keep disabled features closed until tested.
4. Provision the founder and team with explicit scoped authorization. Add a private, validated avatar upload flow if needed. Review timer placement, search filters and mobile navigation in authenticated screens.
5. Establish encrypted database and separate Storage recovery, rehearse restoration in an isolated environment, and configure quota/error alerts. Free tiers have limited capacity and no guaranteed backup or uptime.
6. Optionally purchase a domain with approval, configure DNS and HTTPS, update canonical URLs, sitemap, Auth redirects and CORS. Verify the URL-prefix property in Google Search Console and submit the sitemap. Never index private routes.
7. Keep payments disabled until gateway onboarding, compliance, reconciliation, refund and security acceptance have been separately authorized and verified. Load-test authenticated workflows and plan capacity before scaling.

## Evidence and limitations

The application regression suite passed 129/129 and the production build succeeded with chunk-size warnings. Lighthouse against the public preview returned mobile and desktop performance, accessibility, best-practices and SEO scores of 100. LCP was 1.7 s mobile and 0.5 s desktop, with CLS 0 in both runs. These are single lab runs and do not measure authenticated application capacity. Google PageSpeed Insights API returned HTTP 429 for both strategies; no PSI score is available. Search Console ownership and sitemap submission remain pending owner verification.

Public Auth settings report signup disabled. Unauthenticated requests to the gateway-protected functions returned 401; the scoped worker rejected an unauthenticated request with 403. Live-room returned 503 without production LiveKit configuration. These probes do not establish authenticated end-to-end acceptance. Natural token refresh remains pending.
