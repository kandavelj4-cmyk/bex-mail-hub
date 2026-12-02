import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import { getOptionalEnv } from "@/lib/env";
import { syncAccountEmails, type AccountTokenRow } from "@/lib/gmail";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { AccountSyncStatus } from "@/lib/types";

async function isAuthorizedForSync(request: NextRequest): Promise<boolean> {
  const cronSecret = getOptionalEnv("CRON_SECRET");
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const session = await getAdminSession();
  return Boolean(session);
}

async function runSync(request: NextRequest) {
  const startedAt = performance.now();

  if (!(await isAuthorizedForSync(request))) {
    return unauthorizedJson();
  }

  try {
    const body =
      request.method === "POST"
        ? ((await request.json().catch(() => ({}))) as { accountEmail?: string })
        : {};

    const targetEmail =
      body.accountEmail ||
      request.nextUrl.searchParams.get("accountEmail") ||
      undefined;

    const supabase = getSupabaseAdmin();
    let query = supabase.from("connected_accounts").select("*");

    if (targetEmail) {
      query = query.eq("email", targetEmail.toLowerCase());
    }

    const { data: accounts, error } = await query;

    if (error) {
      metric("mail.sync", 1, { outcome: "db_error" });
      return NextResponse.json(
        {
          ok: false,
          partialFailure: true,
          synced: 0,
          totalSynced: 0,
          accounts: [],
          error: `${error.code ?? "DB"}: ${error.message}`,
          syncedAt: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    const activeAccounts = ((accounts ?? []) as AccountTokenRow[]).filter(
      (acc) =>
        acc.status !== "disconnected" &&
        Boolean(acc.access_token || acc.access_token_enc)
    );

    if (activeAccounts.length === 0) {
      metric("mail.sync", 1, { outcome: "no_accounts" });
      return NextResponse.json({
        ok: true,
        partialFailure: false,
        synced: 0,
        totalSynced: 0,
        accounts: [],
        syncedAt: new Date().toISOString(),
      });
    }

    const settled = await Promise.allSettled(
      activeAccounts.map((acc) => syncAccountEmails(acc))
    );

    const results: AccountSyncStatus[] = [];
    let totalSynced = 0;
    let failureCount = 0;
    const errorMessages: string[] = [];

    for (let i = 0; i < settled.length; i += 1) {
      const account = activeAccounts[i];
      const item = settled[i];

      if (item.status === "fulfilled") {
        totalSynced += item.value.syncedCount;
        results.push({
          email: account.email,
          status: "success",
          syncedCount: item.value.syncedCount,
        });
      } else {
        failureCount += 1;
        const message =
          item.reason instanceof Error
            ? item.reason.message
            : "Unknown Gmail sync error";
        errorMessages.push(`${account.email}: ${message}`);

        results.push({
          email: account.email,
          status: "failed",
          syncedCount: 0,
          error: message,
        });
      }
    }

    const partialFailure = failureCount > 0;
    metric("mail.sync", 1, {
      outcome: partialFailure ? "partial_failure" : "success",
    });
    metric("mail.sync.messages", totalSynced, {
      outcome: partialFailure ? "partial_failure" : "success",
    });

    return NextResponse.json({
      ok: failureCount < activeAccounts.length,
      partialFailure,
      synced: totalSynced,
      totalSynced,
      accounts: results,
      ...(errorMessages.length > 0 ? { error: errorMessages.join(" | ") } : {}),
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    metric("mail.sync", 1, { outcome: "error" });
    return NextResponse.json(
      {
        ok: false,
        partialFailure: true,
        synced: 0,
        totalSynced: 0,
        accounts: [],
        error: err instanceof Error ? err.message : "Sync failed",
        syncedAt: new Date().toISOString(),
      },
      { status: 500 }
    );
  } finally {
    metric("mail.sync.duration_ms", performance.now() - startedAt);
  }
}

export async function POST(request: NextRequest) {
  return runSync(request);
}

export async function GET(request: NextRequest) {
  return runSync(request);
}
