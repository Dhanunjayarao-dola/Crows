import { createClient } from '@supabase/supabase-js';

const config = __CROW_RUNTIME__;
export const isSupabaseConfigured = config.mode === 'supabase';
export const isDevelopment = import.meta.env.DEV && config.mode === 'development';
export const configurationError = !isDevelopment && !isSupabaseConfigured;
export const isGoogleAuthConfigured = isSupabaseConfigured && config.google;

export const supabase = isSupabaseConfigured
  ? createClient(config.url, config.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

// The SDK can process an email link before React mounts. Retain only the ID
// from a genuine SDK event, never a token or a query-string assertion.
let initialRecovery = null;
const earlyListener = supabase?.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') initialRecovery = session?.user.id;
  if (event === 'SIGNED_OUT') initialRecovery = null;
});

export function takeInitialRecovery() {
  earlyListener?.data.subscription.unsubscribe();
  const id = initialRecovery;
  initialRecovery = null;
  return id;
}
