import { connection } from "next/server";
import { checkHealth, type ServerKeyStatus } from "@/lib/health";

const serverKeyText: Record<ServerKeyStatus, string> = {
  ok: "server key OK",
  missing: "server key MISSING",
  rejected: "server key REJECTED",
  error: "server key could not be checked",
};

// Live database check, run on every request (never prerendered).
export async function SystemStatus() {
  await connection();
  const health = await checkHealth();
  const key = serverKeyText[health.serverKey];
  if (health.status === "ok") {
    return (
      <>
        System check: database connected ({health.sites.join(" and ")}); {key}.
      </>
    );
  }
  if (health.status === "not_configured")
    return <>System check: database not configured yet; {key}.</>;
  return (
    <>
      System check: database not reachable; {key}.
      <br />
      Reason: {health.reason}. Address in use: {health.supabaseHost}.
    </>
  );
}
