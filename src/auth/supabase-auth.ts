import { createClient } from "@supabase/supabase-js";

/** Public configuration the browser needs for Supabase email auth.
 *  The service-role key is NEVER returned here — only the anon/publishable key,
 *  which is safe to ship to the browser. */
export function publicAuthConfig(env: Record<string, string | undefined> = process.env): {
  available: boolean;
  supabaseUrl: string | null;
  anonKey: string | null;
  reason?: string;
} {
  const supabaseUrl = env.SUPABASE_URL?.trim() || null;
  const anonKey = (env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY)?.trim() || null;
  if (!supabaseUrl || !anonKey) {
    return { available: false, supabaseUrl, anonKey: null, reason: "SUPABASE_URL and SUPABASE_ANON_KEY must be configured" };
  }
  return { available: true, supabaseUrl, anonKey };
}

/**
 * Verify a browser-supplied Supabase access token with the service-role client,
 * then guarantee a matching public.profiles row exists. The DB trigger is the
 * primary profile path; this is a defensive fallback for accounts created
 * before the trigger migration was applied.
 */
export async function verifyAccessTokenAndEnsureProfile(
  accessToken: string,
  env: Record<string, string | undefined> = process.env,
): Promise<{ id: string; email: string | null } | null> {
  const url = env.SUPABASE_URL?.trim();
  const secretKey = env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !secretKey || !accessToken) return null;

  const admin = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });

  const { data, error } = await admin.auth.getUser(accessToken);
  if (error || !data.user) return null;

  const { error: upsertError } = await admin.from("profiles").upsert(
    {
      id: data.user.id,
      display_name: data.user.email?.split("@")[0] ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (upsertError) throw new Error(`Unable to ensure profile: ${upsertError.message}`);

  return { id: data.user.id, email: data.user.email ?? null };
}
