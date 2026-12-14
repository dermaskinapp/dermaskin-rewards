import { Butterfly } from "@/components/Butterfly";
import { Suspense } from "react";
import { SystemStatus } from "@/components/SystemStatus";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <Butterfly size={72} className="text-sage" />
      <h1 className="mt-4 text-4xl font-extrabold tracking-tight">
        <span className="text-navy">derma</span>
        <span className="text-sage-dark">skin</span>
      </h1>
      <p className="mt-1 text-lg font-semibold text-sage-dark">Rewards</p>

      <div className="mt-10 w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold">Coming soon</h2>
        <p className="mt-2 text-base">
          Collect a stamp for every £80 you spend. Ten stamps and you get £50 off.
        </p>
      </div>

      <p className="mt-8 text-sm" role="status">
        <Suspense fallback="System check: checking…">
          <SystemStatus />
        </Suspense>
      </p>
    </main>
  );
}
