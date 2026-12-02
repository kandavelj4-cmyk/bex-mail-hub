import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import { mapDbRowToEmailRecord, type DbEmailRow } from "@/lib/email-mapper";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { EmailAttachment } from "@/lib/types";

function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return "";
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

function formatReadableDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  try {
    const body = (await request.json()) as { ids?: string[] };
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id) => typeof id === "string" && id.trim().length > 0)
      : [];

    if (ids.length === 0) {
      return NextResponse.json(
        { error: "No email IDs provided for export" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("emails")
      .select("*")
      .in("id", ids.slice(0, 200))
      .order("received_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const emails = ((data ?? []) as DbEmailRow[]).map(mapDbRowToEmailRecord);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "BEX Mail Hub";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Emails");
    sheet.columns = [
      { header: "Date", key: "date", width: 22 },
      { header: "Mailbox", key: "mailbox", width: 28 },
      { header: "Type", key: "type", width: 10 },
      { header: "Status", key: "status", width: 10 },
      { header: "From Name", key: "fromName", width: 24 },
      { header: "From Email", key: "fromEmail", width: 28 },
      { header: "To", key: "to", width: 30 },
      { header: "CC", key: "cc", width: 24 },
      { header: "Subject", key: "subject", width: 40 },
      { header: "Attachments", key: "attachments", width: 24 },
      { header: "Body", key: "body", width: 60 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0A0A0A" },
    };
    headerRow.alignment = { vertical: "middle" };
    headerRow.height = 24;

    for (const email of emails) {
      const bodyText =
        email.body_text?.trim() ||
        htmlToPlainText(email.body_html) ||
        email.snippet ||
        "";
      const attachments = (email.attachments_json || []) as EmailAttachment[];

      sheet.addRow({
        date: formatReadableDate(email.date),
        mailbox: email.account_email,
        type: email.type.toUpperCase(),
        status: email.is_read ? "Read" : "Unread",
        fromName: email.from_name || "",
        fromEmail: email.from_email || "",
        to: email.to_email || "",
        cc: email.cc_email || "",
        subject: email.subject || "(No Subject)",
        attachments: attachments.map((a) => a.filename).join(", "),
        body: bodyText.slice(0, 32000),
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const dateSlug = new Date().toISOString().slice(0, 10);
    const filename = `mail_export_${emails.length}_messages_${dateSlug}.xlsx`;

    return new NextResponse(new Uint8Array(buffer as ArrayBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate Excel export";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
