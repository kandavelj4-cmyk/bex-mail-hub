import { decryptSecret, encryptSecret } from "./crypto";
import { buildDbEmailInsert } from "./email-mapper";
import { getGoogleConfig } from "./env";
import { getSupabaseAdmin } from "./supabase";
import type { EmailAttachment } from "./types";

export const MAX_CONNECTED_ACCOUNTS = 10;

const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
].join(" ");

export interface AccountTokenRow {
  id: string;
  email: string;
  name?: string | null;
  avatar_url?: string | null;
  access_token?: string | null;
  refresh_token?: string | null;
  expires_at?: string | null;
  access_token_enc?: string | null;
  refresh_token_enc?: string | null;
  token_expires_at?: string | null;
  history_id?: string | null;
  status?: "connected" | "disconnected";
}

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: {
    attachmentId?: string;
    size?: number;
    data?: string;
  };
  parts?: GmailPart[];
}

interface GmailMessage {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  historyId?: string;
  internalDate?: string;
  payload?: GmailPart;
}

export function buildGoogleAuthUrl(state: string, requestOrigin?: string): string {
  const { clientId, redirectUri } = getGoogleConfig(requestOrigin);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GMAIL_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string,
  requestOrigin?: string
) {
  const { clientId, clientSecret, redirectUri } = getGoogleConfig(requestOrigin);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || "Failed to exchange Google OAuth code"
    );
  }

  return data;
}

export async function refreshGoogleAccessToken(refreshToken: string) {
  const { clientId, clientSecret } = getGoogleConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    const err = new Error(
      data.error_description || data.error || "Failed to refresh Google access token"
    ) as Error & { oauthError?: string };
    err.oauthError = data.error;
    throw err;
  }

  return data;
}

export async function fetchGoogleUserInfo(accessToken: string) {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error("Failed to fetch Google user profile");
  }
  return (await res.json()) as {
    email: string;
    name?: string;
    picture?: string;
  };
}

export async function fetchGmailProfile(accessToken: string) {
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to fetch Gmail profile (${res.status}): ${text}`);
  }
  return (await res.json()) as {
    emailAddress: string;
    messagesTotal?: number;
    threadsTotal?: number;
    historyId: string;
  };
}

/**
 * Returns a valid Gmail access token for a connected account,
 * automatically refreshing and persisting encrypted tokens when expired.
 */
export async function getValidAccessToken(account: AccountTokenRow): Promise<string> {
  const storedAccess = account.access_token ?? account.access_token_enc ?? null;
  const storedRefresh = account.refresh_token ?? account.refresh_token_enc ?? null;
  const storedExpiry = account.expires_at ?? account.token_expires_at ?? null;

  if (!storedAccess && !storedRefresh) {
    throw new Error("Account has no stored OAuth tokens. Please reconnect.");
  }

  const expiresAtMs = storedExpiry ? new Date(storedExpiry).getTime() : 0;
  const isStillValid = Boolean(storedAccess) && expiresAtMs - Date.now() > 90_000;

  if (isStillValid && storedAccess) {
    return decryptSecret(storedAccess);
  }

  if (!storedRefresh) {
    if (storedAccess) {
      return decryptSecret(storedAccess);
    }
    throw new Error("Missing refresh token. Please reconnect this mailbox.");
  }

  const supabase = getSupabaseAdmin();
  try {
    const refreshToken = decryptSecret(storedRefresh);
    const refreshed = await refreshGoogleAccessToken(refreshToken);
    const newAccessToken = refreshed.access_token!;
    const expiresAt = new Date(
      Date.now() + (refreshed.expires_in ?? 3600) * 1000
    ).toISOString();

    const updatePayload: Record<string, unknown> = {
      access_token: encryptSecret(newAccessToken),
      expires_at: expiresAt,
    };

    if (refreshed.refresh_token) {
      updatePayload.refresh_token = encryptSecret(refreshed.refresh_token);
    }

    await supabase
      .from("connected_accounts")
      .update(updatePayload)
      .eq("id", account.id);

    return newAccessToken;
  } catch (err) {
    const oauthErr = (err as { oauthError?: string }).oauthError;
    if (oauthErr === "invalid_grant") {
      await supabase
        .from("connected_accounts")
        .update({
          access_token: null,
          refresh_token: null,
        })
        .eq("id", account.id);
    }
    throw err;
  }
}

function decodeBase64Url(data: string): Buffer {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4;
  const padded = padding ? normalized + "=".repeat(4 - padding) : normalized;
  return Buffer.from(padded, "base64");
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!headers) return "";
  const target = name.toLowerCase();
  const found = headers.find((h) => h.name.toLowerCase() === target);
  return found?.value ?? "";
}

function parseAddressHeader(raw: string): { name: string | null; email: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { name: null, email: null };

  const match = trimmed.match(/^(?:"?([^"]*)"?\s*)?<([^<>@\s]+@[^<>@\s]+)>$/);
  if (match) {
    const name = match[1]?.trim() || null;
    const email = match[2]?.trim() || null;
    return { name: name || email, email };
  }

  return { name: trimmed, email: trimmed };
}

function extractMimeContent(part: GmailPart | undefined): {
  html: string;
  text: string;
  attachments: EmailAttachment[];
} {
  let html = "";
  let text = "";
  const attachments: EmailAttachment[] = [];

  function walk(node: GmailPart | undefined) {
    if (!node) return;
    const mime = (node.mimeType ?? "").toLowerCase();
    const filename = node.filename?.trim() ?? "";

    if (filename && node.body?.attachmentId) {
      attachments.push({
        attachmentId: node.body.attachmentId,
        filename,
        mimeType: node.mimeType || "application/octet-stream",
        size: node.body.size ?? 0,
      });
    } else if (mime === "text/html" && node.body?.data) {
      const decoded = decodeBase64Url(node.body.data).toString("utf8");
      html = html ? `${html}\n${decoded}` : decoded;
    } else if (mime === "text/plain" && node.body?.data) {
      const decoded = decodeBase64Url(node.body.data).toString("utf8");
      text = text ? `${text}\n${decoded}` : decoded;
    }

    if (Array.isArray(node.parts)) {
      for (const child of node.parts) {
        walk(child);
      }
    }
  }

  walk(part);
  return { html, text, attachments };
}

function parseGmailMessage(msg: GmailMessage, accountEmail: string) {
  const headers = msg.payload?.headers;
  const fromRaw = getHeader(headers, "From");
  const toRaw = getHeader(headers, "To");
  const ccRaw = getHeader(headers, "Cc");
  const subject = getHeader(headers, "Subject") || "(No Subject)";
  const dateHeader = getHeader(headers, "Date");

  const parsedFrom = parseAddressHeader(fromRaw);
  const { html, text, attachments } = extractMimeContent(msg.payload);

  const labelIds = msg.labelIds ?? [];
  const isSent =
    labelIds.includes("SENT") &&
    (!labelIds.includes("INBOX") ||
      parsedFrom.email?.toLowerCase() === accountEmail.toLowerCase());

  let parsedDate = new Date();
  if (dateHeader) {
    const candidate = new Date(dateHeader);
    if (!Number.isNaN(candidate.getTime())) {
      parsedDate = candidate;
    }
  } else if (msg.internalDate) {
    const ms = Number(msg.internalDate);
    if (!Number.isNaN(ms)) {
      parsedDate = new Date(ms);
    }
  }

  const fallbackText =
    text ||
    html
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  return buildDbEmailInsert({
    accountEmail,
    gmailId: msg.id,
    threadId: msg.threadId ?? null,
    fromName: parsedFrom.name,
    fromEmail: parsedFrom.email,
    toEmail: toRaw || null,
    ccEmail: ccRaw || null,
    subject,
    bodyHtml: html || null,
    bodyText: fallbackText || msg.snippet || null,
    snippet: msg.snippet ?? fallbackText.slice(0, 180),
    receivedAt: parsedDate.toISOString(),
    type: isSent ? "sent" : "inbox",
    attachments,
    isRead: !labelIds.includes("UNREAD"),
    isStarred: labelIds.includes("STARRED"),
  });
}

async function fetchMessageIdsViaList(accessToken: string, maxResults = 50): Promise<string[]> {
  const params = new URLSearchParams({
    maxResults: String(maxResults),
    includeSpamTrash: "false",
  });
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gmail messages.list failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as {
    messages?: Array<{ id: string }>;
  };

  return (data.messages ?? []).map((m) => m.id);
}

async function fetchMessageIdsViaHistory(
  accessToken: string,
  startHistoryId: string
): Promise<{ ids: string[]; expired: boolean }> {
  const ids = new Set<string>();
  let pageToken: string | undefined;
  let pages = 0;

  while (pages < 5) {
    pages += 1;
    const params = new URLSearchParams({
      startHistoryId,
      historyTypes: "messageAdded",
      maxResults: "100",
    });
    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    const res = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/history?${params.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (res.status === 404) {
      return { ids: [], expired: true };
    }

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Gmail history.list failed (${res.status}): ${text}`);
    }

    const data = (await res.json()) as {
      history?: Array<{
        messagesAdded?: Array<{ message?: { id?: string; labelIds?: string[] } }>;
      }>;
      nextPageToken?: string;
    };

    for (const item of data.history ?? []) {
      for (const added of item.messagesAdded ?? []) {
        const msgId = added.message?.id;
        const labels = added.message?.labelIds ?? [];
        if (msgId && !labels.includes("TRASH") && !labels.includes("SPAM")) {
          ids.add(msgId);
        }
      }
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return { ids: Array.from(ids), expired: false };
}

async function fetchFullMessage(
  accessToken: string,
  messageId: string
): Promise<GmailMessage> {
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
      messageId
    )}?format=full`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) {
    throw new Error(`Failed to fetch Gmail message ${messageId} (${res.status})`);
  }

  return (await res.json()) as GmailMessage;
}

/**
 * Syncs new messages for one connected account using historyId (with graceful
 * fallback to messages.list). Never throws unhandled errors outward when used
 * in batch sync.
 */
export async function syncAccountEmails(account: AccountTokenRow): Promise<{
  email: string;
  syncedCount: number;
  historyId: string;
}> {
  const supabase = getSupabaseAdmin();
  let accessToken = await getValidAccessToken(account);
  let profile: { emailAddress: string; historyId: string };
  try {
    profile = await fetchGmailProfile(accessToken);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("(401)") && (account.refresh_token || account.refresh_token_enc)) {
      accessToken = await getValidAccessToken({
        ...account,
        expires_at: "1970-01-01T00:00:00.000Z",
        token_expires_at: "1970-01-01T00:00:00.000Z",
      });
      profile = await fetchGmailProfile(accessToken);
    } else {
      throw err;
    }
  }

  let candidateIds: string[] = [];

  if (account.history_id) {
    const historyResult = await fetchMessageIdsViaHistory(
      accessToken,
      account.history_id
    );
    if (historyResult.expired) {
      candidateIds = await fetchMessageIdsViaList(accessToken, 50);
    } else {
      candidateIds = historyResult.ids;
    }
  } else {
    candidateIds = await fetchMessageIdsViaList(accessToken, 50);
  }

  let newIds = candidateIds;
  if (candidateIds.length > 0) {
    const { data: existingRows, error: existingErr } = await supabase
      .from("emails")
      .select("gmail_id")
      .ilike("label", `%|${account.email.toLowerCase()}`)
      .in("gmail_id", candidateIds);

    if (!existingErr) {
      const existingSet = new Set(
        (existingRows ?? []).map((r) => String(r.gmail_id ?? ""))
      );
      newIds = candidateIds.filter((id) => !existingSet.has(id));
    }
  }

  const parsedRows: ReturnType<typeof parseGmailMessage>[] = [];
  const BATCH_SIZE = 8;

  for (let i = 0; i < newIds.length; i += BATCH_SIZE) {
    const slice = newIds.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(
      slice.map((msgId) => fetchFullMessage(accessToken, msgId))
    );
    for (const item of settled) {
      if (item.status === "fulfilled") {
        parsedRows.push(parseGmailMessage(item.value, account.email));
      }
    }
  }

  if (parsedRows.length > 0) {
    const { error: insertError } = await supabase
      .from("emails")
      .insert(parsedRows);

    if (insertError) {
      throw new Error(
        `Database save failed (${insertError.code ?? "DB"}): ${insertError.message}`
      );
    }
  }

  // Best-effort sync metadata update if extended columns exist
  await supabase
    .from("connected_accounts")
    .update({
      history_id: profile.historyId,
      last_synced_at: new Date().toISOString(),
      last_sync_error: null,
    })
    .eq("id", account.id)
    .then(() => {}, () => {});

  return {
    email: account.email,
    syncedCount: parsedRows.length,
    historyId: profile.historyId,
  };
}

export async function downloadGmailAttachment(
  account: AccountTokenRow,
  messageId: string,
  attachmentId: string
): Promise<Buffer> {
  const accessToken = await getValidAccessToken(account);
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
      messageId
    )}/attachments/${encodeURIComponent(attachmentId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) {
    throw new Error(`Failed to download attachment (${res.status})`);
  }

  const data = (await res.json()) as { data?: string };
  if (!data.data) {
    throw new Error("Empty attachment payload from Gmail");
  }

  return decodeBase64Url(data.data);
}

export async function sendGmailMessage(
  account: AccountTokenRow,
  payload: {
    to: string;
    cc?: string;
    subject: string;
    bodyHtml: string;
    threadId?: string;
  }
) {
  const accessToken = await getValidAccessToken(account);
  const fromHeader = account.name
    ? `"${account.name.replace(/"/g, "")}" <${account.email}>`
    : account.email;

  const lines = [
    `From: ${fromHeader}`,
    `To: ${payload.to}`,
    ...(payload.cc ? [`Cc: ${payload.cc}`] : []),
    `Subject: =?UTF-8?B?${Buffer.from(payload.subject, "utf8").toString("base64")}?=`,
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="UTF-8"',
    "",
    payload.bodyHtml,
  ];

  const raw = Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");

  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        raw,
        ...(payload.threadId ? { threadId: payload.threadId } : {}),
      }),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to send Gmail message (${res.status}): ${text}`);
  }

  return (await res.json()) as { id: string; threadId?: string };
}
