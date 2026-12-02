import { NextRequest, NextResponse } from "next/server";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import { mapDbRowToEmailRecord, type DbEmailRow } from "@/lib/email-mapper";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  try {
    const sp = request.nextUrl.searchParams;
    const folder = sp.get("folder") || "all";
    const accountsParam = sp.get("accounts") || sp.get("account") || "";
    const searchRaw = sp.get("search") || "";
    const fromDate = sp.get("fromDate") || "";
    const toDate = sp.get("toDate") || "";
    const limit = Math.min(Math.max(Number(sp.get("limit")) || 50, 1), 100);
    const offset = Math.max(Number(sp.get("offset")) || 0, 0);

    const accountList = accountsParam
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("emails")
      .select("*", { count: "exact" })
      .order("received_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (accountList.length > 0) {
      const accountOr = accountList.map((acc) => `label.ilike.%|${acc}`).join(",");
      query = query.or(accountOr);
    }

    if (folder === "inbox") {
      query = query.ilike("label", "inbox%");
    } else if (folder === "sent") {
      query = query.ilike("label", "sent%");
    } else if (folder === "unread") {
      query = query.eq("is_read", false);
    }

    const sanitizedSearch = searchRaw.replace(/[,()]/g, " ").trim();
    if (sanitizedSearch) {
      const pattern = `%${sanitizedSearch}%`;
      query = query.or(
        `sender_name.ilike.${pattern},sender_email.ilike.${pattern},subject.ilike.${pattern},body.ilike.${pattern},snippet.ilike.${pattern}`
      );
    }

    if (fromDate) {
      const start = new Date(`${fromDate}T00:00:00.000Z`);
      if (!Number.isNaN(start.getTime())) {
        query = query.gte("received_at", start.toISOString());
      }
    }

    if (toDate) {
      const end = new Date(`${toDate}T23:59:59.999Z`);
      if (!Number.isNaN(end.getTime())) {
        query = query.lte("received_at", end.toISOString());
      }
    }

    const { data: rows, count, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const emails = ((rows ?? []) as DbEmailRow[]).map(mapDbRowToEmailRecord);

    // Folder counts scoped by selected mailboxes
    const buildCountQuery = () => {
      let q = supabase
        .from("emails")
        .select("id", { count: "exact", head: true });
      if (accountList.length > 0) {
        const accountOr = accountList
          .map((acc) => `label.ilike.%|${acc}`)
          .join(",");
        q = q.or(accountOr);
      }
      return q;
    };

    const [allRes, inboxRes, sentRes, unreadRes] = await Promise.all([
      buildCountQuery(),
      buildCountQuery().ilike("label", "inbox%"),
      buildCountQuery().ilike("label", "sent%"),
      buildCountQuery().eq("is_read", false),
    ]);

    const totalCount = count ?? 0;

    return NextResponse.json({
      emails,
      totalCount,
      hasMore: offset + emails.length < totalCount,
      counts: {
        all: allRes.count ?? 0,
        inbox: inboxRes.count ?? 0,
        sent: sentRes.count ?? 0,
        unread: unreadRes.count ?? 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load emails";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
