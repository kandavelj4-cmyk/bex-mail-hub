export interface EmailAttachment {
  attachmentId: string;
  filename: string;
  mimeType: string;
  size: number;
}

export interface ConnectedAccount {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  status: "connected" | "disconnected";
  history_id: string | null;
  last_synced_at: string | null;
  last_sync_error: string | null;
  created_at: string;
  updated_at?: string;
}

export interface ConnectedAccountWithStats extends ConnectedAccount {
  total_emails: number;
  unread_emails: number;
}

export interface EmailRecord {
  id: string;
  account_email: string;
  message_id: string;
  thread_id: string | null;
  from_name: string | null;
  from_email: string | null;
  to_email: string | null;
  cc_email: string | null;
  subject: string | null;
  body_html: string | null;
  body_text: string | null;
  snippet: string | null;
  date: string;
  type: "inbox" | "sent";
  has_attachment: boolean;
  attachments_json: EmailAttachment[];
  is_read: boolean;
  created_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
}

export interface AccountSyncStatus {
  email: string;
  status: "success" | "failed";
  syncedCount: number;
  error?: string;
}

export interface SyncResponse {
  ok: boolean;
  partialFailure: boolean;
  totalSynced: number;
  accounts: AccountSyncStatus[];
  syncedAt: string;
}
