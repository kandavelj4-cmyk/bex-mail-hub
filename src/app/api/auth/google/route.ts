import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { signState } from "@/lib/crypto";
import { buildGoogleAuthUrl, MAX_CONNECTED_ACCOUNTS } from "@/lib/gmail";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const mode =
    request.nextUrl.searchParams.get("mode") === "redirect" ? "redirect" : "popup";
  const isReconnect = request.nextUrl.searchParams.get("reconnect") === "1";

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.redirect(new URL("/admin", origin));
  }

  try {
    const supabase = getSupabaseAdmin();
    const { count, error } = await supabase
      .from("connected_accounts")
      .select("*", { count: "exact", head: true });

    const currentCount = error ? 0 : (count ?? 0);

    if (!isReconnect && currentCount >= MAX_CONNECTED_ACCOUNTS) {
      const url = new URL("/admin/accounts", origin);
      url.searchParams.set(
        "error",
        `Maximum of ${MAX_CONNECTED_ACCOUNTS} connected Gmail accounts reached. Remove an account first.`
      );
      return NextResponse.redirect(url);
    }

    const state = signState({
      uid: String(session.user.id),
      nonce: crypto.randomBytes(12).toString("hex"),
      ts: Date.now(),
      mode,
    });

    const authUrl = buildGoogleAuthUrl(state, origin);
    return NextResponse.redirect(authUrl);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Google OAuth configuration error";
    const url = new URL("/admin/accounts", origin);
    url.searchParams.set("error", message);
    return NextResponse.redirect(url);
  }
}
