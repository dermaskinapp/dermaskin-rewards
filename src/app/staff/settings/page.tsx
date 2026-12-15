import type { Metadata } from "next";
import { Suspense } from "react";
import { requireManager } from "@/lib/auth/staff";
import { ManagerCodeForm } from "./ManagerCodeForm";

export const metadata: Metadata = { title: "Settings | Dermaskin Reception" };

export default function SettingsPage() {
  return (
    <main>
      <h1 className="text-2xl font-extrabold">Settings</h1>
      <Suspense fallback={null}>
        <ManagerOnly />
      </Suspense>
    </main>
  );
}

async function ManagerOnly() {
  await requireManager();
  return (
    <section className="mt-5 max-w-md rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold">Manager code</h2>
      <p className="mt-1 text-base">
        Reception needs this for more than 5 stamps in one visit and for paper card transfers over 5. Share it only
        with people who should approve those. It is stored scrambled; nobody can read it back.
      </p>
      <ManagerCodeForm />
    </section>
  );
}
