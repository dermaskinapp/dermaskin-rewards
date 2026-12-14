import { connection } from "next/server";
import { checkHealth } from "@/lib/health";

// Live database check, run on every request (never prerendered).
export async function SystemStatus() {
  await connection();
  const health = await checkHealth();
  if (health.status === "ok") {
    return <>System check: database connected ({health.sites.join(" and ")}).</>;
  }
  if (health.status === "not_configured") return <>System check: database not configured yet.</>;
  return <>System check: database not reachable.</>;
}
