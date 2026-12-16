import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { BOOKING_URL } from "@/content/contact";
import { PatientHeader } from "@/components/PatientHeader";
import { PatientTabs } from "@/components/PatientTabs";
import { telHref, whatsappChatUrl } from "@/lib/phone";
import { getContactGroups } from "@/lib/sites";

export const metadata: Metadata = { title: "Contact us | Dermaskin Rewards" };

export default function ContactPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-24">
      <PatientHeader />
      <h1 className="text-2xl font-extrabold">Contact us</h1>
      <Suspense fallback={<p className="mt-4">Loading…</p>}>
        <Contact />
      </Suspense>
      <PatientTabs current="/contact" />
    </main>
  );
}

function Row({
  href,
  label,
  detail,
  external,
}: {
  href: string;
  label: string;
  detail: string;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="flex min-h-16 items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3 shadow-sm"
    >
      <span>
        <span className="block text-lg font-bold">{label}</span>
        <span className="block text-base">{detail}</span>
      </span>
      <span aria-hidden className="text-2xl">
        ›
      </span>
    </a>
  );
}

function SocialLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-navy shadow-sm"
    >
      {children}
    </a>
  );
}

async function Contact() {
  const groups = await getContactGroups();
  return (
    <>
      {BOOKING_URL ? (
        <a
          href={BOOKING_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex min-h-14 w-full items-center justify-center rounded-xl bg-navy text-lg font-bold text-white"
        >
          Book online
        </a>
      ) : null}
      {groups.map((g) => (
        <section key={g.name} className="mt-5" aria-label={g.name}>
          {groups.length > 1 || g.name.includes(" and ") ? (
            <h2 className="mb-2 text-lg font-bold">{g.name}</h2>
          ) : null}
          <ul className="space-y-3">
            {g.whatsapp ? (
              <li>
                <Row
                  href={whatsappChatUrl(g.whatsapp)}
                  label="WhatsApp"
                  detail={g.whatsapp}
                  external
                />
              </li>
            ) : null}
            {g.email ? (
              <li>
                <Row
                  href={`mailto:${g.email}`}
                  label="Email"
                  detail={g.email}
                />
              </li>
            ) : null}
            {g.phone ? (
              <li>
                <Row href={telHref(g.phone)} label="Phone" detail={g.phone} />
              </li>
            ) : null}
            <li>
              <Link
                href="/emergency"
                className="flex min-h-16 items-center justify-between gap-3 rounded-2xl bg-emergency px-5 py-3 text-white shadow-sm"
              >
                <span>
                  <span className="block text-lg font-bold">Emergency</span>
                  <span className="block text-base">
                    Problem after a treatment?
                  </span>
                </span>
                <span aria-hidden className="text-2xl">
                  ›
                </span>
              </Link>
            </li>
          </ul>
          {g.instagramUrl || g.facebookUrl ? (
            <div className="mt-5 flex items-center gap-3">
              {g.instagramUrl ? (
                <SocialLink
                  href={g.instagramUrl}
                  label={`Instagram ${g.instagramHandle ?? ""}`.trim()}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden
                  >
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle
                      cx="17.5"
                      cy="6.5"
                      r="1"
                      fill="currentColor"
                      stroke="none"
                    />
                  </svg>
                </SocialLink>
              ) : null}
              {g.facebookUrl ? (
                <SocialLink href={g.facebookUrl} label="Facebook">
                  <svg
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="currentColor"
                    aria-hidden
                  >
                    <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.6V21h2.9z" />
                  </svg>
                </SocialLink>
              ) : null}
              {g.instagramHandle ? (
                <span className="text-sm">{g.instagramHandle}</span>
              ) : null}
            </div>
          ) : null}
        </section>
      ))}
    </>
  );
}
