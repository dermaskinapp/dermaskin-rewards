import { connection } from "next/server";
import { checkHealth } from "@/lib/health";

export async function GET() {
  await connection();
  const health = await checkHealth();
  const healthy = health.status === "ok" && health.serverKey === "ok";
  return Response.json(health, { status: healthy ? 200 : 503 });
}
