"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Clock, Database, Shield, XCircle } from "lucide-react";
import { useMailHub } from "@/components/MailHubProvider";

interface HealthResponse {
  checks: {
    supabaseUrl: boolean;
    supabaseServiceKey: boolean;
    googleClientId: boolean;
    googleClientSecret: boolean;
    googleRedirectUri: boolean;
  };
  redirectUri: string | null;
}

export default function SettingsPage() {
  const { user, lastSyncedAt, accounts } = useMailHub();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthResponse | null) => {
        if (data) setHealth(data);
      })
      .finally(() => setLoading(false));
  }, []);

  const envRows = health
    ? [
        { label: "NEXT_PUBLIC_SUPABASE_URL", ok: health.checks.supabaseUrl },
        { label: "SUPABASE_SERVICE_KEY", ok: health.checks.supabaseServiceKey },
        { label: "GOOGLE_CLIENT_ID", ok: health.checks.googleClientId },
        { label: "GOOGLE_CLIENT_SECRET", ok: health.checks.googleClientSecret },
        { label: "GOOGLE_REDIRECT_URI", ok: health.checks.googleRedirectUri },
      ]
    : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0A0A0A]">
          Settings
        </h1>
        <p className="mt-0.5 text-[13px] text-neutral-500">
          Admin session, sync schedule, and environment status.
        </p>
      </div>

      {/* Admin Identity */}
      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0A0A0A]">
          <Shield className="h-4 w-4 text-[#FF3B6B]" />
          Admin Account
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Admin Name
            </p>
            <p className="mt-1 text-sm font-medium text-neutral-900">
              {user.name}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Admin Email
            </p>
            <p className="mt-1 text-sm font-medium text-neutral-900">
              {user.email}
            </p>
          </div>
        </div>
      </div>

      {/* Sync & Retention */}
      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0A0A0A]">
          <Clock className="h-4 w-4 text-[#FF3B6B]" />
          Background Sync &amp; Permanent Retention
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3 text-xs">
          <div className="rounded-lg border border-neutral-100 bg-neutral-50/70 p-3.5">
            <p className="text-neutral-500">Sync Interval</p>
            <p className="mt-1 text-sm font-semibold text-neutral-900">
              Every 5 minutes
            </p>
          </div>
          <div className="rounded-lg border border-neutral-100 bg-neutral-50/70 p-3.5">
            <p className="text-neutral-500">Active Mailboxes</p>
            <p className="mt-1 text-sm font-semibold text-neutral-900">
              {accounts.filter((a) => a.status === "connected").length} / 10
            </p>
          </div>
          <div className="rounded-lg border border-neutral-100 bg-neutral-50/70 p-3.5">
            <p className="text-neutral-500">Last Client Sync</p>
            <p className="mt-1 text-sm font-semibold text-neutral-900">
              {lastSyncedAt
                ? new Date(lastSyncedAt).toLocaleTimeString()
                : "Pending"}
            </p>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-neutral-500">
          <Database className="h-3.5 w-3.5 text-neutral-400" />
          Permanent Store enabled: Emails deleted in Gmail or from disconnected mailboxes stay archived in Supabase.
        </p>
      </div>

      {/* Environment Check */}
      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-[#0A0A0A]">
          Environment Configuration
        </h2>
        <p className="mt-0.5 text-xs text-neutral-500">
          Verifies required server variables without exposing secret values.
        </p>

        {loading ? (
          <div className="mt-4 space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-9 animate-pulse rounded-lg bg-neutral-100"
              />
            ))}
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {envRows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-lg border border-neutral-100 px-3.5 py-2.5 text-xs"
              >
                <code className="font-mono text-neutral-800">{row.label}</code>
                {row.ok ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-medium text-[#FF3B6B]">
                    <XCircle className="h-3.5 w-3.5" />
                    Missing
                  </span>
                )}
              </div>
            ))}

            {health?.redirectUri ? (
              <div className="mt-3 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">
                <span className="font-medium text-neutral-800">
                  Google OAuth Redirect URI:{" "}
                </span>
                <code className="font-mono text-[11px]">
                  {health.redirectUri}
                </code>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
