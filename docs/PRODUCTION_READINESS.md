# Production readiness

**Phase 9: NO-GO for public launch.** See [current readiness assessment](PHASE_9_READINESS.md) and [operations handover](OPERATIONS.md) for launch gates, configuration, monitoring and recovery. The historical checkpoints below remain for traceability.

Phase 2A–2G is conditionally accepted for development. Before production release, complete the following verification.

- Run authenticated cross-account HTTP isolation checks for preparation records, private documents and public sharing/revocation using two controlled accounts.
- Observe natural automatic token refresh near expiry and verify authenticated access afterward. Do not force refresh to mark this passed.
- Establish and independently validate a recovery plan. The development project previously listed no physical backups, had PITR disabled, and the guarded recovery reference remains unvalidated. Do not execute it on an occupied database without separate review and approval.
- Review production environment configuration, retention and operational recovery with the owner before deployment.
- Phase 3 migrations 005–006 and private Supabase bucket are applied. Configure a trusted processing worker and complete real authenticated upload/playback and cross-account authorization tests. Validate signed URL expiry, CORS, rate limits, moderation, media retention, provider quotas and billing alerts before launch. Set the exact production HTTPS origin. See [Phase 3 architecture](PHASE_3_ARCHITECTURE.md).

See [Phase 2 evidence](PHASE_2_CLOSURE.md) for completed checks and limitations.
