export function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

export function getOptionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : undefined;
}

export function getAppUrl(requestOrigin?: string): string {
  const configured =
    getOptionalEnv("NEXT_PUBLIC_APP_URL") || getOptionalEnv("NEXTAUTH_URL");
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (requestOrigin && requestOrigin.trim()) {
    return requestOrigin.replace(/\/+$/, "");
  }
  const vercelUrl = getOptionalEnv("VERCEL_URL");
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  return "http://localhost:3000";
}

export function getGoogleRedirectUri(requestOrigin?: string): string {
  const explicit = getOptionalEnv("GOOGLE_REDIRECT_URI");
  if (explicit) {
    return explicit;
  }
  return `${getAppUrl(requestOrigin)}/api/auth/google/callback`;
}

export function getGoogleConfig(requestOrigin?: string) {
  return {
    clientId: getRequiredEnv("GOOGLE_CLIENT_ID"),
    clientSecret: getRequiredEnv("GOOGLE_CLIENT_SECRET"),
    redirectUri: getGoogleRedirectUri(requestOrigin),
  };
}

export function getSupabaseConfig() {
  const url = getRequiredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceKey =
    getOptionalEnv("SUPABASE_SERVICE_ROLE_KEY") ??
    getOptionalEnv("SUPABASE_SERVICE_KEY") ??
    getOptionalEnv("SUPABASE_SECRET_KEY");
  if (!serviceKey) {
    throw new Error(
      "Missing required environment variable: SUPABASE_SERVICE_ROLE_KEY"
    );
  }
  return { url, serviceKey };
}
