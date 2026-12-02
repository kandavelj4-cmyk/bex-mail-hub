import { NextRequest, NextResponse } from "next/server";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import { mapDbRowToEmailRecord, type DbEmailRow } from "@/lib/email-mapper";
import { downloadGmailAttachment, type AccountTokenRow } from "@/lib/gmail";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  try {
    const { id, attachmentId } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: rawEmail, error: emailError } = await supabase
      .from("emails")
      .select("*")
      .eq("id", id)
      .single();

    if (emailError || !rawEmail) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 });
    }

    const email = mapDbRowToEmailRecord(rawEmail as DbEmailRow);
    const meta = email.attachments_json.find(
      (a) => a.attachmentId === attachmentId
    );
    if (!meta) {
      return NextResponse.json(
        { error: "Attachment not found on this email" },
        { status: 404 }
      );
    }

    const { data: account, error: accError } = await supabase
      .from("connected_accounts")
      .select("*")
      .eq("email", email.account_email)
      .single();

    if (
      accError ||
      !account ||
      account.status === "disconnected" ||
      (!account.access_token && !account.access_token_enc)
    ) {
      return NextResponse.json(
        {
          error:
            "This mailbox is disconnected. Reconnect the Gmail account to download attachments.",
        },
        { status: 400 }
      );
    }

    const buffer = await downloadGmailAttachment(
      account as AccountTokenRow,
      email.message_id,
      attachmentId
    );

    const safeFilename = (meta.filename || "attachment").replace(/"/g, "");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": meta.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Content-Length": String(buffer.byteLength),
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to download attachment";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
