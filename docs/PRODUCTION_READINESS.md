# Production readiness

Phase 2A–2G is conditionally accepted for development. Before production release, complete the following verification.

- Run authenticated cross-account HTTP isolation checks for preparation records, private documents and public sharing/revocation using two controlled accounts.
- Observe natural automatic token refresh near expiry and verify authenticated access afterward. Do not force refresh to mark this passed.
- Establish and independently validate a recovery plan. The development project previously listed no physical backups, had PITR disabled, and the guarded recovery reference remains unvalidated. Do not execute it on an occupied database without separate review and approval.
- Review production environment configuration, retention and operational recovery with the owner before deployment.

See [Phase 2 evidence](PHASE_2_CLOSURE.md) for completed checks and limitations.
