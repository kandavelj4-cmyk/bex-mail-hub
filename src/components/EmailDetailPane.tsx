"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Download,
  FileDown,
  MailOpen,
  Paperclip,
  Reply,
  X,
} from "lucide-react";
import { downloadSingleEmailAsPdf } from "@/lib/export";
import type { EmailRecord } from "@/lib/types";

interface EmailDetailPaneProps {
  email: EmailRecord;
  onClose: () => void;
  onToggleRead: (email: EmailRecord) => Promise<void>;
  onReply: (email: EmailRecord) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function EmailDetailPane({
  email,
  onClose,
  onToggleRead,
  onReply,
}: EmailDetailPaneProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeHeight, setIframeHeight] = useState(420);
  const [updatingRead, setUpdatingRead] = useState(false);
  const [sanitizedSrcDoc, setSanitizedSrcDoc] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !email.body_html) return;

    let cancelled = false;
    import("dompurify")
      .then((mod) => {
        if (cancelled) return;
        const DOMPurify = mod.default;
        const clean = DOMPurify.sanitize(email.body_html!, {
          FORBID_TAGS: ["script", "iframe", "object", "embed", "form"],
          FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover"],
        });

        setSanitizedSrcDoc(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <base target="_blank" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #111827;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.6;
      word-break: break-word;
      overflow-x: auto;
    }
    img { max-width: 100%; height: auto; }
    a { color: #FF3B6B; }
    pre, code { white-space: pre-wrap; max-width: 100%; }
    blockquote {
      margin: 12px 0;
      padding-left: 12px;
      border-left: 2px solid #e5e7eb;
      color: #6b7280;
    }
  </style>
</head>
<body>${clean}</body>
</html>`);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [email.body_html]);

  function handleIframeLoad() {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (doc?.body) {
        const nextHeight = Math.max(doc.body.scrollHeight + 24, 240);
        setIframeHeight(Math.min(nextHeight, 2400));
      }
    } catch {
      // Safe fallback height
    }
  }

  async function handleReadClick() {
    setUpdatingRead(true);
    try {
      await onToggleRead(email);
    } finally {
      setUpdatingRead(false);
    }
  }

  const formattedDate = new Date(email.date).toLocaleString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const senderInitial = (email.from_name || email.from_email || "?")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
            {email.account_email}
          </span>
          <span
            className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
              email.type === "sent"
                ? "bg-neutral-900 text-white"
                : "bg-[#FF3B6B]/10 text-[#D92654]"
            }`}
          >
            {email.type === "sent" ? "Sent" : "Inbox"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReadClick}
            disabled={updatingRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-50"
          >
            {email.is_read ? (
              <>
                <Circle className="h-3.5 w-3.5 text-neutral-400" />
                Mark Unread
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Mark Read
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onReply(email)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50"
          >
            <Reply className="h-3.5 w-3.5" />
            Reply
          </button>

          <button
            type="button"
            onClick={() => downloadSingleEmailAsPdf(email)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF3B6B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#E62E5C]"
          >
            <FileDown className="h-3.5 w-3.5" />
            Download as PDF
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
            aria-label="Close email preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Email Header + Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <h2 className="text-lg font-semibold leading-snug text-[#0A0A0A]">
          {email.subject || "(No Subject)"}
        </h2>

        <div className="mt-4 flex items-start gap-3 border-b border-neutral-100 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white">
            {senderInitial}
          </div>

          <div className="min-w-0 flex-1 space-y-1 text-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="truncate">
                <span className="font-semibold text-neutral-900">
                  {email.from_name || email.from_email || "Unknown Sender"}
                </span>
                {email.from_email ? (
                  <span className="ml-1.5 text-neutral-500">
                    &lt;{email.from_email}&gt;
                  </span>
                ) : null}
              </div>
              <span className="shrink-0 text-[11px] text-neutral-400">
                {formattedDate}
              </span>
            </div>

            <div className="text-neutral-600">
              <span className="font-medium text-neutral-400">To: </span>
              <span className="break-all">{email.to_email || "-"}</span>
            </div>

            {email.cc_email ? (
              <div className="text-neutral-600">
                <span className="font-medium text-neutral-400">CC: </span>
                <span className="break-all">{email.cc_email}</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Attachments */}
        {email.has_attachment && email.attachments_json?.length > 0 ? (
          <div className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-neutral-700">
              <Paperclip className="h-3.5 w-3.5 text-[#FF3B6B]" />
              <span>
                Attachments ({email.attachments_json.length})
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {email.attachments_json.map((att) => (
                <a
                  key={att.attachmentId}
                  href={`/api/emails/${email.id}/attachments/${encodeURIComponent(
                    att.attachmentId
                  )}`}
                  download={att.filename}
                  className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs transition hover:border-[#FF3B6B]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-neutral-900">
                      {att.filename}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      {formatBytes(att.size)}
                    </p>
                  </div>
                  <Download className="h-3.5 w-3.5 shrink-0 text-[#FF3B6B]" />
                </a>
              ))}
            </div>
          </div>
        ) : null}

        {/* Body */}
        <div className="mt-5">
          {sanitizedSrcDoc ? (
            <iframe
              ref={iframeRef}
              title={email.subject || "Email body"}
              srcDoc={sanitizedSrcDoc}
              sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              onLoad={handleIframeLoad}
              style={{ height: `${iframeHeight}px` }}
              className="w-full border-0 bg-white"
            />
          ) : email.body_text ? (
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-neutral-800">
              {email.body_text}
            </pre>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-400">
              <MailOpen className="mb-2 h-6 w-6" />
              <p className="text-sm">{email.snippet || "No message content."}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
