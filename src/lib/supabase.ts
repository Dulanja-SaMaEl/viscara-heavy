import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function resolveSupabaseUrl(): string | undefined {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!url || url.includes("your-project-id")) return undefined;
  return url;
}

function resolveSecretKey(): string | undefined {
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )?.trim();
  if (!key || key.includes("your-supabase") || key.includes("sb_secret_xxx")) {
    return undefined;
  }
  return key;
}

function resolvePublishableKey(): string | undefined {
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )?.trim();
  if (
    !key ||
    key.includes("your-supabase") ||
    key.includes("sb_publishable_xxx")
  ) {
    return undefined;
  }
  return key;
}

export function getSupabaseKeyMode(): "secret" | "publishable" | "none" {
  if (!resolveSupabaseUrl()) return "none";
  if (resolveSecretKey()) return "secret";
  if (resolvePublishableKey()) return "publishable";
  return "none";
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseKeyMode() !== "none";
}

let cachedClient: SupabaseClient | null = null;
let cachedSignature = "";

/**
 * Server-side Supabase client supporting Supabase's new Secret key (sb_secret_...)
 * and Publishable key (sb_publishable_...). Prefers SUPABASE_SECRET_KEY on server
 * routes for elevated RLS bypass, falling back to NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
 */
export function getSupabaseServerClient(): SupabaseClient {
  const url = resolveSupabaseUrl();
  const key = resolveSecretKey() || resolvePublishableKey();

  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (and/or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
    );
  }

  const sig = `${url}|${key.slice(0, 18)}`;
  if (cachedClient && cachedSignature === sig) {
    return cachedClient;
  }

  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedSignature = sig;
  return cachedClient;
}
