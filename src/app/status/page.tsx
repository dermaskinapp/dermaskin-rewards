import type { Metadata } from "next";
import { Suspense } from "react";
import { SystemStatus } from "@/components/SystemStatus";

export const metadata: Metadata = {
  title: "System check | Dermaskin Rewards",
  robots: { index: false },
};

// For the owner: is the app connected to the database and is the server key OK?
export default function StatusPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
      <h1 className="text-2xl font-extrabold">System check</h1>
      <p className="mt-4 text-base" role="status">
        <Suspense fallback="Checking…">
          <SystemStatus />
        </Suspense>
      </p>
    </main>
  );
}
