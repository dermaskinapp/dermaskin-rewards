import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PatientHeader } from "@/components/PatientHeader";
import { PatientTabs } from "@/components/PatientTabs";
import { getCurrentPatient } from "@/lib/auth/patient";
import { formatPence } from "@/lib/money";
import { friendStatusText, inviteMessage } from "@/lib/referral-text";
import { getMyReferrals } from "@/lib/referrals";
import { siteUrl } from "@/lib/site-url";
import { ShareButtons } from "./ShareButtons";

export const metadata: Metadata = {
  title: "Refer a friend | Dermaskin Rewards",
};

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/London",
});

export default function ReferPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-24">
      <PatientHeader />
      <h1 className="text-2xl font-extrabold">Give £20, get £20</h1>
      <p className="mt-1 text-base">
        Invite friends to Dermaskin. They get £20 off their first treatment, and
        you get £20 when they use it.
      </p>
      <Suspense fallback={<p className="mt-4">Loading…</p>}>
        <Refer />
      </Suspense>
    </main>
  );
}

async function Refer() {
  const patient = await getCurrentPatient();
  if (!patient) redirect("/sign-in");
  const referrals = await getMyReferrals(patient.id);
  if (!referrals) redirect("/sign-in");
  const link = `${await siteUrl()}/r/${referrals.code}`;
  const { friends, earnedPence } = referrals;

  return (
    <>
      <section
        className="mt-6 rounded-2xl bg-white p-5 shadow-sm"
        aria-labelledby="link-heading"
      >
        <h2 id="link-heading" className="text-lg font-bold">
          Your invite link
        </h2>
        <p
          className="mt-2 break-all rounded-xl bg-tint px-3 py-3 font-mono text-base"
          data-testid="invite-link"
        >
          {link}
        </p>
        <ShareButtons link={link} message={inviteMessage(link)} />
      </section>

      <section className="mt-6" aria-labelledby="friends-heading">
        <h2 id="friends-heading" className="text-lg font-bold">
          Your referrals
        </h2>
        <dl className="mt-2 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white p-4 text-center">
            <dt className="text-sm">Friends joined</dt>
            <dd className="text-3xl font-extrabold">{friends.length}</dd>
          </div>
          <div className="rounded-xl bg-white p-4 text-center">
            <dt className="text-sm">You&apos;ve earned</dt>
            <dd className="text-3xl font-extrabold">
              {formatPence(earnedPence)}
            </dd>
          </div>
        </dl>
        {friends.length ? (
          <ul className="mt-3 space-y-2">
            {friends.map((f, i) => (
              <li key={i} className="rounded-xl bg-white px-4 py-3">
                <p className="font-bold">
                  A friend joined on {date.format(new Date(f.joinedAt))}
                </p>
                <p className="text-sm">{friendStatusText[f.status]}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-base">
            No friends have joined with your link yet.
          </p>
        )}
        {earnedPence ? (
          <p className="mt-2 text-sm">
            Thank-you vouchers appear under &ldquo;Ready to use&rdquo; on your
            card.
          </p>
        ) : null}
      </section>

      <section
        className="mt-6 rounded-2xl bg-tint p-4"
        aria-labelledby="rules-heading"
      >
        <h2 id="rules-heading" className="text-lg font-bold">
          How it works
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
          <li>
            Your friend joins using your link and gets a £20 welcome coupon.
          </li>
          <li>
            They can use it at their first visit as a new Dermaskin patient.
          </li>
          <li>
            When they use it, you automatically get a £20 thank-you voucher.
          </li>
          <li>
            Both are for a treatment of £120 or more before discounts (not
            products or prescription medication) and expire 3 months after
            they&apos;re issued.
          </li>
          <li>
            They still collect stamps on what they pay. There&apos;s no limit on
            how many friends you can invite.
          </li>
        </ul>
      </section>

      <PatientTabs current="/refer" />
    </>
  );
}
