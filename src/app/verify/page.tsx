import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/components/ui";
import { getPendingEmail } from "@/lib/auth/pending";
import { VerifyForm } from "./VerifyForm";

export const metadata: Metadata = {
  title: "Enter your code | Dermaskin Rewards",
};

export default function VerifyPage() {
  return (
    <AuthShell title="Check your email">
      <Suspense fallback={null}>
        <VerifyContent />
      </Suspense>
    </AuthShell>
  );
}

async function VerifyContent() {
  const email = await getPendingEmail();
  if (!email) redirect("/sign-in");
  return <VerifyForm email={email} />;
}
