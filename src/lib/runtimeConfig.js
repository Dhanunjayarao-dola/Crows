// Also used by Vite before embedding any browser configuration.
function publicKey(key) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  try {
    const parts = key.split('.');
    return parts.length === 3 && JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon';
  } catch {
    return false;
  }
}

export function runtimeConfig(env, development) {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_ANON_KEY?.trim();
  const local = development && env.VITE_APP_ENV !== 'production';
  if (!url && !key && local) return { mode: 'development' };
  if (url && key && publicKey(key)) {
    try {
      const endpoint = new URL(url);
      const loopback = ['127.0.0.1', 'localhost'].includes(endpoint.hostname);
      if ((endpoint.protocol === 'https:' || (local && loopback && endpoint.protocol === 'http:'))
          && !endpoint.username && !endpoint.password && endpoint.pathname === '/' && !endpoint.search && !endpoint.hash) {
        return { mode: 'supabase', url: endpoint.origin, key, google: env.VITE_ENABLE_GOOGLE_AUTH === 'true' };
      }
    } catch { /* Do not include configuration values in diagnostics. */ }
  }
  return { mode: 'invalid' };
}
