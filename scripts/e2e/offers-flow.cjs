// End-to-end test of step 5 (offers) against LOCAL Supabase (npx supabase db reset first).
// Patients join (one opted in with a birthday this month, one opted out); the
// manager checks the birthday list and approves it; offer settings refuse
// Botox wording; the patient activates the offer; reception can redeem it.
// Needs the app on :3100 with .env.local pointing at local Supabase.
// Run: npm run test:e2e:offers
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, devices } = require("playwright");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

const BASE = process.env.BASE_URL || "http://localhost:3100";
const MAIL = "http://127.0.0.1:54324";
const DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const OUT = process.argv[2] || "/tmp";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (cond, label) => {
  console.log((cond ? "pass: " : "FAIL: ") + label);
  if (!cond) fails++;
};
const sql = (q) =>
  execFileSync("psql", ["-X", "-q", "-t", "-A", DB, "-c", q]).toString().trim();

async function latestCode(email, after) {
  for (let i = 0; i < 40; i++) {
    const r = await (await fetch(`${MAIL}/api/v1/messages?limit=50`)).json();
    const msg = (r.messages || []).find(
      (m) =>
        new Date(m.Created) > after &&
        m.To.some((t) => t.Address.toLowerCase() === email),
    );
    if (msg) {
      const full = await (
        await fetch(`${MAIL}/api/v1/message/${msg.ID}`)
      ).json();
      const m = /\b(\d{6,10})\b/.exec(full.Text || full.HTML);
      if (m) return m[1];
    }
    await sleep(500);
  }
  throw new Error("no email for " + email);
}

async function signIn(page, email) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  const t = new Date(Date.now() - 2000);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: /code/i }).click();
  await page.waitForURL("**/verify");
  await page.getByLabel("Code").fill(await latestCode(email, t));
  await page.getByRole("button", { name: "Continue" }).click();
}

async function chooseSite(page, name) {
  await page.waitForURL(`${BASE}/staff`);
  await page.getByText("Which site are you at?").waitFor();
  await page.getByRole("button", { name, exact: true }).click();
  await page.waitForURL(`${BASE}/staff`);
  await page.getByRole("button", { name: "Start scanning" }).waitFor();
}

async function join(browser, name, mobile, dob, optIn) {
  const email = `${name.split(" ")[0].toLowerCase()}.${Date.now()}@example.com`;
  const page = await (
    await browser.newContext({ ...devices["Pixel 7"] })
  ).newPage();
  await page.goto(`${BASE}/join`, { waitUntil: "networkidle" });
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Mobile number").fill(mobile);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Date of birth").fill(dob);
  if (optIn)
    await page.getByLabel("I'd like to receive offers from Dermaskin").check();
  const t = new Date(Date.now() - 2000);
  await page.getByRole("button", { name: /join/i }).click();
  await page.waitForURL("**/verify");
  await page.getByLabel("Code").fill(await latestCode(email, t));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/card");
  return page;
}

(async () => {
  const browser = await chromium.launch();
  const watch = (p) =>
    p.on("pageerror", (e) => {
      console.log("PAGE ERROR", e.message);
      fails++;
    });
  const month = new Intl.DateTimeFormat("en-GB", {
    month: "2-digit",
    timeZone: "Europe/London",
  }).format(new Date());

  const patient = await join(
    browser,
    "Bea Birthday",
    "07700 900444",
    `1991-${month}-05`,
    true,
  );
  watch(patient);
  await patient.getByText("Offers from Dermaskin:").waitFor();
  check(
    await patient.getByRole("button", { name: "Turn offers off" }).isVisible(),
    "opted-in patient sees offers are on",
  );
  const optedOut = await join(
    browser,
    "Otto Optout",
    "07700 900445",
    `1992-${month}-06`,
    false,
  );
  await optedOut.close();

  // Manager: offer settings refuse Botox wording; saves a change.
  const staff = await (await browser.newContext()).newPage();
  watch(staff);
  await signIn(staff, "vik@dermaskin.co.uk");
  await chooseSite(staff, "Manchester");
  await staff.getByRole("link", { name: "Offers" }).click();
  await staff.getByRole("link", { name: /Offer settings/ }).click();
  const msg = staff.getByLabel("Message the patient sees").first();
  await msg.fill("Happy birthday! £25 off Botox this month.");
  await staff.getByText(/Botox. can't be used/).waitFor();
  check(
    await staff
      .getByRole("button", { name: /^Save Birthday treat/ })
      .isDisabled(),
    "offer wording naming Botox cannot be saved",
  );
  await msg.fill(
    "Happy birthday from everyone at Dermaskin! Here's £25 off your next visit.",
  );
  await staff.getByLabel("Days to use").first().fill("30");
  await staff.getByRole("button", { name: /^Save Birthday treat/ }).click();
  await staff.getByText("Saved.").waitFor();
  check(true, "manager saves offer settings (28 -> 30 days to use)");

  // Manager: two steps. 1) tick patients (nobody ticked to start), 2) check the summary and confirm.
  await staff.goto(`${BASE}/staff/offers`, { waitUntil: "networkidle" });
  const birthday = staff.locator("section", {
    has: staff.getByRole("heading", { name: /Birthday treat: £25 off/ }),
  });
  await birthday.waitFor();
  check(
    await birthday.getByText(/opted out \(not included\)/).isVisible(),
    "birthday list shows the opted-out count",
  );
  check(
    await birthday.getByText("Bea Birthday").isVisible(),
    "birthday list includes the opted-in patient",
  );
  check(
    (await birthday.getByText("Otto Optout").count()) === 0,
    "opted-out patient is not on the list",
  );
  const boxes = birthday.getByRole("checkbox");
  const n = await boxes.count();
  check(
    n > 0 &&
      (await birthday.getByRole("checkbox", { checked: true }).count()) === 0,
    "step 1: nobody is ticked to start with",
  );
  const next = birthday.getByRole("button", {
    name: /Tick at least one patient|Next: check/,
  });
  check(await next.isDisabled(), "step 1: can't go on until someone is ticked");
  check(
    (await birthday.getByRole("button", { name: /send/i }).count()) === 0,
    "step 1: there is no Send button yet",
  );
  await birthday.getByRole("checkbox").first().check();
  await birthday.getByRole("button", { name: /Tick all/ }).click();
  check(
    (await birthday.getByRole("checkbox", { checked: true }).count()) === n,
    "Tick all ticks everyone on the list",
  );
  await birthday
    .getByRole("button", {
      name: `Next: check ${n} ${n === 1 ? "patient" : "patients"}`,
    })
    .click();
  const confirm = birthday.getByRole("form", { name: "Check and confirm" });
  await confirm.getByText("Step 2 of 2: check and confirm").waitFor();
  check(
    (await confirm
      .getByText(/Birthday treat/)
      .first()
      .isVisible()) && (await confirm.getByText(/£25 off/).isVisible()),
    "step 2: summary names the offer and amount",
  );
  check(
    await confirm
      .getByRole("listitem")
      .filter({ hasText: "Bea Birthday" })
      .isVisible(),
    "step 2: summary lists every name",
  );
  await confirm.getByRole("button", { name: "Back to the list" }).click();
  check(
    (await birthday.getByRole("checkbox", { checked: true }).count()) === n,
    "Back keeps the ticks",
  );
  await birthday.getByRole("button", { name: /Next: check/ }).click();
  await staff.screenshot({
    path: path.join(OUT, "offers-staff.png"),
    fullPage: true,
  });
  await birthday
    .getByRole("button", {
      name: `Confirm: send to ${n} ${n === 1 ? "patient" : "patients"}`,
    })
    .click();
  await birthday.getByText(new RegExp(`Sent to ${n} patient`)).waitFor();
  check(true, `approved: birthday treat sent to ${n}`);
  await staff.reload({ waitUntil: "networkidle" });
  await staff.getByText(/Birthday treat to \d+ · .* by Dr Vik/).waitFor();
  check(true, "recently sent list shows the batch and who approved it");
  check(
    await staff
      .locator("section", {
        has: staff.getByRole("heading", { name: /Birthday treat: £25 off/ }),
      })
      .getByText("Nobody to send to right now.")
      .isVisible(),
    "birthday list is empty after sending (once a year)",
  );

  // Patient: card prompts, Offers tab, activate.
  await patient.goto(`${BASE}/card`, { waitUntil: "networkidle" });
  await patient
    .getByRole("link", { name: "You have 1 offer to activate" })
    .click();
  await patient.waitForURL("**/offers");
  await patient
    .getByText("Happy birthday from everyone at Dermaskin!")
    .waitFor();
  check(
    await patient.getByText(/Activate by /).isVisible(),
    "offer shows its activate-by date",
  );
  await patient.screenshot({
    path: path.join(OUT, "offers-patient.png"),
    fullPage: true,
  });
  await patient
    .getByRole("button", { name: "Activate Birthday treat" })
    .click();
  await patient.getByText(/Use by /).waitFor();
  const useBy = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/London",
  }).format(new Date(Date.now() + 30 * 86400000));
  check(
    await patient.getByText(`Use by ${useBy}`).isVisible(),
    `activated: use by ${useBy} (30 days)`,
  );
  check(
    await patient.getByText("No new offers right now.").isVisible(),
    "nothing left waiting",
  );
  await patient.screenshot({
    path: path.join(OUT, "offers-active.png"),
    fullPage: true,
  });

  // Reception: cannot send any offer; the active offer is redeemable.
  const rec = await (await browser.newContext()).newPage();
  watch(rec);
  await signIn(rec, "manchester@dermaskin.co.uk");
  await chooseSite(rec, "Chester");
  check(
    (await rec.getByRole("link", { name: "Offers", exact: true }).count()) ===
      0,
    "receptionist has no Offers link",
  );
  await rec.goto(`${BASE}/staff/offers`, { waitUntil: "networkidle" });
  await rec.waitForURL((u) => u.pathname === "/staff");
  check(
    (await rec.getByText("Bea Birthday").count()) === 0,
    "receptionist opening the offers address is sent back to reception",
  );
  await rec.goto(`${BASE}/staff`, { waitUntil: "networkidle" });
  await rec
    .getByPlaceholder("Name, mobile or member code")
    .fill("07700 900444");
  await rec.getByRole("button", { name: "Search" }).click();
  await rec.getByRole("link", { name: /Bea Birthday/ }).click();
  await rec.getByLabel(/total before discounts/).fill("200");
  await rec.getByLabel(/Birthday treat/).check();
  await rec.getByText(/patient pays £175 → 2 stamps/).waitFor();
  await rec.getByRole("button", { name: /Confirm/ }).click();
  await rec.getByText("Visit saved").waitFor();
  check(
    await rec.getByText(/Redeemed: Birthday treat/).isVisible(),
    "reception redeems the activated birthday treat",
  );

  await patient.goto(`${BASE}/offers`, { waitUntil: "networkidle" });
  await patient.getByRole("heading", { name: "Recent" }).waitFor();
  check(
    await patient.getByText(/Used /).isVisible(),
    "patient sees the offer as used",
  );

  // Patient turns offers off.
  await patient.goto(`${BASE}/card`, { waitUntil: "networkidle" });
  await patient.getByRole("button", { name: "Turn offers off" }).click();
  await patient.getByRole("button", { name: "Turn offers on" }).waitFor();
  check(
    sql(`select string_agg(opted_in::text, ',' order by e.id) from public.marketing_consent_events e
             join public.patients p on p.id = e.patient_id where p.full_name = 'Bea Birthday'`) ===
      "true,false",
    "turning offers off is recorded with a time",
  );

  // Personal offer: manager sends £30 to Bea only (she has offers switched off now).
  await staff.goto(`${BASE}/staff`, { waitUntil: "networkidle" });
  await staff
    .getByPlaceholder("Name, mobile or member code")
    .fill("07700 900444");
  await staff.getByRole("button", { name: "Search" }).click();
  await staff.getByRole("link", { name: /Bea Birthday/ }).click();
  await staff.getByRole("link", { name: /History/ }).click();
  await staff.getByRole("link", { name: "Send a personal offer" }).click();
  await staff.getByText("Step 1 of 2: write the offer").waitFor();
  check(
    await staff.getByText(/For Bea Birthday/).isVisible(),
    "personal offer: opened from the patient's history",
  );
  await staff.getByLabel("Name", { exact: true }).fill("Botox top-up");
  await staff.getByLabel("Amount off (£)").fill("30");
  await staff.getByText(/can't mention "Botox"/).waitFor();
  check(
    await staff
      .getByRole("button", { name: "Next: check the offer" })
      .isDisabled(),
    "personal offer: Botox wording blocked",
  );
  await staff.getByLabel("Name", { exact: true }).fill("Friends and family");
  await staff.getByRole("button", { name: "Next: check the offer" }).click();
  const pc = staff.getByRole("form", { name: "Check and confirm" });
  await pc.getByText("Step 2 of 2: check and confirm").waitFor();
  check(
    (await pc
      .getByText(/Friends and family/)
      .first()
      .isVisible()) &&
      (await pc.getByText(/£30 off/).isVisible()) &&
      (await pc
        .getByText("The visit it is used on earns no stamps.")
        .isVisible()),
    "personal offer: summary shows name, amount, patient and the no-stamps rule",
  );
  await staff.screenshot({
    path: path.join(OUT, "personal-offer.png"),
    fullPage: true,
  });
  await pc
    .getByRole("button", { name: "Confirm: send to Bea Birthday" })
    .click();
  await staff.getByText(/Sent: Bea Birthday can now see/).waitFor();
  check(
    sql(`select count(*) from public.patient_offers o join public.patients p on p.id = o.patient_id
           where o.template_key = 'custom'`) === "1",
    "personal offer: sent to that one patient only",
  );

  await patient.goto(`${BASE}/offers`, { waitUntil: "networkidle" });
  await patient
    .getByText("A special thank-you from everyone at Dermaskin.")
    .waitFor();
  check(
    await patient
      .getByText("No stamps are given on the visit you use this offer.")
      .isVisible(),
    "patient sees the personal offer and that it earns no stamps",
  );
  await patient
    .getByRole("button", { name: "Activate Friends and family" })
    .click();
  await patient
    .getByText(/Use by /)
    .first()
    .waitFor();

  await rec.goto(`${BASE}/staff`, { waitUntil: "networkidle" });
  await rec
    .getByPlaceholder("Name, mobile or member code")
    .fill("07700 900444");
  await rec.getByRole("button", { name: "Search" }).click();
  await rec.getByRole("link", { name: /Bea Birthday/ }).click();
  await rec.getByLabel(/total before discounts/).fill("400");
  await rec.getByLabel(/Friends and family/).check();
  await rec.getByText(/patient pays £370 → 0 stamps/).waitFor();
  check(
    await rec
      .getByText("No stamps this visit: a personal offer is being used.")
      .isVisible(),
    "reception sees: £400 − £30 = £370, no stamps this visit",
  );
  await rec.getByRole("button", { name: /Confirm/ }).click();
  await rec.getByText("Visit saved").waitFor();
  check(
    sql(`select v.stamps || ',' || v.paid_pence from public.visits v join public.patients p on p.id = v.patient_id
           where p.full_name = 'Bea Birthday' order by v.created_at desc limit 1`) ===
      "0,37000",
    "visit saved with £370 paid and 0 stamps",
  );

  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL OFFER TESTS PASSED");
  if (fails) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
