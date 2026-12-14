import type { Metadata } from "next";
import { AuthShell } from "@/components/ui";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in | Dermaskin Rewards" };

export default function SignInPage() {
  return (
    <AuthShell title="Sign in">
      <SignInForm />
    </AuthShell>
  );
}
