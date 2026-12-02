function cleanEnvValue(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  return trimmed.length > 0 ? trimmed : undefined;
}

export function getRequiredEnv(name: string): string {
  const value = cleanEnvValue(process.env[name]);
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function getOptionalEnv(name: string): string | undefined {
  return cleanEnvValue(process.env[name]);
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
  const rawUrl = getRequiredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const dashboardMatch = rawUrl.match(
    /^https?:\/\/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i
  );
  if (dashboardMatch) {
    throw new Error(
      `Invalid NEXT_PUBLIC_SUPABASE_URL: got Supabase dashboard link instead of API URL (use https://${dashboardMatch[1]}.supabase.co)`
    );
  }

  const url = rawUrl.replace(/\/+$/, "");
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
