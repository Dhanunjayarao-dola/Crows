# Phase 8 — Community, recruitment and search

## Interfaces

The authenticated application adds /qa, /jobs, /search and
/platform/moderation. Home retains its existing discovery sections. The top
bar offers search suggestions and opens the unified results page. Discussions
support answers, nested follow-ups, owner-selected answers, votes, saves,
reports and optional anonymous presentation. Inline dollar-delimited math
supports common MathML notation, including fractions, roots and scripts.
Unknown commands remain visible as text. Public anonymity hides the author's
identity in projections while retaining it for accountable moderation.

PDF attachments are private bucket objects with a 5 MB limit, ownership
checks and a rights attestation. Anonymous posts cannot attach files because
the storage path contains the uploader ID. Signed URLs last 60 seconds and
may remain usable until expiry after removal. Client checks the PDF header;
the storage MIME restriction does not replace malware scanning.

Recruitment submissions start unverified. A separately scoped reviewer must
check the official HTTPS source before publishing or updating a notice.
Students privately track status and can add the deadline to the existing
preparation calendar. No recruitment records are seeded. Job deadlines and
updates, followed creator posts, upcoming sessions and enrolled academy
announcements are delivered on authenticated app visits. Per-user event keys
deduplicate notifications and preferences suppress selected categories.
There is no background delivery scheduler.

## Database and authorization

Migration 014 adds private, RLS-enabled tables for discussions, votes, saves,
reports, audit, scoped staff, recruitment, preferences, notice keys and search
history. Clients receive no direct table grants. The authenticated
`crow_community` RPC validates active confirmed accounts and checks ownership
and scopes for each operation. Voting has a unique reply/user key and rejects
self-votes. Posting uses per-user transaction locks, rate limits and duplicate
checks. Reports and copyright complaints are reviewed by staff.

Scopes are moderation, recruitment, verification and restrictions. They are
independent of financial administration. There is no client grant endpoint.
After explicit owner approval, the database operator may provision only the
approved scope for a verified active user in `crow_private.community_staff`.
Revoke the same row to remove access immediately. Never grant
`platform_admin` as a shortcut. Verification document access uses the
service-only `crow_phase8_review_document` broker via the updated
`academy-material` Edge Function. The broker rejects self/institution-admin
review and returns only the requested pending verification document.
Moderation decisions and reasons are audited and audit visibility is scoped.

The search RPC queries a private, live projection of published metadata with
PostgreSQL full-text ranking and GIN indexes. It excludes private preparation,
unpublished records, suspended owners, session-restricted assessments and
academy-only documents. Public academy courses require verified institutes.
Results link to existing access-controlled destinations. Search is
authenticated and uses educational text relevance followed by freshness.
It does not rank by paid placement or popularity. Search history is private
and can be cleared.

## Deployment and limitations

Migration 014 was rehearsed, applied once after 013 and registered in migration
history. The updated academy-material function was deployed. Independent signed-in
browser sessions verified discussion and storage boundaries, notification
isolation and staff-action denial. SQL claim tests separately covered positive
scoped review and notification deduplication. Positive staff HTTP workflows
remain pending approved scope provisioning. No staff scopes were granted.

Existing security and application fingerprints matched except the aggregate
auth.users fingerprint, whose changed fields and cause cannot be determined
from the baseline. The Auth count remains three. Production scheduling,
malware scanning and moderation staffing remain operational requirements.
