# LiveKit room-management diagnosis

The original room API returned HTTP 401 for both CROW's signer and the official SDK. Clock, endpoint and formatting checks did not explain the rejection.

After the project key pair was replaced in Supabase Edge Function Secrets, a scoped hosted probe returned HTTP 200 for CreateRoom and DeleteRoom. ListParticipants returned the expected 404 before creation. The labelled test room was independently verified as ended after the successful deletion.

The earlier webhook rejection was traced to a signing-key issuer mismatch. After the signing key was updated, a real LiveKit event produced HTTP 200 webhook responses in the hosted Edge logs. The existing signature, issuer, time and body-hash checks remain enabled.

An isolated headless Chrome check used synthetic canvas video and oscillator audio with short-lived room-scoped tokens and the existing CROW grants. The host published, the viewer connected and decoded video and received audio, and a viewer publish attempt was rejected. No physical camera or microphone was used. The temporary diagnostic functions and browser profile were removed. Full CROW host-to-viewer account workflows, physical device and screen sharing checks, and automatic Supabase token refresh remain pending.

LiveKit settings showed two webhooks pointing at the same endpoint. Review duplicate delivery configuration before launch; keep the correctly signed endpoint. No webhook configuration was changed during verification.
