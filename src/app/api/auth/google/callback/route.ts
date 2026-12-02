import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { getAdminSession } from "@/lib/auth";
import { encryptSecret, verifyState } from "@/lib/crypto";
import {
  exchangeCodeForTokens,
  fetchGmailProfile,
  fetchGoogleUserInfo,
  MAX_CONNECTED_ACCOUNTS,
  syncAccountEmails,
  type AccountTokenRow,
} from "@/lib/gmail";
import { getSupabaseAdmin } from "@/lib/supabase";

function renderOAuthOutcome(params: {
  ok: boolean;
  email?: string;
  error?: string;
  mode?: string;
  origin: string;
}) {
  const targetUrl = new URL("/admin/accounts", params.origin);
  if (params.ok && params.email) {
    targetUrl.searchParams.set("connected", params.email);
  } else if (params.error) {
    targetUrl.searchParams.set("error", params.error);
  }

  if (params.mode === "redirect") {
    return NextResponse.redirect(targetUrl);
  }

  const safePayload = JSON.stringify({
    type: params.ok ? "BEX_OAUTH_SUCCESS" : "BEX_OAUTH_ERROR",
    email: params.email ?? null,
    error: params.error ?? null,
  }).replace(/</g, "\\u003c");

  const fallbackUrl = targetUrl.pathname + targetUrl.search;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>BEX Mail Hub — Gmail Authorization</title>
  <style>
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; background:#fff; color:#111; }
    .card { text-align:center; padding:32px; max-width:360px; border:1px solid #e5e7eb; border-radius:12px; }
    .dot { width:10px; height:10px; border-radius:999px; display:inline-block; margin-right:8px; background:${params.ok ? "#10b981" : "#FF3B6B"}; }
    p { color:#6b7280; font-size:14px; }
  </style>
</head>
<body>
  <div class="card">
    <h3><span class="dot"></span>${params.ok ? "Mailbox Connected" : "Connection Failed"}</h3>
    <p>${params.ok ? `Successfully connected ${params.email ?? "Gmail"}. Redirecting to Accounts...` : (params.error ?? "Unable to connect Gmail account.")}</p>
  </div>
  <script>
    (function() {
      var payload = ${safePayload};
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(payload, window.location.origin);
        setTimeout(function() { window.close(); }, 350);
      } else {
        window.location.href = ${JSON.stringify(fallbackUrl)};
      }
    })();
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    status: params.ok ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function GET(request: NextRequest) {
  const startedAt = performance.now();
  const origin = request.nextUrl.origin;
  const searchParams = request.nextUrl.searchParams;
  const oauthError = searchParams.get("error");
  const code = searchParams.get("code");
  const stateParam = searchParams.get("state");

  const parsedState = stateParam
    ? verifyState<{ uid: string; ts: number; mode?: string }>(stateParam)
    : null;
  const mode = parsedState?.mode === "redirect" ? "redirect" : "popup";

  if (oauthError) {
    metric("gmail.oauth.callback", 1, { outcome: "denied" });
    return renderOAuthOutcome({
      ok: false,
      error: `Google authorization cancelled (${oauthError}).`,
      mode,
      origin,
    });
  }

  if (!code || !parsedState) {
    metric("gmail.oauth.callback", 1, { outcome: "invalid_state" });
    return renderOAuthOutcome({
      ok: false,
      error: "Invalid or expired OAuth state parameter.",
      mode,
      origin,
    });
  }

  if (Date.now() - Number(parsedState.ts) > 15 * 60 * 1000) {
    return renderOAuthOutcome({
      ok: false,
      error: "OAuth session expired. Please try connecting again.",
      mode,
      origin,
    });
  }

  const session = await getAdminSession();
  if (!session || String(session.user.id) !== String(parsedState.uid)) {
    return renderOAuthOutcome({
      ok: false,
      error: "Admin session mismatch. Please log in again.",
      mode,
      origin,
    });
  }

  try {
    const tokens = await exchangeCodeForTokens(code, origin);
    const accessToken = tokens.access_token!;
    const [userInfo, gmailProfile] = await Promise.all([
      fetchGoogleUserInfo(accessToken),
      fetchGmailProfile(accessToken),
    ]);

    const email = (gmailProfile.emailAddress || userInfo.email).toLowerCase();
    const supabase = getSupabaseAdmin();

    // Robust capacity check: continue with count = 0 if table query fails
    const { count, error: capacityError } = await supabase
      .from("connected_accounts")
      .select("*", { count: "exact", head: true });

    const currentCount = capacityError ? 0 : (count ?? 0);

    const { data: existingAccount } = await supabase
      .from("connected_accounts")
      .select("id, refresh_token")
      .eq("email", email)
      .maybeSingle();

    if (!existingAccount && currentCount >= MAX_CONNECTED_ACCOUNTS) {
      return renderOAuthOutcome({
        ok: false,
        error: `Maximum ${MAX_CONNECTED_ACCOUNTS} mailboxes reached.`,
        mode,
        origin,
      });
    }

    const expiresAt = new Date(
      Date.now() + (tokens.expires_in ?? 3600) * 1000
    ).toISOString();

    const accessTokenEnc = encryptSecret(accessToken);
    const refreshTokenEnc = tokens.refresh_token
      ? encryptSecret(tokens.refresh_token)
      : (existingAccount?.refresh_token as string | null) ?? null;

    const userIdText = session.user.id ? String(session.user.id) : null;

    let savedRow: Record<string, unknown> | null = null;
    let saveError: { message: string } | null = null;

    if (existingAccount?.id) {
      const res = await supabase
        .from("connected_accounts")
        .update({
          user_id: userIdText,
          access_token: accessTokenEnc,
          refresh_token: refreshTokenEnc,
          expires_at: expiresAt,
        })
        .eq("id", existingAccount.id)
        .select("*")
        .single();
      savedRow = res.data as Record<string, unknown> | null;
      saveError = res.error;
    } else {
      const res = await supabase
        .from("connected_accounts")
        .insert({
          email,
          access_token: accessTokenEnc,
          refresh_token: refreshTokenEnc,
          expires_at: expiresAt,
          user_id: userIdText,
          created_at: new Date().toISOString(),
        })
        .select("*")
        .single();
      savedRow = res.data as Record<string, unknown> | null;
      saveError = res.error;
    }

    if (saveError || !savedRow) {
      throw new Error(saveError?.message || "Failed to save connected mailbox");
    }

    // Trigger initial sync without failing OAuth if Gmail sync or email table fails
    try {
      await syncAccountEmails(savedRow as unknown as AccountTokenRow);
    } catch {
      // Non-fatal: user can sync from dashboard/inbox
    }

    metric("gmail.oauth.callback", 1, { outcome: "success" });
    return renderOAuthOutcome({ ok: true, email, mode, origin });
  } catch (err) {
    metric("gmail.oauth.callback", 1, { outcome: "error" });
    return renderOAuthOutcome({
      ok: false,
      error: err instanceof Error ? err.message : "Failed to connect Gmail account",
      mode,
      origin,
    });
  } finally {
    metric("gmail.oauth.callback.duration_ms", performance.now() - startedAt);
  }
}
