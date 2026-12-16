"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireManager } from "@/lib/auth/staff";
import { createAdminClient } from "@/lib/supabase/admin";

export type TeamState = { error?: string; saved?: string };

const errors: Record<string, string> = {
  manager_only: "Only the manager can do this.",
  invalid_name: "Please enter a name (2 to 40 characters).",
  invalid_email: "Please enter a valid email address.",
  email_taken: "That email already has a staff login.",
  email_is_patient:
    "That email belongs to a patient account. Staff need their own work email.",
  staff_not_found: "That login no longer exists.",
  last_manager: "There must always be at least one active manager.",
  not_yourself: "You can't remove or demote your own login.",
  invalid_slug:
    "The short name can only use lower-case letters, numbers and dashes (e.g. cardiff).",
  slug_taken: "Another site already uses that short name.",
  invalid_url: "Instagram and Facebook links must start with https://",
  site_not_found: "That site no longer exists.",
  last_site: "At least one site must stay open.",
};

function code(error: unknown) {
  return error && typeof error === "object" && "message" in error
    ? String((error as { message: unknown }).message)
    : "";
}

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optionalId = (f: FormData, k: string) =>
  /^[0-9a-f-]{36}$/i.test(text(f, k)) ? text(f, k) : null;

async function run(
  label: string,
  fn: (managerId: string) => Promise<TeamState>,
): Promise<TeamState> {
  try {
    const manager = await requireManager();
    const result = await fn(manager.id);
    if (!result.error) revalidatePath("/staff", "layout");
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error(`[team:${label}] unexpected`, error);
    return { error: "Could not save. Please try again." };
  }
}

export async function saveStaff(
  _prev: TeamState,
  formData: FormData,
): Promise<TeamState> {
  return run("staff", async (managerId) => {
    const id = optionalId(formData, "id");
    const { error } = await createAdminClient().rpc("save_staff", {
      p_manager_id: managerId,
      p_staff_id: id,
      p_display_name: text(formData, "name"),
      p_email: text(formData, "email"),
      p_role: text(formData, "role") === "manager" ? "manager" : "receptionist",
      p_active: id ? text(formData, "active") === "yes" : true,
    });
    if (error) {
      const known = errors[code(error)];
      if (!known) console.error("[team:staff]", error);
      return { error: known ?? "Could not save. Please try again." };
    }
    return {
      saved: id
        ? "Saved."
        : "Login added. They sign in with their email and a code.",
    };
  });
}

export async function saveSite(
  _prev: TeamState,
  formData: FormData,
): Promise<TeamState> {
  return run("site", async (managerId) => {
    const id = optionalId(formData, "id");
    const { error } = await createAdminClient().rpc("save_site", {
      p_manager_id: managerId,
      p_site_id: id,
      p_name: text(formData, "name"),
      p_slug:
        text(formData, "slug") ||
        text(formData, "name")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
      p_whatsapp: text(formData, "whatsapp"),
      p_phone: text(formData, "phone"),
      p_email: text(formData, "email"),
      p_emergency: text(formData, "emergency"),
      p_instagram_handle: text(formData, "instagramHandle"),
      p_instagram_url: text(formData, "instagramUrl"),
      p_facebook_url: text(formData, "facebookUrl"),
      p_active: id ? text(formData, "active") === "yes" : true,
      p_sort_order: null,
    });
    if (error) {
      const known = errors[code(error)];
      if (!known) console.error("[team:site]", error);
      return { error: known ?? "Could not save. Please try again." };
    }
    return { saved: id ? "Saved." : "Site added." };
  });
}
