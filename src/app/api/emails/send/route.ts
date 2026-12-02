import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import {
  sendGmailMessage,
  syncAccountEmails,
  type AccountTokenRow,
} from "@/lib/gmail";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(request: NextRequest) {
  const startedAt = performance.now();
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  try {
    const body = (await request.json()) as {
      accountEmail?: string;
      to?: string;
      cc?: string;
      subject?: string;
      bodyHtml?: string;
      threadId?: string;
    };

    const accountEmail = body.accountEmail?.trim().toLowerCase();
    const to = body.to?.trim();
    const subject = body.subject?.trim();
    const bodyHtml = body.bodyHtml?.trim();

    if (!accountEmail || !to || !subject || !bodyHtml) {
      return NextResponse.json(
        { error: "accountEmail, to, subject, and body are required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: account, error } = await supabase
      .from("connected_accounts")
      .select("*")
      .eq("email", accountEmail)
      .single();

    if (
      error ||
      !account ||
      account.status === "disconnected" ||
      (!account.access_token && !account.access_token_enc)
    ) {
      return NextResponse.json(
        { error: "Selected mailbox is not connected." },
        { status: 400 }
      );
    }

    const sent = await sendGmailMessage(account as AccountTokenRow, {
      to,
      cc: body.cc?.trim() || undefined,
      subject,
      bodyHtml,
      threadId: body.threadId,
    });

    // Best-effort sync so the sent email appears immediately in DB
    try {
      await syncAccountEmails(account as AccountTokenRow);
    } catch {
      // Non-fatal
    }

    metric("mail.send", 1, { outcome: "success" });
    return NextResponse.json({ ok: true, id: sent.id, threadId: sent.threadId });
  } catch (err) {
    metric("mail.send", 1, { outcome: "error" });
    const message =
      err instanceof Error ? err.message : "Failed to send message";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    metric("mail.send.duration_ms", performance.now() - startedAt);
  }
}
