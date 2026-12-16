import "server-only";
import { createClient } from "@/lib/supabase/server";

export type CurrentPatient = {
  id: string;
  fullName: string;
  firstName: string;
  memberCode: string;
  stampsTotal: number;
  marketingOptIn: boolean;
  lastVisitAt: string | null;
};

/** The signed-in patient, or null. Reads through row-level security. */
export async function getCurrentPatient(): Promise<CurrentPatient | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("patients")
    .select(
      "id, full_name, member_code, stamps_total, marketing_opt_in, last_visit_at",
    )
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    fullName: data.full_name,
    firstName: String(data.full_name).split(" ")[0],
    memberCode: data.member_code,
    stampsTotal: data.stamps_total,
    marketingOptIn: data.marketing_opt_in,
    lastVisitAt: data.last_visit_at,
  };
}
