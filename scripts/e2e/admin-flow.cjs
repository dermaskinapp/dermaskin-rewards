// End-to-end test of step 8 against LOCAL Supabase (npx supabase db reset first):
// the manager adds and removes a staff login and a site; a patient deletes
// their account; the daily 3-year clean-up job.
// Needs the app on :3100 started with CRON_SECRET=local-test-secret.
// Run: npm run test:e2e:admin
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

(async () => {
  const browser = await chromium.launch();
  const watch = (p) =>
    p.on("pageerror", (e) => {
      console.log("PAGE ERROR", e.message);
      fails++;
    });

  // Manager adds a receptionist login.
  const vik = await (await browser.newContext()).newPage();
  watch(vik);
  await signIn(vik, "vik@dermaskin.co.uk");
  await chooseSite(vik, "Manchester");
  await vik.getByRole("link", { name: "Settings" }).click();
  await vik.getByRole("link", { name: /Staff and sites/ }).click();
  await vik.getByRole("heading", { name: "Staff logins" }).waitFor();
  const add = vik.locator("form", {
    has: vik.getByRole("button", { name: "Add login" }),
  });
  await add.getByLabel("Name shown in the app").fill("Ellie");
  await add.getByLabel("Email they sign in with").fill("ellie@dermaskin.co.uk");
  await add.getByRole("button", { name: "Add login" }).click();
  await add.getByText(/Login added/).waitFor();
  check(true, "manager adds Ellie's login");
  await vik.screenshot({ path: path.join(OUT, "team.png"), fullPage: true });

  const ellie = await (await browser.newContext()).newPage();
  watch(ellie);
  await signIn(ellie, "ellie@dermaskin.co.uk");
  await chooseSite(ellie, "Chester");
  check(
    await ellie.getByText("Ellie · Chester").isVisible(),
    "Ellie signs in with a code and works as a receptionist",
  );

  await vik.reload({ waitUntil: "networkidle" });
  const ellieForm = vik.locator("form", {
    has: vik.getByRole("button", { name: "Save Ellie" }),
  });
  await ellieForm.getByText("Has signed in.").waitFor();
  await ellieForm.getByLabel("Login").selectOption("no");
  await ellieForm.getByRole("button", { name: "Save Ellie" }).click();
  await ellieForm.getByText("Saved.").waitFor();
  await ellie.goto(`${BASE}/staff`, { waitUntil: "networkidle" });
  await ellie.waitForURL("**/sign-in");
  check(true, "removed login stops working straight away");

  // Own login is protected.
  const mine = vik.locator("form", {
    has: vik.getByRole("button", { name: "Save Dr Vik" }),
  });
  check(
    await mine.getByLabel("Login").isDisabled(),
    "manager cannot remove their own login",
  );

  // Manager adds a site with its own numbers.
  const addSite = vik.locator("form", {
    has: vik.getByRole("button", { name: "Add site" }),
  });
  await addSite.getByLabel("Site name").fill("Cardiff");
  await addSite.getByLabel("WhatsApp number").fill("029 2000 0000");
  await addSite.getByLabel("Phone number").fill("029 2000 0000");
  await addSite.getByLabel("Email").fill("cardiff@dermaskin.co.uk");
  await addSite.getByLabel("Emergency number").fill("07465 419942");
  await addSite.getByRole("button", { name: "Add site" }).click();
  await addSite.getByText("Site added.").waitFor();
  check(true, "manager adds Cardiff");

  const patient = await (
    await browser.newContext({ ...devices["Pixel 7"] })
  ).newPage();
  watch(patient);
  await patient.goto(`${BASE}/contact`, { waitUntil: "networkidle" });
  await patient.getByRole("region", { name: "Cardiff" }).waitFor();
  check(
    (await patient
      .getByRole("region", { name: "Cardiff" })
      .getByRole("link", { name: /Phone/ })
      .getAttribute("href")) === "tel:+442920000000",
    "Contact shows Cardiff with its own number",
  );
  await vik.goto(`${BASE}/staff/site`, { waitUntil: "networkidle" });
  check(
    await vik.getByRole("button", { name: "Cardiff", exact: true }).isVisible(),
    "staff can choose Cardiff as their site",
  );

  await vik.goto(`${BASE}/staff/team`, { waitUntil: "networkidle" });
  const cardiff = vik.locator("form", {
    has: vik.getByRole("button", { name: "Save Cardiff" }),
  });
  await cardiff.getByLabel("Status").selectOption("no");
  await cardiff.getByRole("button", { name: "Save Cardiff" }).click();
  await cardiff.getByText("Saved.").waitFor();
  await patient.reload({ waitUntil: "networkidle" });
  await patient.getByRole("heading", { name: "Contact us" }).waitFor();
  await patient.getByText("Manchester and Chester").waitFor();
  check(
    (await patient.getByRole("region", { name: "Cardiff" }).count()) === 0,
    "closed site disappears from Contact",
  );

  // A patient deletes their account.
  const email = `delete.${Date.now()}@example.com`;
  await patient.goto(`${BASE}/join`, { waitUntil: "networkidle" });
  await patient.getByLabel("Full name").fill("Dee Leted");
  await patient.getByLabel("Mobile number").fill("07700 900881");
  await patient.getByLabel("Email").fill(email);
  await patient.getByLabel("Date of birth").fill("1980-08-08");
  let t = new Date(Date.now() - 2000);
  await patient.getByRole("button", { name: /join/i }).click();
  await patient.waitForURL("**/verify");
  await patient.getByLabel("Code").fill(await latestCode(email, t));
  await patient.getByRole("button", { name: "Continue" }).click();
  await patient.waitForURL("**/card");
  await patient.getByRole("link", { name: "Delete my account" }).click();
  await patient.waitForURL("**/account/delete");
  await patient.getByLabel("Type DELETE to confirm").fill("delete it");
  await patient.getByRole("button", { name: "Delete my account" }).click();
  await patient.getByText("Type DELETE to confirm.").waitFor();
  check(true, "deletion needs DELETE typed");
  await patient.getByLabel("Type DELETE to confirm").fill("DELETE");
  await patient.getByRole("button", { name: "Delete my account" }).click();
  await patient
    .getByText("Your account and its details have been deleted.")
    .waitFor();
  check(
    sql(
      `select count(*) from public.patients where lower(email) = '${email}'`,
    ) === "0",
    "patient data deleted",
  );
  check(
    sql(`select count(*) from auth.users where lower(email) = '${email}'`) ===
      "0",
    "their sign-in removed too",
  );
  await patient.goto(`${BASE}/card`, { waitUntil: "networkidle" });
  await patient.waitForURL("**/sign-in");
  check(true, "signed out after deleting");

  await vik.goto(`${BASE}/staff/audit?action=account_deleted`, {
    waitUntil: "networkidle",
  });
  await vik.getByText("Patient account deleted · Deleted account").waitFor();
  check(
    await vik.getByText("deleted by the patient").isVisible(),
    "audit log records the deletion without the name",
  );

  // Daily clean-up of accounts with no visit or sign-in for 3 years.
  const cron = (auth) =>
    fetch(
      `${BASE}/api/cron/retention`,
      auth ? { headers: { authorization: auth } } : {},
    );
  check(
    (await cron()).status === 401,
    "clean-up job refuses calls without the secret",
  );
  check(
    (await cron("Bearer wrong")).status === 401,
    "clean-up job refuses a wrong secret",
  );
  sql(`update public.patients set created_at = now() - interval '4 years', last_sign_in_at = now() - interval '3 years 1 day',
       last_visit_at = now() - interval '3 years 5 days' where full_name = 'Sam Sample'`);
  const res = await cron("Bearer local-test-secret");
  const body = await res.json();
  check(
    res.status === 200 && body.deleted === 1,
    `clean-up deletes the 3-year-inactive account (${JSON.stringify(body)})`,
  );
  check(
    sql(
      `select count(*) from public.patients where full_name = 'Sam Sample'`,
    ) === "0" && sql(`select count(*) from public.patients`) !== "0",
    "only that account was removed",
  );

  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL ADMIN TESTS PASSED");
  if (fails) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
