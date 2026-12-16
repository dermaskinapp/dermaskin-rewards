import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type ContactSite = {
  name: string;
  whatsapp: string | null;
  phone: string | null;
  email: string | null;
  emergency: string | null;
  instagramHandle: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
};

/** One entry per set of contact details; sites sharing details are named together. */
export async function getContactGroups(): Promise<ContactSite[]> {
  const { data } = await createAdminClient()
    .from("sites")
    .select(
      "name, whatsapp_number, phone_number, email, emergency_number, instagram_handle, instagram_url, facebook_url",
    )
    .eq("active", true)
    .order("sort_order");
  const groups = new Map<string, ContactSite>();
  for (const s of data ?? []) {
    const site: ContactSite = {
      name: s.name,
      whatsapp: s.whatsapp_number,
      phone: s.phone_number,
      email: s.email,
      emergency: s.emergency_number,
      instagramHandle: s.instagram_handle,
      instagramUrl: s.instagram_url,
      facebookUrl: s.facebook_url,
    };
    const key = JSON.stringify({ ...site, name: "" });
    const existing = groups.get(key);
    if (existing)
      existing.name = `${existing.name} and ${site.name}`.replace(
        / and (.*) and /,
        ", $1 and ",
      );
    else groups.set(key, site);
  }
  return [...groups.values()];
}
