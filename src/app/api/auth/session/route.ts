import { NextResponse } from "next/server";
import { getAdminSession, setAuthCookies, unauthorizedJson } from "@/lib/auth";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  const response = NextResponse.json({
    authenticated: true,
    user: session.user,
  });

  if (session.refreshedSession) {
    setAuthCookies(response, session.refreshedSession);
  }

  return response;
}
