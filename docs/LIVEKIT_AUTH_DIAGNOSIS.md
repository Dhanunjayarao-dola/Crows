# LiveKit room-management diagnosis

The original room API returned HTTP 401 for both CROW's signer and the official SDK. Clock, endpoint and formatting checks did not explain the rejection.

After the project key pair was replaced in Supabase Edge Function Secrets, a scoped hosted probe returned HTTP 200 for CreateRoom and DeleteRoom. ListParticipants returned the expected 404 before creation. The labelled test room was independently verified as ended after the successful deletion.

A real LiveKit webhook delivered to the Edge Function was rejected with HTTP 403. Sanitized runtime diagnostics identified an issuer mismatch: the webhook signing key identifier differs from the backend's configured LiveKit API key. The request was rejected before signature verification. In LiveKit Cloud webhook settings, select the signing key corresponding to the API key configured as LIVEKIT_API_KEY in Supabase, then verify a real delivery. Keep the matching secret private. Do not bypass webhook validation.

The temporary diagnostic function was removed. Real browser media and independent host-to-viewer acceptance remain unverified. Automatic Supabase token refresh remains pending.
