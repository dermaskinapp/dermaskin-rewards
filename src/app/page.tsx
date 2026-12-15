import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Butterfly } from "@/components/Butterfly";
import { PrimaryLink, SecondaryLink } from "@/components/ui";
import { getCurrentPatient } from "@/lib/auth/patient";
import { getCurrentStaff } from "@/lib/auth/staff";

// Already signed in (e.g. opening the installed app): go straight in.
async function SendSignedInPeopleIn() {
  if (await getCurrentStaff()) redirect("/staff");
  if (await getCurrentPatient()) redirect("/card");
  return null;
}

async function DeletedNotice({
  searchParams,
}: {
  searchParams: PageProps<"/">["searchParams"];
}) {
  if (!(await searchParams).deleted) return null;
  return (
    <p
      className="mt-6 max-w-sm rounded-xl bg-tint px-4 py-3 text-base"
      role="status"
    >
      Your account and its details have been deleted.
    </p>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <Butterfly size={72} className="text-sage" />
      <h1 className="mt-4 text-4xl font-extrabold tracking-tight">
        <span className="text-navy">derma</span>
        <span className="text-sage-dark">skin</span>
      </h1>
      <p className="mt-1 text-lg font-semibold text-sage-dark">Rewards</p>
      <Suspense fallback={null}>
        <DeletedNotice searchParams={searchParams} />
      </Suspense>

      <div className="mt-10 w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm">
        <p className="text-base">
          Collect a stamp for every £80 you spend. Ten stamps and you get £50
          off.
        </p>
        <div className="mt-6 space-y-3">
          <PrimaryLink href="/join">Join now</PrimaryLink>
          <SecondaryLink href="/sign-in">Sign in</SecondaryLink>
        </div>
      </div>

      <p className="mt-8 text-base">
        <Link
          href="/contact"
          className="inline-flex min-h-11 items-center font-semibold underline"
        >
          Contact us
        </Link>
        {" · "}
        <Link
          href="/install"
          className="inline-flex min-h-11 items-center font-semibold underline"
        >
          Install the app
        </Link>
        {" · "}
        <Link
          href="/emergency"
          className="inline-flex min-h-11 items-center font-semibold text-emergency underline"
        >
          Emergency
        </Link>
      </p>
      <Suspense fallback={null}>
        <SendSignedInPeopleIn />
      </Suspense>
    </main>
  );
}
