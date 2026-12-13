export const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zTvdkcKbxBGJ_DH4pL6BgQ_4NS_iIMi";

export interface SupabaseAuthenticatedUser { id: string; email?: string; }

export interface SupabaseAuthConfig {
  url?: string;
  publishableKey?: string;
}

export async function resolveSupabaseUser(
  accessToken: string,
  config: SupabaseAuthConfig = {
    url: process.env.SUPABASE_URL,
    publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  },
  fetcher: typeof fetch = fetch,
): Promise<SupabaseAuthenticatedUser | null> {
  if (!accessToken || accessToken.length > 8192 || !config.url || !config.publishableKey) return null;
  let endpoint: URL;
  try {
    endpoint = new URL("/auth/v1/user", config.url);
    if (endpoint.protocol !== "https:" && endpoint.hostname !== "localhost") return null;
  } catch {
    return null;
  }
  try {
    const response = await fetcher(endpoint, {
      method: "GET",
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${accessToken}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const user = await response.json() as { id?: unknown; email?: unknown };
    if (typeof user.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user.id)) return null;
    return { id: user.id, ...(typeof user.email === "string" ? { email: user.email } : {}) };
  } catch {
    return null;
  }
}
