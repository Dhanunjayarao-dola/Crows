# Phase 5 architecture

## Implementation checkpoint

Hourly Learning uses learning_sessions and private booking records. Booking locks the session row before checking capacity. Free bookings confirm immediately. Paid requests remain test_pending and never authorize classroom access. No payment or settlement is implemented.

The classroom broker authenticates the caller and checks current database membership. Tokens initially subscribe only and expire after 60 seconds. The verified LiveKit webhook records attendance and grants current publishing permissions. Teachers can change student publishing and annotation rights, mute or remove participants, and end the room. Revocation depends on successful LiveKit updates; previously issued tokens can remain usable until expiry. The existing live-room webhook must be deployed with the classroom broker after migration 010.

Whiteboard operations are stored per page and polled by clients. Undo and redo affect the author's operations. Explicitly selected teacher-owned private PDFs are linked to the session and served through membership-checked 60-second signed URLs. Presentation page and zoom are shared. Private documents are never automatically shared. PPT/PPTX can be screen-shared. Recording is disabled.

Assessment questions and answers reside in the private schema. Published sets are immutable. Attempts store server deadlines and stable question ordering. Responses are scored server-side with section marks and negative marking. Expired attempts are finalized on the next request; a connected client also submits at expiry. Rankings expose anonymous scores for eligible shared assessments. Verified PYQs require independent source review before privileged insertion. Authoring creates original questions only.

## Integration and limits

Home, Creator Space, preparation overview, calendar, Study Workspace and creator profiles link to learning. Attendance is distinct from personal study time. Teaching duration derives from webhook attendance intervals. Feedback is collected after class completion.

Migrations 010–011 were rehearsed and applied once to the designated CROW development project. History was repaired to 001–011 after structural verification. The rollback rehearsal tested role claims, booking, annotation authorization and revocation, answer protection and scoring, and existing record fingerprints. The classroom and live-room functions were deployed. Two independent PostgreSQL connections produced one confirmed booking and one duplicate rejection; the isolated fixture was removed. This does not establish independent authenticated HTTP or browser acceptance.

Distinct-learner capacity races, authenticated cross-account access, classroom media, whiteboard synchronization and signed document isolation still require actual integration verification. Physical camera, microphone and screen sharing and automatic Supabase token refresh remain pending. No real payment, commission, refund or settlement processing exists. Phase 6 is not started.
