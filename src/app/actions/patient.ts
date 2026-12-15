"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getCurrentPatient } from "@/lib/auth/patient";
import { createAdminClient } from "@/lib/supabase/admin";

export type OptInState = { error?: string; optIn?: boolean };

/** The patient turns offers on or off. Each change is recorded with a time. */
export async function setMarketingOptIn(_prev: OptInState, formData: FormData): Promise<OptInState> {
  try {
    const patient = await getCurrentPatient();
    if (!patient) return { error: "Please sign in again." };
    const optIn = formData.get("optIn") === "yes";
    // The database records the change (and its time) in marketing_consent_events.
    const { error } = await createAdminClient()
      .from("patients")
      .update({ marketing_opt_in: optIn })
      .eq("id", patient.id);
    if (error) {
      console.error("[patient:optIn]", error);
      return { error: "Sorry, that didn't save. Please try again." };
    }
    revalidatePath("/card");
    revalidatePath("/offers");
    return { optIn };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[patient:optIn] unexpected", error);
    return { error: "Sorry, that didn't save. Please try again." };
  }
}
