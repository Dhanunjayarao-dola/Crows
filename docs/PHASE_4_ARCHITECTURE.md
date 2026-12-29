# Phase 4 Live Study Rooms

## Scope and architecture

Free one-way educational rooms use LiveKit WebRTC. Supabase remains the identity, authorization and persistence layer. The Home strip shows landscape 16:9 cards; Daily Briefings remain portrait. Creator Space opens scheduling and host controls. The room page supports subscribe-only viewing, fullscreen, volume, chat, and the existing floating study timer. Watching never creates a study session.

Migration `009_live_study_rooms.sql` is applied to the designated CROW development project. It adds private-by-default room, message, moderation, presence, webhook-deduplication, rate-limit and study-link records. Direct client table access is revoked. Bounded security-definer RPCs expose discovery and creator operations. The service-role-only control functions authorize room joins, lifecycle and moderation. Room creation and chat are rate limited. Study links are created atomically with the existing study session and must match the room subject.

## Verification status

The local application suite passed 84/84 tests and the production build passed with chunk-size warnings. Desktop layouts were checked with the labelled local simulation. The hosted rollback rehearsal initially caught an ambiguous SQL column reference. After correction it passed, and independent baseline fingerprints matched after rollback and permanent application. Migration history matches 001–009. All eight new tables have RLS and no direct anonymous or authenticated SELECT. The deployed endpoint returned 204 for preflight, 401 without authentication and 403 for an unsigned webhook. The LiveKit webhook was configured. A real creator broadcast attempt failed; room termination returned LiveKit HTTP 401. Verify the backend LiveKit URL and matching key/secret pair, then terminate the labelled test room through the normal host control. Actual media, webhook delivery, reconnection, moderation, cross-account authorization and timer acceptance remain pending.

The `live-room` Edge Function verifies Supabase users before issuing two-minute, room-scoped tokens. Viewer grants explicitly disable media and data publishing. Host grants allow only camera, microphone and screen sources. The function holds LiveKit secrets server-side. Signed webhooks verify HMAC and the raw-body SHA-256, deduplicate deliveries, and update presence and room status. Host connection changes `starting` to `live`; disconnected hosts or finished rooms close the room. The host can end a room through the broker, which deletes it at LiveKit before marking it ended. Removed viewers are denied new tokens and rejected on subsequent join webhooks.

LiveKit tokens can outlive an application permission change briefly. Removal is enforced by the LiveKit room API and join validation. LiveKit Cloud supports token revocation, but self-hosted deployments have different behavior. Already delivered media cannot be recalled. Treat webhook delivery, room deletion and revocation as essential hosted acceptance checks. Monitor stuck `starting`/`ending` rooms and failed webhooks before public launch.

## Broadcasting and moderation

The host selects devices, previews them, and can change camera, microphone and layouts during a broadcast. Screen sharing uses the browser's chooser for screens, windows and tabs. Native screen video preserves detail; overlay and side-by-side layouts composite a 1920×1080 canvas. System audio depends on browser and OS support. Documents and slides are shared through their existing viewer or application window. No recording grant or automatic recording is enabled.

Silent Study defaults to chat off; discussion modes default on. Hosts can change chat and slow mode, hide messages, mute chat and remove participants. Reports are stored for review. Chat is visible only to verified room participants and returns at most 100 messages from the last seven days. This is a visibility window, not a deletion policy. Retention, moderator review procedures, consent and deletion schedules require product-owner approval before launch. Do not delete existing data automatically.

Phase 5 can reuse the room broker, track controls, screen sharing and identity mapping with separate grants for authorized interactive participants. No classroom, attendance, whiteboard or assessment system is enabled here.

## External configuration and acceptance

Create a free LiveKit Cloud project in the owner's account at [LiveKit Cloud](https://cloud.livekit.io/). Review the applicable [service terms](https://livekit.com/legal/terms-of-service) and data-processing obligations first. The service documents an `india` region group; confirm routing and any required residency in the project settings. Account verification and eligibility checks may vary. The project API may request card verification for some email-only sign-ins. Do not upgrade or authorize paid usage without approval.

The [Build limits](https://docs.livekit.io/deploy/admin/quotas-and-limits/) list 5,000 WebRTC participant minutes, 50 GB downstream transfer and 100 concurrent participants across rooms. The free allowance is a hard cap. A host and each viewer consume participant minutes; 20 viewers plus one host for an hour uses about 1,260 minutes. Check the [pricing page](https://livekit.com/pricing) and actual dashboard usage before launch. The [billing guide](https://docs.livekit.io/deploy/admin/billing/) explains metering. Free usage does not guarantee commercial-scale capacity.

Migration 009 and the live-room function are deployed to the designated development project. History was repaired without replay. The signed webhook points at the function webhook endpoint. Server-only secrets are LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET and CROW_APP_ORIGIN. The function uses independent user and webhook verification. Never place these secrets in Vite variables or Git. The attempted hosted broadcast failed, and LiveKit room management returned 401. Check that the URL and key/secret belong to the same project before retrying.

The claim-based SQL test passed inside the rollback rehearsal. After correcting LiveKit configuration, terminate the labelled verification room through its host control. Use separate authenticated browser contexts for actual host-to-viewer audio/video, screen layouts, reconnection, moderation and timer checks. Verify viewer publishing is rejected by LiveKit itself and webhook delivery succeeds. Existing cross-account checks and automatic Supabase token refresh remain pending.

References: [LiveKit grants](https://docs.livekit.io/frontends/reference/tokens-grants/), [screen sharing](https://docs.livekit.io/transport/media/screenshare/), [webhooks](https://docs.livekit.io/intro/basics/rooms-participants-tracks/webhooks-events/), [regions](https://docs.livekit.io/deploy/admin/regions/).

For a local UI simulation, start the Vite development server with `CROW_LOCAL_DEMO=1` in its process environment. This bypasses hosted configuration only for the development server. The fictional adapter does not transmit audio or video, and production builds cannot enable it.
