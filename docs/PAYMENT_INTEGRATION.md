# Payment integration

## Environments

Free orders are fulfilled without a provider. Simulation and Razorpay test
orders are separate and disabled in database settings by default. Only a
database operator in the designated development environment may enable them
after approval. No frontend setting enables payments. Production payment,
transfer and settlement operations are absent.

The test broker requires server secrets RAZORPAY_TEST_KEY_ID,
RAZORPAY_TEST_KEY_SECRET, RAZORPAY_TEST_WEBHOOK_SECRET and
CROW_RAZORPAY_TEST_ENABLED=true, plus the existing CROW_APP_ORIGIN. The key ID
must start with rzp_test_. Set secrets directly in Supabase Edge Function
Secrets. Never put secrets in Vite variables or share them in chat.

The broker creates provider orders from server snapshots. Checkout signature
verification is followed by a provider payment lookup for captured status,
amount, currency and order ID. Webhook signatures are verified over the raw
body. Duplicate capture and refund events are idempotent. Refund requests use
the same refund ID for the provider idempotency key and require a processed
provider refund before reversal. Failed or delayed operations require
reconciliation. There is no live-key fallback.

## Hosted checkpoint and sandbox setup

Migration 013 has been applied and recorded. The two Edge Functions are
deployed. Razorpay test credentials and the test webhook were configured by
the owner. Both gateway and simulation switches were returned to off after
the sandbox checks. No live payments or payouts were enabled.

1. The deployment uses JWT verification for market-file and
   `--no-verify-jwt` for market-payments because the webhook authenticates
   its raw body itself. The payment broker validates user JWTs for
   non-webhook actions.
2. For simulation, have the database operator explicitly enable
   simulation_enabled in the private settings. For gateway testing, the
   owner must first provision Razorpay test keys and a test webhook, set
   backend secrets, and separately enable gateway_test_enabled in the
   development database. Never enable both live payments and test access.
3. Configure the test webhook for payment.captured, order.paid and
   refund.processed. The authenticated session and PDF checkouts and signed
   webhook delivery were observed. Exact replay and genuine provider refund
   confirmation remain pending. The refund broker requires a platform_admin;
   none exists in the development project. Provisioning one requires a
   separately approved, secure administrative procedure.

## Provider and launch review

Razorpay documents separate [test keys](https://razorpay.com/docs/api/sandbox-setup),
[server orders and signature verification](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps),
[webhooks](https://razorpay.com/docs/webhooks) and
[refunds](https://razorpay.com/docs/api/refunds). UPI intent is supported on
mobile web and app WebViews; desktop presents a
[QR](https://razorpay.com/docs/payments/payment-methods/upi/upi-intent).
PhonePe, Google Pay, cards and net banking depend on
[enabled methods](https://razorpay.com/docs/payments/payment-methods).
Method minimums and fees vary. Razorpay publishes
[pricing](https://razorpay.com/pricing/) subject to the merchant agreement.

Route is subject to
[eligibility](https://razorpay.com/docs/payments/route/faqs) and
[linked-account verification](https://razorpay.com/docs/payments/route/linked-account).
Confirm merchant approval, current turnover and payer-payee requirements,
seller KYC, settlement eligibility and provider charges directly with the
provider. Obtain professional review of the applicable
[RBI directions](https://rbi.org.in/SCRIPTS/BS_ViewMasDirections.aspx?id=12896),
tax treatment, consumer protection, refunds and intellectual-property rights
before launch. No provider approval is assumed.
