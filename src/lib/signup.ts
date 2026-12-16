// Checks and tidies the sign-up form. Runs on the server (never trust the
// browser), and again just before the patient record is created.

export type SignupDetails = {
  fullName: string;
  mobile: string; // "07700 900123"
  email: string; // lower case
  dateOfBirth: string; // YYYY-MM-DD
  marketingOptIn: boolean;
  referralCode: string | null;
};

export type SignupResult =
  | { ok: true; data: SignupDetails }
  | { ok: false; errors: Partial<Record<keyof SignupDetails, string>> };

/** UK mobile in any common format -> "07xxx xxxxxx", or null if not valid. */
export function normaliseUkMobile(input: string): string | null {
  let digits = input.replace(/[\s()-]/g, "");
  if (digits.startsWith("+44")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("0044")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("44") && digits.length === 12)
    digits = "0" + digits.slice(2);
  if (!/^07\d{9}$/.test(digits)) return null;
  return `${digits.slice(0, 5)} ${digits.slice(5)}`;
}

export function normaliseEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  if (email.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

/** Accepts YYYY-MM-DD (what date inputs send). Must be a real past date. */
export function parseDateOfBirth(
  input: string,
  today = new Date(),
): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== mo - 1 ||
    date.getUTCDate() !== d
  )
    return null;
  if (y < 1900 || date.getTime() > today.getTime()) return null;
  return m[0];
}

export function normaliseReferralCode(
  input: string | null | undefined,
): string | null {
  const code = (input ?? "").trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(code) ? code : null;
}

export function parseSignup(input: {
  fullName?: unknown;
  mobile?: unknown;
  email?: unknown;
  dateOfBirth?: unknown;
  marketingOptIn?: unknown;
  referralCode?: unknown;
}): SignupResult {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const errors: Partial<Record<keyof SignupDetails, string>> = {};

  const fullName = str(input.fullName).trim().replace(/\s+/g, " ");
  if (fullName.length < 2 || fullName.length > 120)
    errors.fullName = "Please enter your full name.";

  const mobile = normaliseUkMobile(str(input.mobile));
  if (!mobile)
    errors.mobile = "Please enter a UK mobile number, e.g. 07700 900123.";

  const email = normaliseEmail(str(input.email));
  if (!email) errors.email = "Please enter a valid email address.";

  const dateOfBirth = parseDateOfBirth(str(input.dateOfBirth));
  if (!dateOfBirth) errors.dateOfBirth = "Please enter your date of birth.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    data: {
      fullName,
      mobile: mobile!,
      email: email!,
      dateOfBirth: dateOfBirth!,
      // Only an explicit tick counts as consent.
      marketingOptIn:
        input.marketingOptIn === true || input.marketingOptIn === "on",
      referralCode: normaliseReferralCode(str(input.referralCode)),
    },
  };
}
