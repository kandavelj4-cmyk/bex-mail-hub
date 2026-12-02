import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { getSupabaseAdmin } from "@/lib/supabase";
import { setAuthCookies } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const email = body.email?.trim();
    const password = body.password;

    if (!email || !password) {
      metric("auth.login", 1, { outcome: "validation_error" });
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session || !data.user) {
      metric("auth.login", 1, { outcome: "invalid_credentials" });
      return NextResponse.json(
        { error: error?.message || "Invalid email or password." },
        { status: 401 }
      );
    }

    const metadata = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    const name =
      typeof metadata.full_name === "string" && metadata.full_name.trim()
        ? metadata.full_name.trim()
        : data.user.email?.split("@")[0] ?? "Admin";

    const response = NextResponse.json({
      ok: true,
      user: {
        id: data.user.id,
        email: data.user.email,
        name,
      },
    });

    setAuthCookies(response, data.session);
    metric("auth.login", 1, { outcome: "success" });
    return response;
  } catch (err) {
    metric("auth.login", 1, { outcome: "error" });
    const message =
      err instanceof Error ? err.message : "Authentication service error";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    metric("auth.login.duration_ms", performance.now() - startedAt);
  }
}
