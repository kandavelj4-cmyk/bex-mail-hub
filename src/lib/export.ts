import { jsPDF } from "jspdf";
import type { EmailRecord } from "./types";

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

function sanitizeFilenameSegment(value: string, maxLen = 40): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, maxLen) || "untitled"
  );
}

function formatDateIsoShort(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "unknown_date";
  return d.toISOString().slice(0, 10);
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

function renderEmailToPdf(doc: jsPDF, email: EmailRecord, startY: number): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;
  let y = startY;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 18;
    }
  };

  // Top BEX brand bar
  doc.setFillColor(255, 59, 107);
  doc.rect(margin, y, 4, 14, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(255, 59, 107);
  doc.text("BEX MAIL HUB", margin + 8, y + 5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text(
    `Mailbox: ${email.account_email}  •  ${email.type.toUpperCase()}`,
    margin + 8,
    y + 11
  );
  y += 22;

  // Subject
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(10, 10, 10);
  const subjectLines = doc.splitTextToSize(
    email.subject || "(No Subject)",
    maxWidth
  ) as string[];
  for (const line of subjectLines) {
    ensureSpace(7);
    doc.text(line, margin, y);
    y += 6.5;
  }
  y += 3;

  // Metadata box
  const fromDisplay = email.from_name
    ? `${email.from_name} <${email.from_email || ""}>`
    : email.from_email || "Unknown";

  const metaRows = [
    ["From:", fromDisplay],
    ["To:", email.to_email || "-"],
    ...(email.cc_email ? [["CC:", email.cc_email]] : []),
    ["Date:", formatReadableDate(email.date)],
  ];

  doc.setDrawColor(229, 231, 235);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  doc.setFontSize(9.5);
  for (const [label, value] of metaRows) {
    const wrappedVal = doc.splitTextToSize(value, maxWidth - 20) as string[];
    ensureSpace(wrappedVal.length * 5 + 2);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(107, 114, 128);
    doc.text(label, margin, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(17, 24, 39);
    doc.text(wrappedVal, margin + 18, y);
    y += wrappedVal.length * 4.8 + 1.5;
  }

  if (email.attachments_json?.length) {
    const attText = email.attachments_json
      .map((a) => a.filename)
      .join(", ");
    const wrappedAtt = doc.splitTextToSize(attText, maxWidth - 28) as string[];
    ensureSpace(wrappedAtt.length * 5 + 2);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(107, 114, 128);
    doc.text("Attachments:", margin, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(17, 24, 39);
    doc.text(wrappedAtt, margin + 26, y);
    y += wrappedAtt.length * 4.8 + 2;
  }

  doc.setDrawColor(229, 231, 235);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Body
  const bodyContent =
    email.body_text?.trim() ||
    htmlToPlainText(email.body_html) ||
    email.snippet ||
    "(Empty message body)";

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(31, 41, 55);

  const paragraphs = bodyContent.split(/\n/);
  for (const para of paragraphs) {
    if (!para.trim()) {
      y += 3.5;
      continue;
    }
    const lines = doc.splitTextToSize(para, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(5.5);
      doc.text(line, margin, y);
      y += 5.2;
    }
  }

  return y + 8;
}

export function downloadSingleEmailAsPdf(email: EmailRecord) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  renderEmailToPdf(doc, email, 16);

  const subjectSlug = sanitizeFilenameSegment(email.subject || "message");
  const dateSlug = formatDateIsoShort(email.date);
  doc.save(`mail_${subjectSlug}_${dateSlug}.pdf`);
}

export function downloadMultipleEmailsAsPdf(emails: EmailRecord[]) {
  if (emails.length === 0) return;
  if (emails.length === 1) {
    downloadSingleEmailAsPdf(emails[0]);
    return;
  }

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  emails.forEach((email, idx) => {
    if (idx > 0) {
      doc.addPage();
    }
    renderEmailToPdf(doc, email, 16);
  });

  const dateSlug = new Date().toISOString().slice(0, 10);
  doc.save(`mail_batch_${emails.length}_messages_${dateSlug}.pdf`);
}

export async function downloadEmailsAsExcel(emails: EmailRecord[]) {
  if (emails.length === 0) return;

  const res = await fetch("/api/emails/export-excel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids: emails.map((e) => e.id) }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || "Excel export failed");
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateSlug = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `mail_export_${emails.length}_messages_${dateSlug}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
