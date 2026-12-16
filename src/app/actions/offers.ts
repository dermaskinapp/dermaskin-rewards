"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getCurrentPatient } from "@/lib/auth/patient";
import { requireManager, requireStaffAndSite } from "@/lib/auth/staff";
import { parsePounds } from "@/lib/visit";
import { offerWordingProblem, type OfferTemplateKey } from "@/lib/offers";
import { createAdminClient } from "@/lib/supabase/admin";

const KEYS: OfferTemplateKey[] = ["birthday", "seasonal", "winback"];

const errors: Record<string, string> = {
  staff_not_allowed: "Your staff login is not active.",
  manager_only: "Only the manager can do this.",
  site_not_found: "Please choose your site again.",
  nobody_selected: "Tick at least one patient.",
  template_not_found: "That offer no longer exists.",
  wording_not_allowed:
    "The offer wording mentions something not allowed. Ask the manager to fix it in Offer settings.",
  invalid_name: "The name must be 3 to 60 characters.",
  invalid_message: "The message must be 10 to 300 characters.",
  invalid_value: "The value must be between £1 and £500.",
  invalid_days: "Days must be between 1 and 365.",
  offer_not_found: "That offer isn't available.",
  patient_not_found: "That patient's account no longer exists.",
  already_activated: "That offer is already active.",
  offer_lapsed: "Sorry, the time to activate that offer has passed.",
};

function code(error: unknown) {
  return error && typeof error === "object" && "message" in error
    ? String((error as { message: unknown }).message)
    : "";
}

// ---------------------------------------------------------------------------
// Staff: approve and send a list
// ---------------------------------------------------------------------------
export type SendState = { error?: string; sent?: number; skipped?: number };

export async function sendOffers(
  _prev: SendState,
  formData: FormData,
): Promise<SendState> {
  try {
    const { staff, site } = await requireStaffAndSite();
    if (staff.role !== "manager") return { error: errors.manager_only };
    const key = String(formData.get("template")) as OfferTemplateKey;
    if (!KEYS.includes(key)) return { error: errors.template_not_found };
    const ids = [...new Set(formData.getAll("patient").map(String))].filter(
      (id) => /^[0-9a-f-]{36}$/i.test(id),
    );
    if (ids.length === 0) return { error: errors.nobody_selected };
    // Step 2 must have been shown: the confirmed number has to match the ticked patients.
    if (formData.get("confirmed") !== String(ids.length)) {
      return { error: "Please check the summary and confirm before sending." };
    }
    const { data, error } = await createAdminClient().rpc("send_offer_batch", {
      p_key: key,
      p_staff_id: staff.id,
      p_site_id: site.id,
      p_patient_ids: ids,
    });
    if (error) {
      const known = errors[code(error)];
      if (!known) console.error("[offers:send]", error);
      return {
        error:
          known ?? "Sorry, the offers could not be sent. Please try again.",
      };
    }
    revalidatePath("/staff/offers");
    const r = data as { sent: number; skipped: number };
    return { sent: r.sent, skipped: r.skipped };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[offers:send] unexpected", error);
    return { error: "Sorry, the offers could not be sent. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Manager: offer settings
// ---------------------------------------------------------------------------
export type TemplateState = { error?: string; saved?: boolean };

export async function updateOfferTemplate(
  _prev: TemplateState,
  formData: FormData,
): Promise<TemplateState> {
  try {
    const manager = await requireManager();
    const key = String(formData.get("template")) as OfferTemplateKey;
    if (!KEYS.includes(key)) return { error: errors.template_not_found };
    const name = String(formData.get("name") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    const pounds = Number(
      String(formData.get("value") ?? "").replace(/^£/, ""),
    );
    const activateDays = Number(formData.get("activateDays"));
    const useDays = Number(formData.get("useDays"));
    const bad = offerWordingProblem(`${name} ${message}`);
    if (bad) {
      return {
        error: `"${bad}" can't be used. Offers must never name or imply Botox or any prescription-only medicine.`,
      };
    }
    if (!Number.isFinite(pounds) || !Number.isInteger(Math.round(pounds * 100)))
      return { error: errors.invalid_value };
    const { error } = await createAdminClient().rpc("update_offer_template", {
      p_key: key,
      p_staff_id: manager.id,
      p_name: name,
      p_message: message,
      p_value_pence: Math.round(pounds * 100),
      p_activate_days: Number.isInteger(activateDays) ? activateDays : -1,
      p_use_days: Number.isInteger(useDays) ? useDays : -1,
    });
    if (error) {
      const known = errors[code(error)];
      if (!known) console.error("[offers:template]", error);
      return { error: known ?? "Could not save. Please try again." };
    }
    revalidatePath("/staff/offers", "layout");
    return { saved: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[offers:template] unexpected", error);
    return { error: "Could not save. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Patient: activate an offer
// ---------------------------------------------------------------------------
export type ActivateState = { error?: string; useBy?: string };

export async function activateOffer(
  _prev: ActivateState,
  formData: FormData,
): Promise<ActivateState> {
  try {
    const patient = await getCurrentPatient();
    if (!patient) return { error: "Please sign in again." };
    const { data, error } = await createAdminClient().rpc("activate_offer", {
      p_patient_id: patient.id, // always the signed-in patient, never from the form
      p_offer_id: String(formData.get("offerId") ?? ""),
    });
    if (error) {
      const known = errors[code(error)];
      if (!known) console.error("[offers:activate]", error);
      return { error: known ?? "Sorry, that didn't work. Please try again." };
    }
    revalidatePath("/offers");
    revalidatePath("/card");
    return { useBy: String(data) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[offers:activate] unexpected", error);
    return { error: "Sorry, that didn't work. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Manager: a personal offer for one patient (no stamps on the visit it's used)
// ---------------------------------------------------------------------------
export type PersonalState = { error?: string; sent?: boolean };

export async function sendPersonalOffer(
  _prev: PersonalState,
  formData: FormData,
): Promise<PersonalState> {
  try {
    const { staff, site } = await requireStaffAndSite();
    if (staff.role !== "manager") return { error: errors.manager_only };
    // Step 2 must have been shown and confirmed.
    if (formData.get("confirmed") !== "yes")
      return { error: "Please check the summary and confirm before sending." };
    const patientId = String(formData.get("patient") ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(patientId))
      return { error: errors.patient_not_found };
    const name = String(formData.get("name") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    const bad = offerWordingProblem(`${name} ${message}`);
    if (bad)
      return { error: `The wording can't mention "${bad}". Please change it.` };
    const valuePence = parsePounds(String(formData.get("amount") ?? ""));
    if (valuePence === null || valuePence < 100 || valuePence > 50000)
      return { error: errors.invalid_value };
    const activateDays = Number(formData.get("activateDays"));
    const useDays = Number(formData.get("useDays"));
    if (
      ![activateDays, useDays].every(
        (d) => Number.isInteger(d) && d >= 1 && d <= 365,
      )
    ) {
      return { error: errors.invalid_days };
    }
    const { error } = await createAdminClient().rpc("send_custom_offer", {
      p_staff_id: staff.id,
      p_site_id: site.id,
      p_patient_id: patientId,
      p_name: name,
      p_message: message,
      p_value_pence: valuePence,
      p_activate_days: activateDays,
      p_use_days: useDays,
    });
    if (error) {
      const known = errors[code(error)];
      if (!known) console.error("[offers:personal]", error);
      return {
        error: known ?? "Sorry, the offer could not be sent. Please try again.",
      };
    }
    revalidatePath("/staff", "layout");
    return { sent: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[offers:personal] unexpected", error);
    return { error: "Sorry, the offer could not be sent. Please try again." };
  }
}
