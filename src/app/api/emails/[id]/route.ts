import { NextRequest, NextResponse } from "next/server";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import { mapDbRowToEmailRecord, type DbEmailRow } from "@/lib/email-mapper";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("emails")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 });
    }

    return NextResponse.json({
      email: mapDbRowToEmailRecord(data as DbEmailRow),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load email";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return unauthorizedJson();
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { is_read?: boolean };

    if (typeof body.is_read !== "boolean") {
      return NextResponse.json(
        { error: "is_read boolean is required" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("emails")
      .update({ is_read: body.is_read })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Email not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      email: mapDbRowToEmailRecord(data as DbEmailRow),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update email";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
