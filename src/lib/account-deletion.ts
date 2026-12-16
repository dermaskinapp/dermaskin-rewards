import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Deletes a patient's account: all their data in one database transaction,
 * then their sign-in. Used by "Delete my account" and the 3-year clean-up.
 */
export async function deletePatientAccount(
  patientId: string,
  source: "patient" | "retention",
): Promise<boolean> {
  const admin = createAdminClient();
  const { data: userId, error } = await admin.rpc("delete_patient_account", {
    p_patient_id: patientId,
    p_source: source,
  });
  if (error) {
    console.error("[account:delete]", error);
    return false;
  }
  if (userId) {
    const { error: authError } = await admin.auth.admin.deleteUser(
      String(userId),
    );
    // The data is already gone; a leftover sign-in has nothing attached to it.
    if (authError)
      console.error("[account:delete] sign-in not removed", authError.message);
  }
  return true;
}
