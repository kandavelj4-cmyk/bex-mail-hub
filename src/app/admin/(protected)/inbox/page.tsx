"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Calendar,
  CheckSquare,
  FileDown,
  FileSpreadsheet,
  Inbox,
  Mail,
  MailOpen,
  Paperclip,
  PenSquare,
  Send,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { ComposeModal } from "@/components/ComposeModal";
import { EmailDetailPane } from "@/components/EmailDetailPane";
import { useMailHub } from "@/components/MailHubProvider";
import {
  downloadEmailsAsExcel,
  downloadMultipleEmailsAsPdf,
} from "@/lib/export";
import type { EmailRecord } from "@/lib/types";

type FolderType = "all" | "inbox" | "sent" | "unread";

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function InboxWorkspace() {
  const searchParams = useSearchParams();
  const initialMailId = searchParams.get("mailId");

  const {
    accounts,
    selectedMailbox,
    setSelectedMailbox,
    globalSearch,
    setGlobalSearch,
    syncVersion,
    addToast,
  } = useMailHub();

  const [folder, setFolder] = useState<FolderType>("all");
  const [checkedAccounts, setCheckedAccounts] = useState<string[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState(globalSearch);

  const [emails, setEmails] = useState<EmailRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [counts, setCounts] = useState({
    all: 0,
    inbox: 0,
    sent: 0,
    unread: 0,
  });

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeEmail, setActiveEmail] = useState<EmailRecord | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<EmailRecord | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(globalSearch), 260);
    return () => clearTimeout(t);
  }, [globalSearch]);

  // Effective account filter combines checkboxes OR top bar dropdown
  const activeAccountFilter = useMemo(() => {
    if (checkedAccounts.length > 0) {
      return checkedAccounts.join(",");
    }
    if (selectedMailbox && selectedMailbox !== "all") {
      return selectedMailbox;
    }
    return "";
  }, [checkedAccounts, selectedMailbox]);

  const fetchEmails = useCallback(
    async (offset = 0, append = false) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      try {
        const params = new URLSearchParams({
          folder,
          limit: "50",
          offset: String(offset),
        });
        if (activeAccountFilter) params.set("accounts", activeAccountFilter);
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (fromDate) params.set("fromDate", fromDate);
        if (toDate) params.set("toDate", toDate);

        const res = await fetch(`/api/emails?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          emails?: EmailRecord[];
          totalCount?: number;
          hasMore?: boolean;
          counts?: { all: number; inbox: number; sent: number; unread: number };
          error?: string;
        };

        if (!res.ok) {
          addToast(data.error || "Failed to load emails", "error");
          return;
        }

        const nextList = data.emails ?? [];
        setEmails((prev) => (append ? [...prev, ...nextList] : nextList));
        setTotalCount(data.totalCount ?? 0);
        setHasMore(Boolean(data.hasMore));
        if (data.counts) {
          setCounts(data.counts);
        }
      } catch {
        addToast("Failed to load cached emails", "error");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [activeAccountFilter, addToast, debouncedSearch, folder, fromDate, toDate]
  );

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      folder,
      limit: "50",
      offset: "0",
    });
    if (activeAccountFilter) params.set("accounts", activeAccountFilter);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);

    fetch(`/api/emails?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as {
          emails?: EmailRecord[];
          totalCount?: number;
          hasMore?: boolean;
          counts?: { all: number; inbox: number; sent: number; unread: number };
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Failed to load emails");
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setEmails(data.emails ?? []);
        setTotalCount(data.totalCount ?? 0);
        setHasMore(Boolean(data.hasMore));
        if (data.counts) {
          setCounts(data.counts);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast(
            err instanceof Error ? err.message : "Failed to load cached emails",
            "error"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeAccountFilter, addToast, debouncedSearch, folder, fromDate, toDate, syncVersion]);

  // Open deep-linked email if ?mailId= is present
  useEffect(() => {
    if (!initialMailId) return;
    let cancelled = false;
    fetch(`/api/emails/${encodeURIComponent(initialMailId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { email?: EmailRecord } | null) => {
        if (!cancelled && d?.email) {
          setActiveEmail(d.email);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initialMailId]);

  function toggleAccountCheckbox(email: string) {
    setCheckedAccounts((prev) =>
      prev.includes(email) ? prev.filter((item) => item !== email) : [...prev, email]
    );
  }

  function toggleRowSelect(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAllVisible() {
    if (selectedIds.size === emails.length && emails.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(emails.map((e) => e.id)));
    }
  }

  async function handleToggleRead(email: EmailRecord) {
    const nextRead = !email.is_read;
    try {
      const res = await fetch(`/api/emails/${email.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_read: nextRead }),
      });
      if (!res.ok) {
        addToast("Failed to update read status", "error");
        return;
      }

      setEmails((prev) =>
        prev.map((item) =>
          item.id === email.id ? { ...item, is_read: nextRead } : item
        )
      );
      if (activeEmail?.id === email.id) {
        setActiveEmail({ ...activeEmail, is_read: nextRead });
      }
      setCounts((prev) => ({
        ...prev,
        unread: Math.max(0, prev.unread + (nextRead ? -1 : 1)),
      }));
    } catch {
      addToast("Failed to update read status", "error");
    }
  }

  async function handleOpenEmail(email: EmailRecord) {
    setActiveEmail(email);
    if (!email.is_read) {
      await handleToggleRead(email);
    }
  }

  const selectedEmailsList = useMemo(
    () => emails.filter((e) => selectedIds.has(e.id)),
    [emails, selectedIds]
  );

  async function handleBatchExcel() {
    if (selectedEmailsList.length === 0) return;
    setExportingExcel(true);
    try {
      await downloadEmailsAsExcel(selectedEmailsList);
      addToast(
        `Exported ${selectedEmailsList.length} mail${
          selectedEmailsList.length === 1 ? "" : "s"
        } to Excel`,
        "success"
      );
    } catch {
      addToast("Excel export failed", "error");
    } finally {
      setExportingExcel(false);
    }
  }

  function handleBatchPdf() {
    if (selectedEmailsList.length === 0) return;
    downloadMultipleEmailsAsPdf(selectedEmailsList);
    addToast(
      `Exported ${selectedEmailsList.length} mail${
        selectedEmailsList.length === 1 ? "" : "s"
      } to PDF`,
      "success"
    );
  }

  const hasActiveFilters = Boolean(
    activeAccountFilter || debouncedSearch.trim() || fromDate || toDate || folder !== "all"
  );

  function clearAllFilters() {
    setFolder("all");
    setCheckedAccounts([]);
    setSelectedMailbox("all");
    setGlobalSearch("");
    setFromDate("");
    setToDate("");
  }

  const folderItems: Array<{
    key: FolderType;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: "all", label: "All Mails", count: counts.all, icon: Mail },
    { key: "inbox", label: "Inbox", count: counts.inbox, icon: Inbox },
    { key: "sent", label: "Sent", count: counts.sent, icon: Send },
    { key: "unread", label: "Unread", count: counts.unread, icon: Sparkles },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-white lg:flex-row">
      {/* Left Folder & Mailbox Checkboxes Filter Column */}
      <aside className="shrink-0 border-b border-neutral-200 bg-neutral-50/40 p-4 lg:w-64 lg:border-b-0 lg:border-r lg:overflow-y-auto">
        <button
          type="button"
          onClick={() => {
            setReplyTarget(null);
            setComposeOpen(true);
          }}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF3B6B] px-3.5 py-2.5 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#E62E5C]"
        >
          <PenSquare className="h-4 w-4" />
          Compose Mail
        </button>

        {/* Folders */}
        <div className="mb-5">
          <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            Folders
          </p>
          <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
            {folderItems.map((item) => {
              const Icon = item.icon;
              const active = folder === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFolder(item.key)}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                    active
                      ? "bg-white text-[#0A0A0A] shadow-xs ring-1 ring-neutral-200"
                      : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        active ? "text-[#FF3B6B]" : "text-neutral-400"
                      }`}
                    />
                    {item.label}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                      active
                        ? "bg-[#FF3B6B]/10 text-[#D92654] font-semibold"
                        : "text-neutral-400"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Account Checkboxes Filter (up to 10 accounts) */}
        <div>
          <div className="mb-2 flex items-center justify-between px-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Filter by Account
            </p>
            {checkedAccounts.length > 0 ? (
              <button
                type="button"
                onClick={() => setCheckedAccounts([])}
                className="text-[11px] font-medium text-[#FF3B6B] hover:underline"
              >
                Clear
              </button>
            ) : null}
          </div>

          {accounts.length === 0 ? (
            <p className="px-2 text-xs text-neutral-400">
              No mailboxes connected yet.
            </p>
          ) : (
            <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
              {accounts.slice(0, 10).map((acc) => {
                const checked = checkedAccounts.includes(acc.email);
                return (
                  <label
                    key={acc.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-neutral-700 transition hover:bg-neutral-100"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAccountCheckbox(acc.email)}
                      className="h-3.5 w-3.5 rounded border-neutral-300 accent-[#FF3B6B]"
                    />
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        acc.status === "connected"
                          ? "bg-emerald-500"
                          : "bg-neutral-300"
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate">{acc.email}</span>
                    {acc.unread_emails > 0 ? (
                      <span className="text-[10px] font-semibold text-neutral-400">
                        {acc.unread_emails}
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Main Mail List + Detail Split Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Filters Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-white px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              title="Select all loaded mails"
            >
              {selectedIds.size > 0 && selectedIds.size === emails.length ? (
                <CheckSquare className="h-3.5 w-3.5 text-[#FF3B6B]" />
              ) : (
                <Square className="h-3.5 w-3.5 text-neutral-400" />
              )}
              <span>Select</span>
            </button>

            {/* Mobile/Quick Mailbox Filter Dropdown */}
            <select
              value={selectedMailbox}
              onChange={(e) => {
                setSelectedMailbox(e.target.value);
                setCheckedAccounts([]);
              }}
              aria-label="Filter mailbox dropdown"
              className="h-8 rounded-md border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 focus:border-[#FF3B6B] focus:outline-none"
            >
              <option value="all">All Mailboxes</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.email}>
                  {acc.email}
                </option>
              ))}
            </select>

            {/* Date Range Pickers */}
            <div className="flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs">
              <Calendar className="h-3.5 w-3.5 text-neutral-400" />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
                className="bg-transparent text-xs text-neutral-700 focus:outline-none"
              />
              <span className="text-neutral-300">–</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
                className="bg-transparent text-xs text-neutral-700 focus:outline-none"
              />
            </div>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#FF3B6B] hover:bg-[#FF3B6B]/5"
              >
                <X className="h-3 w-3" />
                Reset
              </button>
            ) : null}
          </div>

          {/* Batch Selection Export Actions */}
          {selectedIds.size > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-neutral-800">
                {selectedIds.size} selected
              </span>
              <button
                type="button"
                onClick={handleBatchPdf}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#FF3B6B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#E62E5C]"
              >
                <FileDown className="h-3.5 w-3.5" />
                Download Selected as PDF
              </button>
              <button
                type="button"
                onClick={handleBatchExcel}
                disabled={exportingExcel}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0A0A0A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                {exportingExcel ? "Exporting..." : "Excel (.xlsx)"}
              </button>
            </div>
          ) : (
            <span className="text-xs text-neutral-400">
              Showing {emails.length} of {totalCount}
            </span>
          )}
        </div>

        {/* List + Detail Split Container */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Mail List Pane */}
          <div
            className={`flex-1 overflow-y-auto ${
              activeEmail ? "hidden xl:block xl:w-[44%] xl:flex-none xl:border-r xl:border-neutral-200" : "w-full"
            }`}
          >
            {loading ? (
              <div className="divide-y divide-neutral-100">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div key={idx} className="flex items-center gap-3 px-4 py-3.5">
                    <div className="h-4 w-4 animate-pulse rounded bg-neutral-100" />
                    <div className="h-8 w-8 animate-pulse rounded-full bg-neutral-200" />
                    <div className="flex-1 space-y-2">
                      <div className="flex justify-between">
                        <div className="h-3.5 w-36 animate-pulse rounded bg-neutral-200" />
                        <div className="h-3 w-14 animate-pulse rounded bg-neutral-100" />
                      </div>
                      <div className="h-3.5 w-3/4 animate-pulse rounded bg-neutral-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : emails.length === 0 ? (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center px-6 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-neutral-200 bg-neutral-50 text-neutral-400">
                  <MailOpen className="h-5 w-5" />
                </div>
                {hasActiveFilters ? (
                  <>
                    <p className="text-sm font-semibold text-neutral-900">
                      No matching mails found
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      Try clearing your search, mailbox, or date filters.
                    </p>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="mt-4 rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                    >
                      Clear Filters
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-neutral-900">
                      No mails yet, Connect a Mailbox
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-neutral-500">
                      Connect up to 10 Gmail accounts to automatically sync and archive all incoming and outgoing emails.
                    </p>
                    <Link
                      href="/admin/accounts"
                      className="mt-4 inline-flex items-center rounded-lg bg-[#FF3B6B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E62E5C]"
                    >
                      Connect a Mailbox
                    </Link>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="divide-y divide-neutral-100">
                  {emails.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    const isActive = activeEmail?.id === item.id;
                    const senderDisplay =
                      item.type === "sent"
                        ? `To: ${item.to_email || "Unknown"}`
                        : item.from_name || item.from_email || "Unknown";
                    const initial = (
                      item.from_name ||
                      item.from_email ||
                      item.to_email ||
                      "?"
                    )
                      .trim()
                      .charAt(0)
                      .toUpperCase();

                    return (
                      <div
                        key={item.id}
                        onClick={() => void handleOpenEmail(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            void handleOpenEmail(item);
                          }
                        }}
                        className={`group flex cursor-pointer items-start gap-3 px-4 py-3 transition ${
                          isActive
                            ? "bg-[#FF3B6B]/[0.05] border-l-2 border-l-[#FF3B6B]"
                            : !item.is_read
                              ? "bg-white hover:bg-neutral-50"
                              : "bg-neutral-50/35 hover:bg-neutral-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          onClick={(e) => toggleRowSelect(item.id, e)}
                          aria-label={`Select ${item.subject || "email"}`}
                          className="mt-2 h-3.5 w-3.5 shrink-0 rounded border-neutral-300 accent-[#FF3B6B]"
                        />

                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            !item.is_read
                              ? "bg-[#0A0A0A] text-white"
                              : "bg-neutral-200/80 text-neutral-700"
                          }`}
                        >
                          {initial}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {!item.is_read ? (
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF3B6B]" />
                              ) : null}
                              <span
                                className={`truncate text-[13px] ${
                                  !item.is_read
                                    ? "font-semibold text-[#0A0A0A]"
                                    : "font-medium text-neutral-700"
                                }`}
                              >
                                {senderDisplay}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {item.has_attachment ? (
                                <Paperclip className="h-3 w-3 text-neutral-400" />
                              ) : null}
                              <span className="text-[11px] text-neutral-400">
                                {formatShortDate(item.date)}
                              </span>
                            </div>
                          </div>

                          <p
                            className={`mt-0.5 truncate text-[13px] ${
                              !item.is_read
                                ? "font-semibold text-[#0A0A0A]"
                                : "font-normal text-neutral-800"
                            }`}
                          >
                            {item.subject || "(No Subject)"}
                          </p>

                          <div className="mt-1 flex items-center justify-between gap-2">
                            <p className="truncate text-xs text-neutral-400">
                              {item.snippet || item.body_text?.slice(0, 120) || ""}
                            </p>
                            <span className="shrink-0 rounded border border-neutral-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-neutral-500">
                              {item.account_email.split("@")[0]}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination: Load More */}
                {hasMore ? (
                  <div className="border-t border-neutral-100 p-4 text-center">
                    <button
                      type="button"
                      onClick={() => void fetchEmails(emails.length, true)}
                      disabled={loadingMore}
                      className="inline-flex items-center justify-center rounded-lg border border-neutral-200 bg-white px-5 py-2 text-xs font-semibold text-neutral-800 transition hover:bg-neutral-50 disabled:opacity-50"
                    >
                      {loadingMore
                        ? "Loading more..."
                        : `Load More (${totalCount - emails.length} remaining)`}
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {/* Right Side Mail Detail Pane */}
          {activeEmail ? (
            <div className="flex-1 overflow-hidden border-neutral-200 bg-white">
              <EmailDetailPane
                key={activeEmail.id}
                email={activeEmail}
                onClose={() => setActiveEmail(null)}
                onToggleRead={handleToggleRead}
                onReply={(mail) => {
                  setReplyTarget(mail);
                  setComposeOpen(true);
                }}
              />
            </div>
          ) : null}
        </div>
      </div>

      <ComposeModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        defaultFrom={replyTarget?.account_email || (selectedMailbox !== "all" ? selectedMailbox : undefined)}
        defaultTo={replyTarget?.from_email || ""}
        defaultSubject={
          replyTarget?.subject
            ? replyTarget.subject.startsWith("Re:")
              ? replyTarget.subject
              : `Re: ${replyTarget.subject}`
            : ""
        }
        threadId={replyTarget?.thread_id}
        onSent={() => void fetchEmails(0, false)}
      />
    </div>
  );
}

export default function InboxPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3 p-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-14 w-full animate-pulse rounded-lg bg-neutral-100"
            />
          ))}
        </div>
      }
    >
      <InboxWorkspace />
    </Suspense>
  );
}
