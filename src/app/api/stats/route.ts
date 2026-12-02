import { NextResponse } from "next/server";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import {
  mapDbRowToEmailRecord,
  parseLabelField,
  type DbEmailRow,
} from "@/lib/email-mapper";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  try {
    const supabase = getSupabaseAdmin();

    const [
      totalRes,
      inboxRes,
      sentRes,
      unreadRes,
      accountsRes,
      recentEmailsRes,
      emailMetaRes,
    ] = await Promise.all([
      supabase.from("emails").select("id", { count: "exact", head: true }),
      supabase
        .from("emails")
        .select("id", { count: "exact", head: true })
        .ilike("label", "inbox%"),
      supabase
        .from("emails")
        .select("id", { count: "exact", head: true })
        .ilike("label", "sent%"),
      supabase
        .from("emails")
        .select("id", { count: "exact", head: true })
        .eq("is_read", false),
      supabase
        .from("connected_accounts")
        .select("*")
        .order("created_at", { ascending: true }),
      supabase
        .from("emails")
        .select("*")
        .order("received_at", { ascending: false })
        .limit(8),
      supabase.from("emails").select("label, is_read"),
    ]);

    const perMailbox = new Map<
      string,
      { total: number; inbox: number; sent: number; unread: number }
    >();
    for (const row of emailMetaRes.data ?? []) {
      const { type, accountEmail } = parseLabelField(row.label as string | null);
      if (!accountEmail) continue;
      const entry = perMailbox.get(accountEmail) ?? {
        total: 0,
        inbox: 0,
        sent: 0,
        unread: 0,
      };
      entry.total += 1;
      if (type === "inbox") entry.inbox += 1;
      if (type === "sent") entry.sent += 1;
      if (!row.is_read) entry.unread += 1;
      perMailbox.set(accountEmail, entry);
    }

    const mailboxes = (accountsRes.data ?? []).map((raw) => {
      const acc = raw as Record<string, unknown>;
      const email = String(acc.email ?? "").toLowerCase();
      const hasToken = Boolean(acc.access_token || acc.access_token_enc);
      const status =
        acc.status === "connected" || acc.status === "disconnected"
          ? acc.status
          : hasToken
            ? "connected"
            : "disconnected";

      return {
        id: String(acc.id),
        email,
        name: typeof acc.name === "string" ? acc.name : null,
        avatar_url: typeof acc.avatar_url === "string" ? acc.avatar_url : null,
        status,
        last_synced_at:
          typeof acc.last_synced_at === "string" ? acc.last_synced_at : null,
        last_sync_error:
          typeof acc.last_sync_error === "string" ? acc.last_sync_error : null,
        stats: perMailbox.get(email) ?? {
          total: 0,
          inbox: 0,
          sent: 0,
          unread: 0,
        },
      };
    });

    const recentEmails = ((recentEmailsRes.data ?? []) as DbEmailRow[])
      .map(mapDbRowToEmailRecord)
      .map((e) => ({
        id: e.id,
        account_email: e.account_email,
        from_name: e.from_name,
        from_email: e.from_email,
        subject: e.subject,
        date: e.date,
        type: e.type,
        is_read: e.is_read,
        has_attachment: e.has_attachment,
      }));

    return NextResponse.json({
      overview: {
        totalEmails: totalRes.count ?? 0,
        inboxCount: inboxRes.count ?? 0,
        sentCount: sentRes.count ?? 0,
        unreadCount: unreadRes.count ?? 0,
        connectedAccounts: mailboxes.filter((m) => m.status === "connected")
          .length,
        totalAccounts: mailboxes.length,
      },
      mailboxes,
      recentEmails,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load dashboard stats";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
