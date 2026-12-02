"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Inbox,
  Link2,
  Mail,
  Paperclip,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import { useMailHub } from "@/components/MailHubProvider";

interface StatsResponse {
  overview: {
    totalEmails: number;
    inboxCount: number;
    sentCount: number;
    unreadCount: number;
    connectedAccounts: number;
    totalAccounts: number;
  };
  mailboxes: Array<{
    id: string;
    email: string;
    name: string | null;
    avatar_url: string | null;
    status: "connected" | "disconnected";
    last_synced_at: string | null;
    last_sync_error: string | null;
    stats: {
      total: number;
      inbox: number;
      sent: number;
      unread: number;
    };
  }>;
  recentEmails: Array<{
    id: string;
    account_email: string;
    from_name: string | null;
    from_email: string | null;
    subject: string | null;
    date: string;
    type: "inbox" | "sent";
    is_read: boolean;
    has_attachment: boolean;
  }>;
}

export default function DashboardPage() {
  const { syncVersion, triggerSync, isSyncing, addToast } = useMailHub();
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/stats", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("Failed to load dashboard overview");
        }
        return (await res.json()) as StatsResponse;
      })
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {
        if (!cancelled) addToast("Failed to load dashboard overview", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [addToast, syncVersion]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="h-8 w-52 animate-pulse rounded-lg bg-neutral-100" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-neutral-200 bg-neutral-50"
            />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-xl border border-neutral-200 bg-neutral-50" />
          <div className="h-72 animate-pulse rounded-xl border border-neutral-200 bg-neutral-50" />
        </div>
      </div>
    );
  }

  const overview = stats?.overview ?? {
    totalEmails: 0,
    inboxCount: 0,
    sentCount: 0,
    unreadCount: 0,
    connectedAccounts: 0,
    totalAccounts: 0,
  };

  const kpis = [
    {
      label: "Total Archived Mails",
      value: overview.totalEmails,
      icon: Mail,
      sub: "Permanent DB store",
    },
    {
      label: "Inbox Received",
      value: overview.inboxCount,
      icon: Inbox,
      sub: `${overview.unreadCount} unread`,
    },
    {
      label: "Sent Messages",
      value: overview.sentCount,
      icon: Send,
      sub: "Across all mailboxes",
    },
    {
      label: "Connected Mailboxes",
      value: `${overview.connectedAccounts} / 10`,
      icon: Link2,
      sub: "Active Gmail OAuth sync",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0A0A0A]">
            Dashboard Overview
          </h1>
          <p className="mt-0.5 text-[13px] text-neutral-500">
            Real-time health and volume across all BEX Mail Hub mailboxes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void triggerSync(false)}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#FF3B6B] ${
                isSyncing ? "animate-spin" : ""
              }`}
            />
            {isSyncing ? "Syncing..." : "Sync All Mailboxes"}
          </button>
          <Link
            href="/admin/accounts"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF3B6B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E62E5C]"
          >
            Manage Accounts
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-neutral-200 bg-white p-5 transition hover:border-neutral-300"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-500">
                  {kpi.label}
                </span>
                <Icon className="h-4 w-4 text-[#FF3B6B]" />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-[#0A0A0A]">
                {kpi.value}
              </p>
              <p className="mt-1 text-[11px] text-neutral-400">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Empty State if zero accounts and zero emails */}
      {overview.totalAccounts === 0 && overview.totalEmails === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/40 px-6 py-16 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#FF3B6B]/10 text-[#FF3B6B]">
            <Sparkles className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[#0A0A0A]">
            No mails yet, Connect a Mailbox
          </h2>
          <p className="mt-1 max-w-md text-xs text-neutral-500">
            Link up to 10 Gmail accounts with Google OAuth to start syncing inbox and sent messages into your permanent BEX Mail Hub database.
          </p>
          <Link
            href="/admin/accounts"
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#FF3B6B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E62E5C]"
          >
            Add Mail ID
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Mailbox Breakdown */}
          <div className="rounded-xl border border-neutral-200 bg-white">
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                Mailboxes ({stats?.mailboxes.length ?? 0}/10)
              </h2>
              <Link
                href="/admin/accounts"
                className="text-xs font-medium text-[#FF3B6B] hover:underline"
              >
                View all
              </Link>
            </div>

            <div className="divide-y divide-neutral-100">
              {(stats?.mailboxes ?? []).map((mb) => (
                <div
                  key={mb.id}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        mb.status === "connected"
                          ? "bg-emerald-500"
                          : "bg-neutral-300"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-neutral-900">
                        {mb.email}
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        {mb.status === "connected" ? "Connected" : "Disconnected"}
                        {mb.last_synced_at
                          ? ` • Synced ${new Date(
                              mb.last_synced_at
                            ).toLocaleTimeString("en-US", {
                              hour: "numeric",
                              minute: "2-digit",
                            })}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs">
                    <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-medium text-neutral-700">
                      {mb.stats.total} mails
                    </span>
                    {mb.stats.unread > 0 ? (
                      <span className="rounded-md bg-[#FF3B6B]/10 px-2 py-0.5 font-semibold text-[#D92654]">
                        {mb.stats.unread} unread
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="rounded-xl border border-neutral-200 bg-white">
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                Recent Messages
              </h2>
              <Link
                href="/admin/inbox"
                className="text-xs font-medium text-[#FF3B6B] hover:underline"
              >
                Open All Mails
              </Link>
            </div>

            {stats?.recentEmails.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-400">
                No mails yet, Connect a Mailbox
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {(stats?.recentEmails ?? []).map((mail) => (
                  <Link
                    key={mail.id}
                    href={`/admin/inbox?mailId=${mail.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 transition hover:bg-neutral-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {!mail.is_read ? (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF3B6B]" />
                        ) : null}
                        <p className="truncate text-[13px] font-medium text-neutral-900">
                          {mail.subject || "(No Subject)"}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                        {mail.from_name || mail.from_email || "Unknown"} •{" "}
                        {mail.account_email}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-neutral-400">
                      {mail.has_attachment ? (
                        <Paperclip className="h-3 w-3" />
                      ) : null}
                      <span>
                        {new Date(mail.date).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
