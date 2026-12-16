import Link from "next/link";

// Bottom tabs for the patient app.
const TABS = [
  { href: "/card", label: "Card" },
  { href: "/offers", label: "Offers" },
  { href: "/refer", label: "Refer" },
  { href: "/contact", label: "Contact" },
] as const;

export function PatientTabs({
  current,
  badge,
}: {
  current: (typeof TABS)[number]["href"];
  badge?: number;
}) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-navy/10 bg-white pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-md">
        {TABS.map((t) => (
          <li key={t.href} className="flex-1">
            <Link
              href={t.href}
              aria-current={current === t.href ? "page" : undefined}
              className={`flex min-h-14 items-center justify-center gap-1 text-base font-bold ${
                current === t.href ? "text-navy" : "text-navy/70"
              }`}
            >
              <span
                className={
                  current === t.href
                    ? "underline decoration-sage decoration-4 underline-offset-8"
                    : ""
                }
              >
                {t.label}
              </span>
              {t.href === "/offers" && badge ? (
                <span
                  className="rounded-full bg-emergency px-2 text-sm text-white"
                  aria-label={`${badge} waiting`}
                >
                  {badge}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
