import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { getSupabaseAdmin } from "@/lib/supabase";
import { setAuthCookies } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  try {
    let body: { email?: string; password?: string };
    try {
      body = (await request.json()) as { email?: string; password?: string };
    } catch {
      metric("auth.login", 1, { outcome: "invalid_json" });
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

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

    if (error) {
      const errName = error.name || "";
      const isUpstreamOrConfigError =
        errName === "AuthUnknownError" ||
        errName === "AuthRetryableFetchError" ||
        /unexpected end of json|fetch failed|enotfound/i.test(error.message);

      if (isUpstreamOrConfigError) {
        console.error("AUTH LOGIN UPSTREAM ERROR:", {
          name: errName,
          status: error.status,
          message: error.message,
        });
        metric("auth.login", 1, { outcome: "upstream_error" });
        return NextResponse.json(
          {
            error:
              "Supabase Auth returned an invalid response. Verify NEXT_PUBLIC_SUPABASE_URL is https://<project-ref>.supabase.co and SUPABASE_SERVICE_ROLE_KEY is valid.",
          },
          { status: 502 }
        );
      }

      metric("auth.login", 1, { outcome: "invalid_credentials" });
      return NextResponse.json(
        { error: error.message || "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!data.session || !data.user) {
      metric("auth.login", 1, { outcome: "invalid_credentials" });
      return NextResponse.json(
        { error: "Invalid email or password." },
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

    const isHttps =
      request.nextUrl.protocol === "https:" ||
      request.headers.get("x-forwarded-proto") === "https";
    setAuthCookies(response, data.session, isHttps);
    metric("auth.login", 1, { outcome: "success" });
    return response;
  } catch (err) {
    console.error("AUTH LOGIN ERROR:", err);
    metric("auth.login", 1, { outcome: "error" });
    const message =
      err instanceof Error ? err.message : "Authentication service error";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    metric("auth.login.duration_ms", performance.now() - startedAt);
  }
}
