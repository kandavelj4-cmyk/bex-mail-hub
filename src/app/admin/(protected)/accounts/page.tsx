"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useMailHub } from "@/components/MailHubProvider";

const MAX_MAILBOXES = 10;

function AccountsContent() {
  const searchParams = useSearchParams();
  const { accounts, accountsLoading, refreshAccounts, triggerSync, addToast } =
    useMailHub();

  const [connecting, setConnecting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [syncingAccount, setSyncingAccount] = useState<string | null>(null);

  const connectedCount = accounts.filter((a) => a.status === "connected").length;

  // Handle redirect fallback query params
  useEffect(() => {
    const connectedEmail = searchParams.get("connected");
    const oauthError = searchParams.get("error");
    if (connectedEmail) {
      addToast(`Connected ${connectedEmail}`, "success");
      void refreshAccounts();
    } else if (oauthError) {
      addToast(oauthError, "error");
    }
  }, [searchParams, addToast, refreshAccounts]);

  // Listen for OAuth popup postMessage
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as {
        type?: string;
        email?: string;
        error?: string;
      };

      if (data?.type === "BEX_OAUTH_SUCCESS") {
        setConnecting(false);
        addToast(
          `Connected ${data.email ?? "Gmail account"} successfully`,
          "success"
        );
        void refreshAccounts();
      } else if (data?.type === "BEX_OAUTH_ERROR") {
        setConnecting(false);
        addToast(data.error || "Gmail connection failed", "error");
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [addToast, refreshAccounts]);

  function handleAddMailbox(reconnect = false) {
    if (!reconnect && connectedCount >= MAX_MAILBOXES) {
      addToast(
        `Maximum of ${MAX_MAILBOXES} connected accounts reached.`,
        "error"
      );
      return;
    }

    setConnecting(true);
    const url = `/api/auth/google?mode=popup${reconnect ? "&reconnect=1" : ""}`;
    const popup = window.open(
      url,
      "bex_gmail_oauth",
      "width=540,height=680,scrollbars=yes,resizable=yes"
    );

    if (!popup) {
      // Fallback to full OAuth redirect if popup blocked
      window.location.assign(
        `${window.location.origin}/api/auth/google?mode=redirect${
          reconnect ? "&reconnect=1" : ""
        }`
      );
      return;
    }

    const timer = setInterval(() => {
      if (popup.closed) {
        clearInterval(timer);
        setConnecting(false);
      }
    }, 500);
  }

  async function handleRemoveAccount(id: string) {
    setRemovingId(id);
    try {
      const res = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        addToast(data.error || "Failed to disconnect mailbox", "error");
        return;
      }
      addToast(
        "Mailbox disconnected. Existing emails remain safely stored.",
        "success"
      );
      setConfirmRemoveId(null);
      await refreshAccounts();
    } catch {
      addToast("Failed to disconnect mailbox", "error");
    } finally {
      setRemovingId(null);
    }
  }

  async function handleSyncSingle(email: string) {
    setSyncingAccount(email);
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountEmail: email }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        partialFailure?: boolean;
        totalSynced?: number;
      };
      if (!res.ok || data.partialFailure) {
        addToast("Sync failed, retrying", "error");
      } else {
        addToast(
          data.totalSynced
            ? `Synced ${data.totalSynced} new messages for ${email}`
            : `${email} is up to date`,
          "success"
        );
      }
      await refreshAccounts();
    } catch {
      addToast("Sync failed, retrying", "error");
    } finally {
      setSyncingAccount(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0A0A0A]">
            Connected Accounts
          </h1>
          <p className="mt-0.5 text-[13px] text-neutral-500">
            Connect up to 10 Gmail accounts via OAuth. Stored emails remain archived even after disconnecting.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700">
            {connectedCount} / {MAX_MAILBOXES} Connected
          </div>
          <button
            type="button"
            onClick={() => handleAddMailbox(false)}
            disabled={connecting || connectedCount >= MAX_MAILBOXES}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF3B6B] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#E62E5C] disabled:opacity-50"
          >
            {connecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {connecting ? "Authorizing..." : "Add Mail ID"}
          </button>
        </div>
      </div>

      {/* Security Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-neutral-200 bg-neutral-50/60 px-4 py-3 text-xs text-neutral-600">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B6B]" />
        <p>
          OAuth tokens (<code className="font-mono text-[11px]">gmail.readonly</code> &amp;{" "}
          <code className="font-mono text-[11px]">gmail.send</code>) are exchanged server-side and encrypted with AES-256-GCM before storage in Supabase.
        </p>
      </div>

      {/* Accounts List */}
      {accountsLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-xl border border-neutral-200 bg-neutral-50"
            />
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white px-6 py-16 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
            <Mail className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[#0A0A0A]">
            No mails yet, Connect a Mailbox
          </h2>
          <p className="mt-1 max-w-sm text-xs text-neutral-500">
            Click &ldquo;Add Mail ID&rdquo; to authorize your first Gmail account in the Google OAuth popup.
          </p>
          <button
            type="button"
            onClick={() => handleAddMailbox(false)}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#FF3B6B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E62E5C]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Mail ID
          </button>
        </div>
      ) : (
        <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
          {accounts.map((acc) => {
            const isConnected = acc.status === "connected";
            const initial = (acc.name || acc.email).charAt(0).toUpperCase();

            return (
              <div
                key={acc.id}
                className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  {acc.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={acc.avatar_url}
                      alt={acc.name || acc.email}
                      className="h-10 w-10 shrink-0 rounded-full border border-neutral-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-sm font-semibold text-white">
                      {initial}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[#0A0A0A]">
                        {acc.name || acc.email}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          isConnected
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-neutral-100 text-neutral-500"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isConnected ? "bg-emerald-500" : "bg-neutral-400"
                          }`}
                        />
                        {isConnected ? "Connected" : "Disconnected"}
                      </span>
                    </div>

                    <p className="truncate text-xs text-neutral-500">
                      {acc.email}
                    </p>

                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-neutral-400">
                      <span>{acc.total_emails} archived mails</span>
                      <span>•</span>
                      <span>
                        {acc.last_synced_at
                          ? `Last synced ${new Date(
                              acc.last_synced_at
                            ).toLocaleString()}`
                          : "Never synced"}
                      </span>
                    </div>

                    {acc.last_sync_error ? (
                      <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-[#FF3B6B]/10 px-2 py-0.5 text-[11px] font-medium text-[#D92654]">
                        <AlertTriangle className="h-3 w-3" />
                        {acc.last_sync_error}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {isConnected ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleSyncSingle(acc.email)}
                        disabled={syncingAccount === acc.email}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            syncingAccount === acc.email ? "animate-spin" : ""
                          }`}
                        />
                        Sync
                      </button>

                      {confirmRemoveId === acc.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleRemoveAccount(acc.id)}
                            disabled={removingId === acc.id}
                            className="rounded-lg bg-[#FF3B6B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E62E5C] disabled:opacity-50"
                          >
                            {removingId === acc.id
                              ? "Removing..."
                              : "Confirm Remove"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-600 hover:bg-neutral-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(acc.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:border-[#FF3B6B]/40 hover:text-[#FF3B6B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAddMailbox(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-900 bg-[#0A0A0A] px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#FF3B6B]" />
                      Reconnect
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {accounts.length > 0 ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void triggerSync(false)}
            className="text-xs font-medium text-neutral-500 hover:text-neutral-900"
          >
            Run full sync across all connected accounts →
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function AccountsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl space-y-4 p-6">
          <div className="h-8 w-48 animate-pulse rounded bg-neutral-100" />
          <div className="h-44 animate-pulse rounded-xl bg-neutral-50" />
        </div>
      }
    >
      <AccountsContent />
    </Suspense>
  );
}
