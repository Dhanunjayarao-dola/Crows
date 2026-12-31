# Phase 7 marketplace architecture

## Scope and deployment state

The source implementation adds marketplace discovery, listing management,
purchase history, a booking dashboard, earnings and restricted financial
administration. The migration and Edge Functions are **not deployed** at this
checkpoint. Existing preparation, academy, classroom and assessment records
remain authoritative. Real payments and payouts have no enabled code path.

## Data and boundaries

Migration 013 adds private offers, order snapshots, reservations, attempts,
entitlements, package consumption, append-only paired ledger entries, refund
requests, disputes, reviews, reports, notices and audit records. All new tables
have RLS enabled and no direct client grants. Explicit security-definer RPCs
check the active actor, ownership and institute membership. The file broker
validates the JWT before requesting a 60-second private PDF URL. Separate
preview PDFs are required; signed URLs can be copied until expiry. There is no
absolute DRM guarantee.

Listings reference existing owned PDFs, roadmaps, published assessments,
sessions or academy batches. Roadmap publication snapshots topic titles only.
Packages list specific future paid sessions. Course and session prices come
from existing server records. Other prices are set by the authorized seller.
The creator must attest to distribution rights. Generated covers avoid external
image tracking. Moderation suspends access to a listing.

## Transactions

Orders snapshot amount, currency, rate and policy. Source row locks serialize
seat reservations against existing booking and enrolment operations. Expired
reservations stop occupying seats. A captured payment that cannot fulfil, or
arrives after cancellation, enters reconciliation for a provider-confirmed
refund. Entitlements and paired ledger entries are issued in one transaction.
Package consumption locks the entitlement and session. Refund confirmation
reverses cumulative commission deterministically and revokes access on full
refund. Disputes suspend access while retaining the seat until review.

RPCs include crow_market_offer, catalog, order, simulate, history, content,
consume, bookings, earnings, refund_request, dispute and admin. The two Edge
brokers are market-file and market-payments. Provider credentials and
verification operations remain server-only. Reminders are generated
idempotently when the buyer opens purchase history; scheduled delivery is a
future operational requirement.

## Verification and limitations

The rollback rehearsal uses transaction-local claims and synthetic metadata.
It does not establish independent authenticated HTTP concurrency or real
gateway behaviour. Test both with distinct eligible accounts after approved
deployment. The prior Phase 6 physical-media, faculty lifecycle and natural
token-refresh checks remain pending. Production launch also requires a
validated recovery plan, monitoring, access review and commercial approval.
