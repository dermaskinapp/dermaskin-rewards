import Link from "next/link";
import { Butterfly } from "./Butterfly";

/** Small brand bar at the top of the patient screens. */
export function PatientHeader() {
  return (
    <Link
      href="/card"
      className="mb-4 flex min-h-11 items-center gap-2 self-start"
      aria-label="Dermaskin Rewards: my card"
    >
      <Butterfly size={28} className="text-sage" />
      <span className="font-heading text-xl font-extrabold">
        <span className="text-navy">derma</span>
        <span className="text-sage-dark">skin</span>
      </span>
    </Link>
  );
}
