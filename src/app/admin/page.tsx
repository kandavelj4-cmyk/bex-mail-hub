import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

async function AdminLoginGate() {
  await connection();
  const session = await getAdminSession();
  if (session) {
    redirect("/admin/inbox");
  }
  return <LoginForm />;
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white">
          <div className="w-full max-w-[380px] space-y-4 px-4">
            <div className="mx-auto h-11 w-11 animate-pulse rounded-xl bg-neutral-100" />
            <div className="mx-auto h-5 w-32 animate-pulse rounded bg-neutral-100" />
            <div className="h-64 w-full animate-pulse rounded-2xl border border-neutral-200 bg-neutral-50" />
          </div>
        </div>
      }
    >
      <AdminLoginGate />
    </Suspense>
  );
}
