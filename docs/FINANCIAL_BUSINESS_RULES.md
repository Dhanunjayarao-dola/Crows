# Financial business rules

Amounts are integer INR paise. The initial commission is 15% for resources,
roadmaps and assessments, 20% for sessions and packages, and 10% for academy
courses. Rates are versioned by effective date. The order stores the rate and
rounded commission, using nearest paise with half values rounded up.
Commission is gross platform revenue, not profit.

Recommended prices are configurable and do not constrain sellers. Separate
operational paid limits default to ₹1–₹100,000. Check gateway and method
minimums before production; these defaults are not a gateway guarantee. Free
products do not require a gateway. Fee and tax allocations start unreviewed.
Processing charges, taxes and settlement adjustments remain unknown until
verified; they are not inferred from the commission. The allocation setting
is snapshotted for review and does not calculate or deduct actual taxes.

Ledger entries represent equal debit and credit amounts, scoped by order and
environment. Entries and rate versions cannot be updated or deleted through
application operations. Full refunds revoke entitlements; partial refunds
retain access pending review. Cumulative rounding avoids over-reversing
commission. Refund requests cannot exceed captured amounts. A disputed
order retains capacity while access is suspended, and an administrator must
record a resolution before refund review.

The initial cancellation policy is a proposal. Creator cancellation,
unfulfillable bookings, duplicate charges and cancellation at least 24 hours
before class propose a full refund. Other cases require review or a disclosed
rescheduling decision. Policy snapshots do not by themselves automate
cancellations. Commercial and legal approval is required before activation.
No automatic recurring billing, transferable wallet, real withdrawal or
settlement is supported. Weekly settlements are a proposal only.
