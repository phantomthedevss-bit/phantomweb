import { createClient, type SupabaseClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const hasSupabaseConfig = Boolean(url && key);
let instance: SupabaseClient | null = null;
export function getBrowserSupabase(): SupabaseClient | null {
  if (!url || !key) return null;
  if (!instance) instance = createClient(url, key, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }, realtime: { params: { eventsPerSecond: 5 } } });
  return instance;
}
