# Phase 3 acceptance

## Hosted results

Migrations 007 and 008 were each applied once to the designated CROW development project. Local and hosted history match 001–008. The scoped `briefing-worker` function is deployed. Migration 008 matched the successfully rehearsed function body, and the deployed source hash and privileges were checked.

The existing creator uploaded a controlled test video. A job-specific capability authorized processing, FFmpeg produced the MP4 and thumbnail, and the creator published it. Home discovery, playback, seeking and save/unsave worked. A separate interrupted processing run released its lease and retried successfully.

Concurrent hosted lease issuance and completion each produced one winner. Cross-job access, source/start replay, invalid output paths, expired and revoked capabilities were rejected. No privileged key was supplied to the laptop worker.

## Removed content

The original owner could obtain a new playback ticket after removal. Migration 008 closes that gap. A rollback-only database test checked owner denial, viewer denial, discovery exclusion, published tickets, owner preview tickets and anonymous privilege restrictions. A real creator-session test after deployment played and sought a private ready preview, published and played the video, checked discovery, removed it and confirmed a new ticket was denied. Previously issued signed URLs may remain usable until their five-minute expiry.

The newly created test fixtures and their exact Storage objects were removed. Record, policy and other-function fingerprints matched the pre-008 baseline; both Auth users and all 63 taxonomy records remain. Security rate-limit entries are retained.

## Conditional acceptance

Cross-account HTTP verification of private drafts, publishing denial, follow and CROW Impact remains pending because the second account was unavailable. SQL role tests do not replace a second authenticated HTTP session. Automatic token refresh remains pending independent verification. Database recovery limitations remain in the production-readiness checklist.

## Local regression

`npm.cmd test` passed 78/78 across 12 files. `npm.cmd run build` succeeded with large-chunk warnings. The original CROW logo remains unchanged. No Phase 4 work or additional infrastructure was provisioned.
