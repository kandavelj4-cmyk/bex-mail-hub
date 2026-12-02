import { NextRequest, NextResponse } from "next/server";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import { getGoogleRedirectUri, getOptionalEnv } from "@/lib/env";

export async function GET(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  const redirectUri = getGoogleRedirectUri(request.nextUrl.origin);

  return NextResponse.json({
    ok: true,
    checks: {
      supabaseUrl: Boolean(getOptionalEnv("NEXT_PUBLIC_SUPABASE_URL")),
      supabaseServiceKey: Boolean(
        getOptionalEnv("SUPABASE_SERVICE_ROLE_KEY") ||
          getOptionalEnv("SUPABASE_SERVICE_KEY") ||
          getOptionalEnv("SUPABASE_SECRET_KEY")
      ),
      googleClientId: Boolean(getOptionalEnv("GOOGLE_CLIENT_ID")),
      googleClientSecret: Boolean(getOptionalEnv("GOOGLE_CLIENT_SECRET")),
      googleRedirectUri: Boolean(redirectUri),
    },
    redirectUri,
  });
}
