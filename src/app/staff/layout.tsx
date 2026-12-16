import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions/auth";
import { Butterfly } from "@/components/Butterfly";
import { getStaffSite, requireStaff } from "@/lib/auth/staff";

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-navy text-white">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <Link
            href="/staff"
            className="flex min-h-11 items-center gap-2 font-heading text-lg font-extrabold"
          >
            <Butterfly size={26} className="text-white" />
            Reception
          </Link>
          <Suspense fallback={null}>
            <StaffNav />
          </Suspense>
        </div>
      </header>
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-5">
        {children}
      </div>
    </div>
  );
}

async function StaffNav() {
  const staff = await requireStaff();
  const site = await getStaffSite();
  return (
    <nav
      className="ml-auto flex flex-wrap items-center gap-x-4 text-sm"
      aria-label="Staff"
    >
      <span>
        {staff.displayName}
        {site ? ` · ${site.name}` : ""}
      </span>
      <Link href="/staff/site" className="flex min-h-11 items-center underline">
        Change site
      </Link>
      {staff.role === "manager" ? (
        <>
          <Link
            href="/staff/offers"
            className="flex min-h-11 items-center underline"
          >
            Offers
          </Link>
          <Link
            href="/staff/audit"
            className="flex min-h-11 items-center underline"
          >
            Audit log
          </Link>
          <Link
            href="/staff/settings"
            className="flex min-h-11 items-center underline"
          >
            Settings
          </Link>
        </>
      ) : null}
      <form action={signOut}>
        <button type="submit" className="min-h-11 underline">
          Sign out
        </button>
      </form>
    </nav>
  );
}
