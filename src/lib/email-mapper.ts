import type { EmailAttachment, EmailRecord } from "./types";

const META_PREFIX = "<!--BEX_META:";
const META_SUFFIX = "-->";

interface BexEmailMeta {
  account?: string;
  to?: string | null;
  cc?: string | null;
  threadId?: string | null;
  type?: "inbox" | "sent";
  isHtml?: boolean;
  attachments?: EmailAttachment[];
}

export interface DbEmailRow {
  id: number | string;
  gmail_id: string | null;
  sender_name: string | null;
  sender_email: string | null;
  subject: string | null;
  body: string | null;
  snippet: string | null;
  received_at: string | null;
  is_read: boolean | null;
  is_starred: boolean | null;
  label: string | null;
  created_at: string;
}

export function buildDbEmailInsert(input: {
  accountEmail: string;
  gmailId: string;
  threadId: string | null;
  fromName: string | null;
  fromEmail: string | null;
  toEmail: string | null;
  ccEmail: string | null;
  subject: string;
  bodyHtml: string | null;
  bodyText: string | null;
  snippet: string;
  receivedAt: string;
  type: "inbox" | "sent";
  attachments: EmailAttachment[];
  isRead: boolean;
  isStarred: boolean;
}) {
  const meta: BexEmailMeta = {
    account: input.accountEmail.toLowerCase(),
    to: input.toEmail,
    cc: input.ccEmail,
    threadId: input.threadId,
    type: input.type,
    isHtml: Boolean(input.bodyHtml),
    attachments: input.attachments,
  };

  const rawBody = input.bodyHtml || input.bodyText || input.snippet || "";
  const safeMetaJson = JSON.stringify(meta).replace(/-->/g, "--\\u003e");
  const encodedBody = `${META_PREFIX}${safeMetaJson}${META_SUFFIX}\n${rawBody}`;

  return {
    gmail_id: input.gmailId,
    sender_name: input.fromName,
    sender_email: input.fromEmail,
    subject: input.subject,
    body: encodedBody,
    snippet: input.snippet,
    received_at: input.receivedAt,
    is_read: input.isRead,
    is_starred: input.isStarred,
    label: `${input.type}|${input.accountEmail.toLowerCase()}`,
  };
}

export function parseLabelField(label: string | null | undefined): {
  type: "inbox" | "sent";
  accountEmail: string;
} {
  const raw = (label ?? "inbox").trim();
  const pipeIdx = raw.indexOf("|");
  if (pipeIdx === -1) {
    return {
      type: raw.toLowerCase() === "sent" ? "sent" : "inbox",
      accountEmail: "",
    };
  }
  const typePart = raw.slice(0, pipeIdx).toLowerCase();
  const accountPart = raw.slice(pipeIdx + 1).trim().toLowerCase();
  return {
    type: typePart === "sent" ? "sent" : "inbox",
    accountEmail: accountPart,
  };
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function mapDbRowToEmailRecord(row: DbEmailRow): EmailRecord {
  const { type: labelType, accountEmail: labelAccount } = parseLabelField(
    row.label
  );

  let meta: BexEmailMeta = {};
  let cleanBody = row.body ?? "";

  if (cleanBody.startsWith(META_PREFIX)) {
    const endIdx = cleanBody.indexOf(META_SUFFIX);
    if (endIdx !== -1) {
      const jsonStr = cleanBody.slice(META_PREFIX.length, endIdx);
      try {
        meta = JSON.parse(jsonStr) as BexEmailMeta;
      } catch {
        meta = {};
      }
      cleanBody = cleanBody.slice(endIdx + META_SUFFIX.length).replace(/^\r?\n/, "");
    }
  }

  const looksHtml =
    meta.isHtml ?? /<(html|body|div|p|table|br|span|a)\b/i.test(cleanBody);
  const bodyHtml = looksHtml ? cleanBody : null;
  const bodyText = looksHtml
    ? stripHtmlToText(cleanBody)
    : cleanBody || row.snippet || null;

  const attachments = Array.isArray(meta.attachments) ? meta.attachments : [];

  return {
    id: String(row.id),
    account_email: meta.account || labelAccount || "connected@gmail.com",
    message_id: row.gmail_id ?? String(row.id),
    thread_id: meta.threadId ?? null,
    from_name: row.sender_name,
    from_email: row.sender_email,
    to_email: meta.to ?? null,
    cc_email: meta.cc ?? null,
    subject: row.subject,
    body_html: bodyHtml,
    body_text: bodyText,
    snippet: row.snippet,
    date: row.received_at ?? row.created_at,
    type: meta.type ?? labelType,
    has_attachment: attachments.length > 0,
    attachments_json: attachments,
    is_read: Boolean(row.is_read),
    created_at: row.created_at,
  };
}
