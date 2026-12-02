import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./env";

let cachedAdminClient: SupabaseClient | null = null;

/**
 * Returns a server-only Supabase client using SUPABASE_SERVICE_KEY.
 * Never import this module in Client Components.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdminClient) {
    return cachedAdminClient;
  }
  const { url, serviceKey } = getSupabaseConfig();
  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return cachedAdminClient;
}
