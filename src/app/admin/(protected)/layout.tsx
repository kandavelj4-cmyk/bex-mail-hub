import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { MailHubProvider } from "@/components/MailHubProvider";
import { AdminShell } from "@/components/AdminShell";
import { AdminShellSkeleton } from "@/components/AdminSkeleton";

async function AuthenticatedAdminWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin");
  }

  return (
    <MailHubProvider user={session.user}>
      <AdminShell>{children}</AdminShell>
    </MailHubProvider>
  );
}

export default function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <AuthenticatedAdminWrapper>{children}</AuthenticatedAdminWrapper>
    </Suspense>
  );
}
