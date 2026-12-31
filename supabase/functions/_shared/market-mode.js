// The test broker must be explicitly enabled in a development deployment.
export function sandboxPaymentsAllowed(deployment, enabled, key, secret) {
  return deployment === 'development' && enabled === 'true'
    && /^rzp_test_[A-Za-z0-9]+$/.test(key || '') && Boolean(secret?.trim());
}
