// Shared by the trusted Edge broker and deterministic local tests.
export async function verifyHmac(secret, message, signature) {
  if (!secret || typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g), x => parseInt(x, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const body = typeof message === 'string' ? new TextEncoder().encode(message) : message;
  return crypto.subtle.verify('HMAC', key, bytes, body);
}
