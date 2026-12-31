# Private Phase 9 recovery

The application at https://phase9-recovery.crowhub.pages.dev/ is the Vite build of
commit `1d676a01f173cbc73b0c1eade2e8260e65c7a861`, using the existing development
Supabase public configuration. Cloudflare Access protects the wildcard Pages
hostname with an email-specific allow policy. The production Pages hostname
remains separate; do not use it for the development account.

The original deployment and subsequent Git commits remain intact. No migrations,
seeds, Auth account changes, payment activation, or database resets were run.

Five development Edge Functions required a CORS adjustment for the exact protected
origin. Their deployed sources were downloaded before modification. The helper
`ops/prepare-private-recovery-cors.cjs` documents the local transformation.
`academy-material`, `briefing-media`, `live-room`, `classroom` and `market-file`
were redeployed to the development project with their prior gateway JWT settings.
Preflight returned 204 for the recovery origin and localhost, and 403 for an
unrelated origin. No wildcard CORS was added. Payment functions were not changed.

Cloudflare Access authentication is separate from CROW authentication. Use the
allowlisted email for the Access code, then the original development CROW
credentials. Authenticated workspace verification remains pending until the
owner completes sign-in. Email confirmation and recovery links may still use
the existing development Auth redirect settings.
