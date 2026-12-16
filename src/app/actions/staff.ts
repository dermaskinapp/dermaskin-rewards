"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  listSites,
  rememberSite,
  requireManager,
  requireStaff,
  requireStaffAndSite,
} from "@/lib/auth/staff";
import { verifyQrToken } from "@/lib/qr";
import {
  findPatientByMemberCode,
  getVisitContext,
  searchPatients,
  type PatientRow,
} from "@/lib/staff-data";
import { parsePounds, previewVisit } from "@/lib/visit";

// ---------------------------------------------------------------------------
// Site for this device
// ---------------------------------------------------------------------------
// Saves the site only; the page then navigates, so the next request carries the
// new cookie (a redirect here would render /staff with the old cookie).
export async function chooseSite(slug: string): Promise<boolean> {
  await requireStaff();
  if (!(await listSites()).some((s) => s.slug === slug)) return false;
  await rememberSite(slug);
  revalidatePath("/staff", "layout"); // forget pages remembered under the old site
  return true;
}

// ---------------------------------------------------------------------------
// Finding the patient
// ---------------------------------------------------------------------------
export type SearchState = {
  query?: string;
  results?: PatientRow[];
  message?: string;
};

export async function findPatients(
  _prev: SearchState,
  formData: FormData,
): Promise<SearchState> {
  await requireStaff();
  const query = String(formData.get("q") ?? "").trim();
  if (query.length < 2)
    return {
      query,
      message: "Type at least 2 letters, a mobile number or a member code.",
    };
  const results = await searchPatients(query);
  return {
    query,
    results,
    message: results.length ? undefined : "No patients found.",
  };
}

export type ScanResult =
  | { ok: true; patientId: string }
  | { ok: false; message: string };

export async function lookupQr(token: string): Promise<ScanResult> {
  await requireStaff();
  const check = verifyQrToken(token);
  if (!check.ok) {
    return {
      ok: false,
      message:
        check.reason === "expired"
          ? "That QR code has expired. Ask the patient to open their QR code again."
          : "That isn't a Dermaskin Rewards QR code.",
    };
  }
  const patientId = await findPatientByMemberCode(check.memberCode);
  return patientId
    ? { ok: true, patientId }
    : { ok: false, message: "No patient found for that QR code." };
}

// ---------------------------------------------------------------------------
// Recording a visit
// ---------------------------------------------------------------------------
export type VisitDone = {
  stampsGiven: number;
  stampsEarned: number;
  capped: boolean;
  totalPence: number;
  discountPence: number;
  paidPence: number;
  rewardsIssued: number;
  onCard: number;
  managerCodeUsed: boolean;
  thankYouVoucherTo: string | null;
  redeemed: string[];
};

export type VisitState = { error?: string; done?: VisitDone };

const visitErrors: Record<string, string> = {
  invalid_total: "Please enter today's total before discounts.",
  staff_not_allowed: "Your staff login is not active.",
  site_not_found: "Please choose your site again.",
  patient_not_found: "Patient not found.",
  reward_not_available:
    "One of the rewards is no longer available (used or expired). Reload and try again.",
  offer_not_available:
    "One of the offers is no longer available (used or expired). Reload and try again.",
  voucher_not_available:
    "One of the vouchers is no longer available (used or expired). Reload and try again.",
  voucher_minimum_not_met:
    "Referral vouchers need a treatment of £120 or more before discounts.",
  voucher_treatment_not_confirmed:
    "Please confirm the voucher is used on a treatment (not products or prescription medication).",
  new_patient_not_confirmed:
    "Please confirm this is a new patient (checked in Fresha) to use the welcome coupon.",
  manager_code_required: "More than 5 stamps needs the manager code.",
  manager_code_locked: "Too many wrong manager codes. Please wait 15 minutes.",
};

function errorCode(error: unknown): string {
  if (error && typeof error === "object" && "message" in error)
    return String((error as { message: unknown }).message);
  return "";
}

export async function recordVisit(
  _prev: VisitState,
  formData: FormData,
): Promise<VisitState> {
  try {
    const { staff, site } = await requireStaffAndSite();
    const patientId = String(formData.get("patientId") ?? "");
    const totalPence = parsePounds(String(formData.get("total") ?? ""));
    if (totalPence === null) return { error: visitErrors.invalid_total };

    const ids = (name: string) =>
      formData.getAll(name).map(String).filter(Boolean);
    const rewardIds = ids("reward");
    const offerIds = ids("offer");
    const voucherIds = ids("voucher");
    const managerCode =
      String(formData.get("managerCode") ?? "").trim() || null;

    // Recompute with server data to decide if the manager code is needed.
    const context = await getVisitContext(patientId);
    if (!context) return { error: visitErrors.patient_not_found };
    const chosen = context.items.filter(
      (i) =>
        rewardIds.includes(i.id) ||
        offerIds.includes(i.id) ||
        voucherIds.includes(i.id),
    );
    const preview = previewVisit({
      totalPence,
      items: chosen,
      stampsToday: context.stampsToday,
      stampsTotal: context.patient.stampsTotal,
    });

    const admin = createAdminClient();
    if (preview.needsManagerCode) {
      if (!managerCode) return { error: visitErrors.manager_code_required };
      const { data: ok, error } = await admin.rpc("try_manager_code", {
        p_staff_id: staff.id,
        p_site_id: site.id,
        p_code: managerCode,
      });
      if (error)
        return {
          error:
            visitErrors[errorCode(error)] ??
            "Could not check the manager code.",
        };
      if (!ok) return { error: "That manager code is wrong." };
    }

    const { data, error } = await admin.rpc("record_visit", {
      p_patient_id: patientId,
      p_site_id: site.id,
      p_staff_id: staff.id,
      p_total_pence: totalPence,
      p_reward_ids: rewardIds,
      p_offer_ids: offerIds,
      p_voucher_ids: voucherIds,
      p_confirmed_new_patient: formData.get("confirmedNewPatient") === "on",
      p_voucher_treatment_confirmed: formData.get("voucherTreatment") === "on",
      p_manager_code: preview.needsManagerCode ? managerCode : null,
    });
    if (error) {
      const known = visitErrors[errorCode(error)];
      if (!known) console.error("[staff:recordVisit]", error);
      return {
        error:
          known ?? "Sorry, the visit could not be saved. Please try again.",
      };
    }

    const r = data as Record<string, unknown>;
    // Forget remembered staff screens so this patient's page shows fresh
    // numbers (stamps today, used rewards) next time it is opened.
    revalidatePath("/staff", "layout");
    return {
      done: {
        stampsGiven: r.stamps_given as number,
        stampsEarned: r.stamps_earned as number,
        capped: r.capped as boolean,
        totalPence: r.total_pence as number,
        discountPence: r.discount_pence as number,
        paidPence: r.paid_pence as number,
        rewardsIssued: r.rewards_issued as number,
        onCard: r.on_card as number,
        managerCodeUsed: r.manager_code_used as boolean,
        thankYouVoucherTo: (r.thank_you_voucher_to as string | null) ?? null,
        redeemed: chosen.map((i) => i.label),
      },
    };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[staff:recordVisit] unexpected", error);
    return { error: "Sorry, the visit could not be saved. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Manager code (manager only)
// ---------------------------------------------------------------------------
export type CodeState = { error?: string; saved?: boolean };

export async function changeManagerCode(
  _prev: CodeState,
  formData: FormData,
): Promise<CodeState> {
  try {
    const manager = await requireManager();
    const code = String(formData.get("code") ?? "").trim();
    const confirm = String(formData.get("confirm") ?? "").trim();
    if (!/^\d{6,10}$/.test(code))
      return { error: "The code must be 6 to 10 digits." };
    if (
      /^(\d)\1+$/.test(code) ||
      "01234567890".includes(code) ||
      "09876543210".includes(code)
    ) {
      return { error: "Please choose a code that is harder to guess." };
    }
    if (code !== confirm) return { error: "The two codes don't match." };
    const admin = createAdminClient();
    const { error } = await admin.rpc("set_manager_code", {
      new_code: code,
      changed_by: manager.id,
    });
    if (error) return { error: "Could not save the code. Please try again." };
    await admin.from("audit_log").insert({
      staff_id: manager.id,
      staff_name: manager.displayName,
      action: "manager_code_changed",
    });
    return { saved: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[staff:changeManagerCode]", error);
    return { error: "Could not save the code. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Refunds and corrections (any staff; reason required; all logged)
// ---------------------------------------------------------------------------
export type CorrectionState = { error?: string; message?: string };

const correctionErrors: Record<string, string> = {
  ...visitErrors,
  reason_required: "Please give a reason (at least 3 letters).",
  invalid_stamps: "Please enter a number of stamps.",
  not_enough_stamps: "The patient doesn't have that many stamps.",
  visit_not_found: "That visit could not be found.",
  already_refunded: "That visit has already been refunded.",
  manager_code_required: "More than 5 paper stamps needs the manager code.",
};

const stampWord = (n: number) => `${n} ${n === 1 ? "stamp" : "stamps"}`;

function rewardNote(r: Record<string, unknown>): string {
  const notes: string[] = [];
  const withdrawn = Number(r.rewards_withdrawn ?? 0);
  const absorbed = Number(r.rewards_absorbed ?? 0);
  if (withdrawn)
    notes.push(
      `${withdrawn === 1 ? "An unused £50 reward was" : `${withdrawn} unused £50 rewards were`} withdrawn.`,
    );
  if (absorbed)
    notes.push(
      `${absorbed === 1 ? "A £50 reward had already been used" : `${absorbed} £50 rewards had already been used`}: the clinic absorbs it (logged).`,
    );
  return notes.length ? ` ${notes.join(" ")}` : "";
}

async function runCorrection(
  label: string,
  run: (
    ctx: Awaited<ReturnType<typeof requireStaffAndSite>>,
  ) => Promise<CorrectionState>,
): Promise<CorrectionState> {
  try {
    const ctx = await requireStaffAndSite();
    const result = await run(ctx);
    if (!result.error) revalidatePath("/staff", "layout");
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error(`[staff:${label}] unexpected`, error);
    return { error: "Sorry, that could not be saved. Please try again." };
  }
}

function rpcError(label: string, error: unknown): CorrectionState {
  const known = correctionErrors[errorCode(error)];
  if (!known) console.error(`[staff:${label}]`, error);
  return {
    error: known ?? "Sorry, that could not be saved. Please try again.",
  };
}

const readReason = (formData: FormData) =>
  String(formData.get("reason") ?? "").trim();

export async function refundVisit(
  _prev: CorrectionState,
  formData: FormData,
): Promise<CorrectionState> {
  return runCorrection("refundVisit", async ({ staff, site }) => {
    const reason = readReason(formData);
    if (reason.length < 3) return { error: correctionErrors.reason_required };
    const { data, error } = await createAdminClient().rpc("refund_visit", {
      p_visit_id: String(formData.get("visitId") ?? ""),
      p_site_id: site.id,
      p_staff_id: staff.id,
      p_reason: reason,
    });
    if (error) return rpcError("refundVisit", error);
    const r = data as Record<string, unknown>;
    const thankYou =
      r.thank_you_voucher === "withdrawn"
        ? " The referrer's unused £20 thank-you voucher was withdrawn."
        : r.thank_you_voucher === "absorbed"
          ? " The referrer had already used their £20 thank-you voucher: the clinic absorbs it (logged)."
          : "";
    return {
      message:
        `Visit refunded. ${stampWord(Number(r.stamps_removed))} removed; card now ${r.on_card}/10.` +
        rewardNote(r) +
        thankYou,
    };
  });
}

export async function removeStamps(
  _prev: CorrectionState,
  formData: FormData,
): Promise<CorrectionState> {
  return runCorrection("removeStamps", async ({ staff, site }) => {
    const reason = readReason(formData);
    const count = Number(formData.get("stamps"));
    if (!Number.isInteger(count) || count < 1)
      return { error: correctionErrors.invalid_stamps };
    if (reason.length < 3) return { error: correctionErrors.reason_required };
    const { data, error } = await createAdminClient().rpc("remove_stamps", {
      p_patient_id: String(formData.get("patientId") ?? ""),
      p_site_id: site.id,
      p_staff_id: staff.id,
      p_stamps: count,
      p_reason: reason,
    });
    if (error) return rpcError("removeStamps", error);
    const r = data as Record<string, unknown>;
    return {
      message: `${stampWord(count)} removed; card now ${r.on_card}/10.${rewardNote(r)}`,
    };
  });
}

export async function transferPaperStamps(
  _prev: CorrectionState,
  formData: FormData,
): Promise<CorrectionState> {
  return runCorrection("transferPaperStamps", async ({ staff, site }) => {
    const reason = readReason(formData) || "Transferred from paper card";
    const count = Number(formData.get("stamps"));
    if (!Number.isInteger(count) || count < 1 || count > 30)
      return { error: "Enter between 1 and 30 stamps." };
    const managerCode =
      String(formData.get("managerCode") ?? "").trim() || null;
    const admin = createAdminClient();
    if (count > 5) {
      if (!managerCode)
        return { error: correctionErrors.manager_code_required };
      const { data: ok, error } = await admin.rpc("try_manager_code", {
        p_staff_id: staff.id,
        p_site_id: site.id,
        p_code: managerCode,
      });
      if (error) return rpcError("transferPaperStamps", error);
      if (!ok) return { error: "That manager code is wrong." };
    }
    const { data, error } = await admin.rpc("transfer_paper_stamps", {
      p_patient_id: String(formData.get("patientId") ?? ""),
      p_site_id: site.id,
      p_staff_id: staff.id,
      p_stamps: count,
      p_reason: reason,
      p_manager_code: count > 5 ? managerCode : null,
    });
    if (error) return rpcError("transferPaperStamps", error);
    const r = data as Record<string, unknown>;
    const issued = Number(r.rewards_issued ?? 0);
    return {
      message:
        `${stampWord(count)} added from the paper card; card now ${r.on_card}/10.` +
        (issued
          ? ` Card complete: £50 reward issued${issued > 1 ? ` ×${issued}` : ""}.`
          : "") +
        (r.manager_code_used ? " Manager code used (logged)." : ""),
    };
  });
}
