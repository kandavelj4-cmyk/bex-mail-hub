import { NextResponse } from "next/server";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import { parseLabelField } from "@/lib/email-mapper";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { ConnectedAccountWithStats } from "@/lib/types";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: accounts, error } = await supabase
      .from("connected_accounts")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ accounts: [] });
    }

    const { data: emailMeta } = await supabase
      .from("emails")
      .select("label, is_read");

    const counts = new Map<string, { total: number; unread: number }>();
    for (const row of emailMeta ?? []) {
      const { accountEmail } = parseLabelField(row.label as string | null);
      if (!accountEmail) continue;
      const entry = counts.get(accountEmail) ?? { total: 0, unread: 0 };
      entry.total += 1;
      if (!row.is_read) {
        entry.unread += 1;
      }
      counts.set(accountEmail, entry);
    }

    const enriched: ConnectedAccountWithStats[] = (accounts ?? []).map((row) => {
      const rec = row as Record<string, unknown>;
      const hasToken = Boolean(rec.access_token || rec.access_token_enc);
      const status =
        rec.status === "connected" || rec.status === "disconnected"
          ? rec.status
          : hasToken
            ? "connected"
            : "disconnected";
      const email = String(rec.email ?? "").toLowerCase();
      const stat = counts.get(email) ?? { total: 0, unread: 0 };

      return {
        id: String(rec.id),
        email,
        name:
          typeof rec.name === "string" && rec.name
            ? rec.name
            : email.split("@")[0] || email,
        avatar_url:
          typeof rec.avatar_url === "string" ? rec.avatar_url : null,
        status,
        history_id:
          typeof rec.history_id === "string" ? rec.history_id : null,
        last_synced_at:
          typeof rec.last_synced_at === "string" ? rec.last_synced_at : null,
        last_sync_error:
          typeof rec.last_sync_error === "string" ? rec.last_sync_error : null,
        created_at: String(rec.created_at ?? new Date().toISOString()),
        total_emails: stat.total,
        unread_emails: stat.unread,
      };
    });

    return NextResponse.json({ accounts: enriched });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch accounts";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
