import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireManager } from "@/lib/auth/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { SiteForm, StaffForm, type SiteRow, type StaffRow } from "./Forms";

export const metadata: Metadata = {
  title: "Staff and sites | Dermaskin Reception",
};

export default function TeamPage() {
  return (
    <main>
      <p>
        <Link
          href="/staff/settings"
          className="inline-flex min-h-11 items-center font-semibold underline"
        >
          ← Settings
        </Link>
      </p>
      <h1 className="text-2xl font-extrabold">Staff and sites</h1>
      <Suspense fallback={<p className="mt-4">Loading…</p>}>
        <Team />
      </Suspense>
    </main>
  );
}

async function Team() {
  const me = await requireManager();
  const admin = createAdminClient();
  const [staff, sites] = await Promise.all([
    admin
      .from("staff")
      .select("id, display_name, email, role, active, user_id")
      .order("active", { ascending: false })
      .order("display_name"),
    admin
      .from("sites")
      .select(
        "id, name, slug, whatsapp_number, phone_number, email, emergency_number, instagram_handle, instagram_url, facebook_url, active",
      )
      .order("sort_order"),
  ]);
  const staffRows: StaffRow[] = (staff.data ?? []).map((s) => ({
    id: s.id,
    name: s.display_name,
    email: s.email,
    role: s.role,
    active: s.active,
    linked: Boolean(s.user_id),
  }));
  const siteRows: SiteRow[] = (sites.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    slug: s.slug,
    whatsapp: s.whatsapp_number ?? "",
    phone: s.phone_number ?? "",
    email: s.email ?? "",
    emergency: s.emergency_number ?? "",
    instagramHandle: s.instagram_handle ?? "",
    instagramUrl: s.instagram_url ?? "",
    facebookUrl: s.facebook_url ?? "",
    active: s.active,
  }));

  return (
    <>
      <section className="mt-5" aria-labelledby="staff-heading">
        <h2 id="staff-heading" className="text-xl font-extrabold">
          Staff logins
        </h2>
        <p className="text-base">
          Staff sign in with their email and a code, like patients. Removing a
          login stops it working straight away; its history stays in the audit
          log.
        </p>
        <div className="mt-3 space-y-3">
          {staffRows.map((s) => (
            <StaffForm key={s.id} staff={s} isMe={s.id === me.id} />
          ))}
        </div>
        <h3 className="mt-5 text-lg font-bold">Add a login</h3>
        <div className="mt-2">
          <StaffForm />
        </div>
      </section>

      <section className="mt-10" aria-labelledby="sites-heading">
        <h2 id="sites-heading" className="text-xl font-extrabold">
          Sites
        </h2>
        <p className="text-base">
          Contact details here appear on the patients&apos; Contact and
          Emergency screens.
        </p>
        <div className="mt-3 space-y-3">
          {siteRows.map((s) => (
            <SiteForm key={s.id} site={s} />
          ))}
        </div>
        <h3 className="mt-5 text-lg font-bold">Add a site</h3>
        <div className="mt-2">
          <SiteForm />
        </div>
      </section>
    </>
  );
}
