import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, Notice } from "@/components/ui";
import { normaliseReferralCode } from "@/lib/signup";
import { referrerFirstName } from "@/lib/referrals";
import { JoinForm } from "./JoinForm";

export const metadata: Metadata = { title: "Join | Dermaskin Rewards" };

export default function JoinPage({ searchParams }: PageProps<"/join">) {
  return (
    <AuthShell title="Join Dermaskin Rewards">
      <Suspense fallback={<JoinForm referralCode={null} />}>
        <JoinContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function JoinContent({
  searchParams,
}: {
  searchParams: PageProps<"/join">["searchParams"];
}) {
  const params = await searchParams;
  const ref = normaliseReferralCode(
    typeof params.ref === "string" ? params.ref : null,
  );
  const inviter = ref ? await referrerFirstName(ref) : null;

  return (
    <>
      {params.finish ? (
        <Notice>
          You&apos;re signed in. Please add your details to finish joining.
        </Notice>
      ) : null}
      {inviter ? (
        <div className="mb-6 rounded-2xl bg-tint p-4 text-center">
          <p className="text-lg font-bold">{inviter} invited you</p>
          <p className="mt-1 text-base">
            Join now and get a <strong>£20 welcome coupon</strong> for your
            first treatment of £120 or more.
          </p>
        </div>
      ) : (
        <p className="mb-6 text-center text-base">
          Collect a stamp for every £80 you spend. Ten stamps and you get £50
          off.
        </p>
      )}
      <JoinForm referralCode={inviter ? ref : null} />
    </>
  );
}
