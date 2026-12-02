import { NextRequest, NextResponse } from "next/server";
import { getAdminSession, unauthorizedJson } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function DELETE(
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
      .from("connected_accounts")
      .update({
        access_token: null,
        refresh_token: null,
        expires_at: null,
      })
      .eq("id", id)
      .select("id, email")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Account not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      account: { ...data, status: "disconnected" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to disconnect account";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
