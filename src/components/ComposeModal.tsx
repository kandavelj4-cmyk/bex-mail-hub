"use client";

import React, { useState } from "react";
import { Loader2, Send, X } from "lucide-react";
import { useMailHub } from "./MailHubProvider";

interface ComposeModalProps {
  open: boolean;
  onClose: () => void;
  defaultFrom?: string;
  defaultTo?: string;
  defaultSubject?: string;
  threadId?: string | null;
  onSent?: () => void;
}

export function ComposeModal({
  open,
  onClose,
  defaultFrom,
  defaultTo = "",
  defaultSubject = "",
  threadId,
  onSent,
}: ComposeModalProps) {
  if (!open) return null;

  return (
    <ComposeModalInner
      key={`${defaultFrom ?? ""}:${defaultTo}:${defaultSubject}:${threadId ?? ""}`}
      onClose={onClose}
      defaultFrom={defaultFrom}
      defaultTo={defaultTo}
      defaultSubject={defaultSubject}
      threadId={threadId}
      onSent={onSent}
    />
  );
}

function ComposeModalInner({
  onClose,
  defaultFrom,
  defaultTo = "",
  defaultSubject = "",
  threadId,
  onSent,
}: Omit<ComposeModalProps, "open">) {
  const { accounts, addToast, triggerSync } = useMailHub();
  const connectedAccounts = accounts.filter((a) => a.status === "connected");

  const initialFrom =
    defaultFrom && connectedAccounts.some((a) => a.email === defaultFrom)
      ? defaultFrom
      : connectedAccounts[0]?.email ?? "";

  const [fromEmail, setFromEmail] = useState(initialFrom);
  const [to, setTo] = useState(defaultTo);
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fromEmail || !to.trim() || !subject.trim() || !body.trim()) {
      addToast("Please fill in From, To, Subject, and Message.", "error");
      return;
    }

    setSending(true);
    try {
      const escapedHtml = body
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br />");

      const res = await fetch("/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountEmail: fromEmail,
          to: to.trim(),
          cc: cc.trim() || undefined,
          subject: subject.trim(),
          bodyHtml: `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;">${escapedHtml}</div>`,
          threadId: threadId || undefined,
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        addToast(data.error || "Failed to send email", "error");
        return;
      }

      addToast(`Message sent from ${fromEmail}`, "success");
      onClose();
      onSent?.();
      void triggerSync(true);
    } catch {
      addToast("Failed to send message", "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-xl rounded-xl border border-neutral-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-neutral-900">
            {threadId ? "Reply Message" : "New Message"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
            aria-label="Close compose"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {connectedAccounts.length === 0 ? (
          <div className="p-6 text-center text-sm text-neutral-600">
            No connected mailboxes available. Connect a Gmail account first to send messages.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 p-5">
            <div className="grid grid-cols-[72px_1fr] items-center gap-2 border-b border-neutral-100 pb-2">
              <label className="text-xs font-medium text-neutral-500">From</label>
              <select
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                className="w-full bg-transparent text-sm text-neutral-900 focus:outline-none"
              >
                {connectedAccounts.map((acc) => (
                  <option key={acc.id} value={acc.email}>
                    {acc.name ? `${acc.name} (${acc.email})` : acc.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-[72px_1fr] items-center gap-2 border-b border-neutral-100 pb-2">
              <label className="text-xs font-medium text-neutral-500">To</label>
              <input
                type="text"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="recipient@example.com"
                className="w-full bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-[72px_1fr] items-center gap-2 border-b border-neutral-100 pb-2">
              <label className="text-xs font-medium text-neutral-500">CC</label>
              <input
                type="text"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="Optional"
                className="w-full bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-[72px_1fr] items-center gap-2 border-b border-neutral-100 pb-2">
              <label className="text-xs font-medium text-neutral-500">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Email subject"
                className="w-full bg-transparent text-sm font-medium text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
                required
              />
            </div>

            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={8}
              placeholder="Write your message..."
              className="w-full resize-none rounded-lg border border-neutral-200 p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#FF3B6B] focus:outline-none"
              required
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF3B6B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#E62E5C] disabled:opacity-60"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {sending ? "Sending..." : "Send Email"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
