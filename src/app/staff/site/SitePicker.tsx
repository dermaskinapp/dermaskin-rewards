"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { chooseSite } from "@/app/actions/staff";
import type { StaffSite } from "@/lib/auth/staff";

export function SitePicker({
  sites,
  current,
}: {
  sites: StaffSite[];
  current: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  return (
    <>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {sites.map((s) => (
          <button
            key={s.slug}
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!(await chooseSite(s.slug))) return setError(true);
                // On the reception screen itself: redraw in place. Elsewhere: go there.
                if (pathname === "/staff") router.refresh();
                else router.replace("/staff");
              })
            }
            className={`min-h-16 rounded-2xl border-2 px-5 text-xl font-bold disabled:opacity-60 ${
              current === s.slug
                ? "border-navy bg-navy text-white"
                : "border-navy bg-white text-navy"
            }`}
          >
            {s.name}
          </button>
        ))}
      </div>
      {error ? (
        <p className="mt-3 text-emergency" role="alert">
          Couldn&apos;t save the site. Please try again.
        </p>
      ) : null}
    </>
  );
}
