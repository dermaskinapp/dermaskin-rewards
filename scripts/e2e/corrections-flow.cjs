// End-to-end test of step 4 against LOCAL Supabase (npx supabase db reset first;
// the seed sets the manager code to 123456). Paper card transfer, a visit that
// completes the card, a refund that withdraws the unused £50 reward, stamp
// removal, the patient's "Ready to use" list and the manager's audit log.
// Needs the app on :3100 with .env.local pointing at local Supabase.
// Run: npm run test:e2e:corrections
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
// eslint-disable-next-line @typescript-eslint/no-unused-vars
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

async function openPatient(page, mobile, name) {
  await page.goto(`${BASE}/staff`, { waitUntil: "networkidle" });
  await page.getByPlaceholder("Name, mobile or member code").fill(mobile);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await page.getByRole("heading", { name }).waitFor();
}

async function openHistory(page, mobile, name) {
  await openPatient(page, mobile, name);
  await page
    .getByRole("link", { name: "History, refunds and corrections" })
    .click();
  await page.getByRole("heading", { name: "Visits" }).waitFor();
}

(async () => {
  const browser = await chromium.launch();
  const watch = (p) =>
    p.on("pageerror", (e) => {
      console.log("PAGE ERROR", e.message);
      fails++;
    });
  const name = "Paige Paper";
  const mobile = "07700 900555";

  // A patient joins.
  const patientEmail = `paper.${Date.now()}@example.com`;
  const patient = await (
    await browser.newContext({ ...devices["Pixel 7"] })
  ).newPage();
  watch(patient);
  await patient.goto(`${BASE}/join`, { waitUntil: "networkidle" });
  await patient.getByLabel("Full name").fill(name);
  await patient.getByLabel("Mobile number").fill(mobile);
  await patient.getByLabel("Email").fill(patientEmail);
  await patient.getByLabel("Date of birth").fill("1979-09-09");
  const t = new Date(Date.now() - 2000);
  await patient.getByRole("button", { name: /join/i }).click();
  await patient.waitForURL("**/verify");
  await patient.getByLabel("Code").fill(await latestCode(patientEmail, t));
  await patient.getByRole("button", { name: "Continue" }).click();
  await patient.waitForURL("**/card");
  await patient.getByRole("heading", { name: "Ready to use" }).waitFor();
  check(
    await patient.getByText("Nothing yet.").isVisible(),
    "new patient: nothing ready to use yet",
  );

  // Manager transfers a paper card of 8 stamps (needs the manager code).
  const staff = await (await browser.newContext()).newPage();
  watch(staff);
  await signIn(staff, "vik@dermaskin.co.uk");
  await chooseSite(staff, "Manchester");
  await openHistory(staff, mobile, name);
  await staff.getByLabel("Stamps on the paper card").fill("8");
  await staff.getByLabel("Manager code").fill("111111");
  await staff.getByRole("button", { name: "Add paper stamps" }).click();
  await staff.getByText("That manager code is wrong.").waitFor();
  check(true, "paper transfer over 5 with a wrong manager code is refused");
  await staff.getByLabel("Manager code").fill("123456");
  await staff.getByRole("button", { name: "Add paper stamps" }).click();
  await staff
    .getByText(
      /8 stamps added from the paper card; card now 8\/10\. Manager code used/,
    )
    .waitFor();
  check(true, "8 paper stamps added with the manager code");
  check(
    await staff
      .getByText("8 paper stamps have already been transferred")
      .isVisible(),
    "screen warns paper stamps already transferred",
  );
  check(
    await staff.getByText(/Paper card transfer: \+8 stamps/).isVisible(),
    "stamp changes list shows the transfer",
  );

  // Visit: £320 -> 4 stamps -> card complete, £50 reward, 2 on new card.
  await openPatient(staff, mobile, name);
  await staff.getByLabel(/total before discounts/).fill("320");
  await staff.getByRole("button", { name: /Confirm/ }).click();
  await staff.getByText("Visit saved").waitFor();
  check(
    await staff.getByText(/Card complete: £50 reward issued/).isVisible(),
    "patient on 8 earns 4: £50 reward issued",
  );

  await patient.goto(`${BASE}/card`, { waitUntil: "networkidle" });
  await patient.getByText("Loyalty reward").waitFor();
  check(
    await patient.getByText(/Use by /).isVisible(),
    "patient's card lists the £50 reward with its use-by date",
  );
  await patient.screenshot({
    path: path.join(OUT, "card-ready.png"),
    fullPage: true,
  });

  // Refund that visit: 4 stamps off (12 -> 8), unused reward withdrawn.
  await openHistory(staff, mobile, name);
  await staff.getByRole("button", { name: "Refund", exact: true }).click();
  await staff.getByRole("button", { name: "Refund this visit" }).click();
  check(
    (await staff
      .getByLabel("Reason (required)")
      .first()
      .evaluate((el) => el.validity.valid)) === false,
    "refund cannot be sent without a reason",
  );
  await staff
    .getByLabel("Reason (required)")
    .first()
    .fill("Treatment refunded at patient request");
  await staff.getByRole("button", { name: "Refund this visit" }).click();
  await staff
    .getByText(
      /Visit refunded\. 4 stamps removed; card now 8\/10\. An unused £50 reward was withdrawn\./,
    )
    .waitFor();
  check(
    true,
    "refund: 4 stamps removed, card back to 8/10, unused £50 reward withdrawn",
  );
  check(
    await staff
      .getByText(/Refunded .*: Treatment refunded at patient request/)
      .isVisible(),
    "visit shows as refunded with the reason",
  );
  check(
    await staff.getByText(/Card 1: £50 · Withdrawn/).isVisible(),
    "rewards list shows the reward withdrawn",
  );
  await staff.screenshot({
    path: path.join(OUT, "history.png"),
    fullPage: true,
  });

  // Remove a stamp given by mistake.
  await staff.getByLabel("Stamps to remove").fill("1");
  await staff.getByLabel("Reason (required)").last().fill("Stamped by mistake");
  await staff.getByRole("button", { name: "Remove stamps" }).click();
  await staff.getByText("1 stamp removed; card now 7/10.").waitFor();
  check(true, "1 stamp removed with a reason: card 7/10");

  await patient.goto(`${BASE}/card`, { waitUntil: "networkidle" });
  await patient.getByText("3 more stamps to £50 off").waitFor();
  check(
    await patient.getByText("Nothing yet.").isVisible(),
    "patient's card: reward gone, 3 more stamps to go",
  );

  // Audit log (manager only), with filters.
  await staff.getByRole("link", { name: "Audit log" }).click();
  await staff.getByRole("heading", { name: "Audit log" }).waitFor();
  await staff.getByRole("button", { name: "Show" }).waitFor();
  for (const text of [
    "Visit refunded",
    "£50 reward withdrawn",
    "Stamps removed",
    "Paper card transferred",
    "Wrong manager code entered",
  ]) {
    check(
      (await staff.locator("li", { hasText: text }).count()) > 0,
      `audit log shows "${text}"`,
    );
  }
  check(
    (await staff
      .getByText("Reason: Treatment refunded at patient request")
      .count()) >= 2,
    "audit log shows the refund reason (refund and reward withdrawal)",
  );
  await staff.getByLabel("What").selectOption({ label: "Visit refunded" });
  await staff.getByRole("button", { name: "Show" }).click();
  await staff.waitForURL(/action=visit_refunded/);
  await staff
    .getByText("Reason: Treatment refunded at patient request")
    .waitFor();
  check(
    (await staff.locator("ol > li").count()) === 1,
    "filter by action shows only the refund",
  );
  await staff.screenshot({ path: path.join(OUT, "audit.png"), fullPage: true });
  await staff.locator('select[name="site"]').selectOption({ label: "Chester" });
  await staff.getByRole("button", { name: "Show" }).click();
  await staff.getByText("No entries match.").waitFor();
  check(true, "filter by site (Chester) excludes Manchester entries");
  const today = new Date().toISOString().slice(0, 10);
  await staff.goto(`${BASE}/staff/audit?from=2020-01-01&to=2020-01-02`, {
    waitUntil: "networkidle",
  });
  check(
    await staff.getByText("No entries match.").isVisible(),
    "filter by date range works",
  );
  await staff.goto(
    `${BASE}/staff/audit?from=${today}&to=${today}&action=paper_transfer`,
    { waitUntil: "networkidle" },
  );
  check(
    (await staff.locator("ol > li").count()) === 1,
    "today's paper transfer found by date + action",
  );

  // Receptionist: no audit log.
  const rec = await (await browser.newContext()).newPage();
  watch(rec);
  await signIn(rec, "manchester@dermaskin.co.uk");
  await chooseSite(rec, "Chester");
  check(
    (await rec.getByRole("link", { name: "Audit log" }).count()) === 0,
    "receptionist has no Audit log link",
  );
  await rec.goto(`${BASE}/staff/audit`, { waitUntil: "networkidle" });
  check(
    (await rec.getByRole("heading", { name: "Audit log" }).count()) === 0,
    "receptionist cannot open the audit log",
  );

  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL CORRECTION TESTS PASSED");
  if (fails) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
