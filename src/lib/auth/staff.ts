import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type CurrentStaff = {
  id: string;
  displayName: string;
  role: "receptionist" | "manager";
};
export type StaffSite = { id: string; slug: string; name: string };

const SITE_COOKIE = "ds_site";

/** The signed-in, active staff member, or null. */
export async function getCurrentStaff(): Promise<CurrentStaff | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await createAdminClient()
    .from("staff")
    .select("id, display_name, role")
    .eq("user_id", auth.user.id)
    .eq("active", true)
    .maybeSingle();
  return data
    ? { id: data.id, displayName: data.display_name, role: data.role }
    : null;
}

export async function requireStaff(): Promise<CurrentStaff> {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/sign-in");
  return staff;
}

export async function requireManager(): Promise<CurrentStaff> {
  const staff = await requireStaff();
  if (staff.role !== "manager") redirect("/staff");
  return staff;
}

export async function listSites(): Promise<StaffSite[]> {
  const { data } = await createAdminClient()
    .from("sites")
    .select("id, slug, name")
    .eq("active", true)
    .order("sort_order");
  return data ?? [];
}

/** The site chosen on this device, or null. */
export async function getStaffSite(): Promise<StaffSite | null> {
  const slug = (await cookies()).get(SITE_COOKIE)?.value;
  if (!slug) return null;
  return (await listSites()).find((s) => s.slug === slug) ?? null;
}

export async function requireStaffAndSite() {
  const staff = await requireStaff();
  const site = await getStaffSite();
  if (!site) redirect("/staff"); // the reception screen asks for the site
  return { staff, site };
}

export async function rememberSite(slug: string) {
  (await cookies()).set(SITE_COOKIE, slug, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
