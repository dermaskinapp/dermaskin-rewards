import { NextResponse, type NextRequest } from "next/server";
import { deletePatientAccount } from "@/lib/account-deletion";
import { createAdminClient } from "@/lib/supabase/admin";

// Daily clean-up (vercel.json "crons"): deletes accounts with no visit and no
// sign-in for 3 years. Vercel calls this with "Authorization: Bearer
// <CRON_SECRET>"; without that secret set in Vercel it refuses to run.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret)
    return NextResponse.json(
      { error: "CRON_SECRET is not set" },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const { data, error } = await createAdminClient().rpc(
    "retention_candidates",
    { p_limit: 200 },
  );
  if (error) {
    console.error("[cron:retention]", error);
    return NextResponse.json(
      { error: "Could not list accounts" },
      { status: 500 },
    );
  }
  let deleted = 0;
  for (const row of (data ?? []) as { patient_id: string }[]) {
    if (await deletePatientAccount(row.patient_id, "retention")) deleted++;
  }
  return NextResponse.json({ deleted });
}
