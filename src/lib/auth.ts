import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "./supabase";
import type { AdminUser } from "./types";

export const ACCESS_COOKIE = "bex_sb_access";
export const REFRESH_COOKIE = "bex_sb_refresh";

const COOKIE_MAX_AGE_ACCESS = 60 * 60; // 1 hour
const COOKIE_MAX_AGE_REFRESH = 60 * 60 * 24 * 30; // 30 days

function toAdminUser(user: User): AdminUser {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof metadata.full_name === "string" && metadata.full_name.trim()
      ? metadata.full_name.trim()
      : typeof metadata.name === "string" && metadata.name.trim()
        ? metadata.name.trim()
        : user.email?.split("@")[0] ?? "Admin";

  return {
    id: user.id,
    email: user.email ?? "admin@bexmail.local",
    name: fullName,
    avatarUrl:
      typeof metadata.avatar_url === "string" ? metadata.avatar_url : null,
  };
}

export function setAuthCookies(
  response: NextResponse,
  session: Session,
  isHttps?: boolean
) {
  const secure =
    typeof isHttps === "boolean"
      ? isHttps
      : process.env.NODE_ENV === "production";
  response.cookies.set(ACCESS_COOKIE, session.access_token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: session.expires_in || COOKIE_MAX_AGE_ACCESS,
  });
  if (session.refresh_token) {
    response.cookies.set(REFRESH_COOKIE, session.refresh_token, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE_REFRESH,
    });
  }
}

export function clearAuthCookies(response: NextResponse) {
  const isProd = process.env.NODE_ENV === "production";
  response.cookies.set(ACCESS_COOKIE, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(REFRESH_COOKIE, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export interface AdminSessionResult {
  user: AdminUser;
  refreshedSession: Session | null;
}

/**
 * Validates the current admin session from HttpOnly cookies using Supabase Auth.
 * Automatically refreshes expired access tokens when a valid refresh token exists.
 */
export async function getAdminSession(): Promise<AdminSessionResult | null> {
  try {
    const cookieStore = await cookies();
    const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
    const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;

    if (!accessToken && !refreshToken) {
      return null;
    }

    const supabase = getSupabaseAdmin();

    if (accessToken) {
      const { data, error } = await supabase.auth.getUser(accessToken);
      if (!error && data.user) {
        return {
          user: toAdminUser(data.user),
          refreshedSession: null,
        };
      }
    }

    if (refreshToken) {
      const { data, error } = await supabase.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (!error && data.session && data.user) {
        return {
          user: toAdminUser(data.user),
          refreshedSession: data.session,
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function unauthorizedJson() {
  return NextResponse.json(
    { error: "Unauthorized. Admin authentication required." },
    { status: 401 }
  );
}
