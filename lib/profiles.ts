import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type Profile = {
  id: string;
  display_name: string;
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const accountsEnabled = Boolean(supabaseUrl && supabaseKey);

let browserClient: SupabaseClient | undefined;

export function getProfilesClient() {
  if (!supabaseUrl || !supabaseKey) return undefined;

  browserClient ??= createClient(supabaseUrl, supabaseKey, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      storage: {
        getItem: (key) => localStorage.getItem(key),
        removeItem: (key) => localStorage.removeItem(key),
        setItem(key, value) {
          // Keep the Supabase session without persisting GitHub API credentials.
          const session = JSON.parse(value);
          if (session && typeof session === 'object' && 'access_token' in session) {
            delete session.provider_token;
            delete session.provider_refresh_token;
            value = JSON.stringify(session);
          }
          localStorage.setItem(key, value);
        },
      },
    },
  });
  return browserClient;
}

export function normalizeDisplayName(name: string) {
  return name.replace(/^[\p{White_Space}\uFEFF]+|[\p{White_Space}\uFEFF]+$/gu, '').normalize('NFC');
}

export function isValidDisplayName(name: string) {
  const length = [...name].length;
  return length >= 1 && length <= 32
    && !/[\u0000-\u001F\u007F-\u009F\u2028\u2029\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u.test(name);
}

export function profileUrl(id: string) {
  return `/users/?id=${id}`;
}
