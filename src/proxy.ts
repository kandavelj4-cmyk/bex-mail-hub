import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/auth";

const PUBLIC_PATHS = ["/admin/login", "/login", "/favicon.ico"];

const PROTECTED_PREFIXES = [
  "/admin/dashboard",
  "/admin/inbox",
  "/admin/accounts",
  "/admin/settings",
];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Always allow static assets and auth API routes without session checks
  if (
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/auth" ||
    PUBLIC_PATHS.includes(pathname)
  ) {
    if (pathname === "/admin/login" || pathname === "/login") {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.next();
  }

  const hasSessionCookie =
    Boolean(request.cookies.get(ACCESS_COOKIE)?.value) ||
    Boolean(request.cookies.get(REFRESH_COOKIE)?.value);

  if (pathname === "/") {
    const target = hasSessionCookie ? "/admin/inbox" : "/admin";
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (pathname === "/admin" && hasSessionCookie) {
    return NextResponse.redirect(new URL("/admin/inbox", request.url));
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isProtected && !hasSessionCookie) {
    const loginUrl = new URL("/admin", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/admin", "/admin/:path*", "/api/auth/:path*"],
};
