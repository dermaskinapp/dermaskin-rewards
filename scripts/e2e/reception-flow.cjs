// End-to-end test of the reception flow against LOCAL Supabase (npx supabase db reset first).
// A patient joins and shows their QR; the manager sets the manager code; reception
// scans the QR with a (fake) camera and records visits covering the worked examples.
// Needs the app on :3100 with .env.local pointing at local Supabase, and ffmpeg.
// Run: npm run test:e2e:reception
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

  // 1. A patient joins and opens their QR code ---------------------------------
  const patientEmail = `qr.${Date.now()}@example.com`;
  const patient = await (
    await browser.newContext({ ...devices["Pixel 7"] })
  ).newPage();
  watch(patient);
  await patient.goto(`${BASE}/join`, { waitUntil: "networkidle" });
  await patient.getByLabel("Full name").fill("Quinn Scanner");
  await patient.getByLabel("Mobile number").fill("07700 900777");
  await patient.getByLabel("Email").fill(patientEmail);
  await patient.getByLabel("Date of birth").fill("1988-08-08");
  let t = new Date(Date.now() - 2000);
  await patient.getByRole("button", { name: /join/i }).click();
  await patient.waitForURL("**/verify");
  await patient.getByLabel("Code").fill(await latestCode(patientEmail, t));
  await patient.getByRole("button", { name: "Continue" }).click();
  await patient.waitForURL("**/card");
  await patient.getByRole("link", { name: "Show my QR code" }).click();
  await patient.waitForURL("**/card/qr");
  const qrBox = patient.getByRole("img", { name: "Your membership QR code" });
  await qrBox.locator("svg").waitFor();
  const memberCode = (await patient.locator("p.font-mono").innerText()).trim();
  check(
    /^[A-Z0-9]{8}$/.test(memberCode),
    "patient QR screen shows the member code",
  );
  const png = path.join(OUT, "qr-shot.png");
  const y4m = path.join(OUT, "qr-camera.y4m");
  await qrBox.screenshot({ path: png });
  await patient.screenshot({ path: path.join(OUT, "patient-qr.png") });
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-loop",
    "1",
    "-i",
    png,
    "-t",
    "3",
    "-pix_fmt",
    "yuv420p",
    "-vf",
    "scale=360:360,pad=640:480:(ow-iw)/2:(oh-ih)/2:white",
    y4m,
  ]);

  // 2. Manager signs in and sets the manager code -------------------------------
  const manager = await (await browser.newContext()).newPage();
  watch(manager);
  await signIn(manager, "vik@dermaskin.co.uk");
  await chooseSite(manager, "Manchester");
  check(
    await manager.getByText("Dr Vik · Manchester").isVisible(),
    "manager signed in, site shown in header",
  );
  await manager.getByRole("link", { name: "Settings" }).click();
  await manager.getByLabel(/New code/).fill("123456");
  await manager.getByLabel("Type it again").fill("123456");
  await manager.getByRole("button", { name: "Save manager code" }).click();
  await manager.getByText("harder to guess").waitFor();
  check(true, "easy-to-guess manager code refused");
  await manager.getByLabel(/New code/).fill("482913");
  await manager.getByLabel("Type it again").fill("482913");
  await manager.getByRole("button", { name: "Save manager code" }).click();
  await manager.getByText("Manager code saved.").waitFor();
  check(true, "manager code saved");

  // 3. Reception (shared login) scans the QR with the camera --------------------
  const camBrowser = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${y4m}`,
    ],
  });
  const recCtx = await camBrowser.newContext({
    ...devices["Pixel 7"],
    permissions: ["camera"],
  });
  const rec = await recCtx.newPage();
  watch(rec);
  await signIn(rec, "manchester@dermaskin.co.uk");
  await chooseSite(rec, "Chester");
  check(
    await rec.getByText("Receptionist · Chester").isVisible(),
    "shared reception login shows 'Receptionist'",
  );
  check(
    (await rec.getByRole("link", { name: "Settings" }).count()) === 0,
    "receptionist has no Settings link",
  );
  await rec.getByRole("button", { name: "Start scanning" }).click();
  await rec.waitForURL(/\/staff\/patient\//, { timeout: 20000 });
  await rec.getByRole("heading", { name: "Quinn Scanner" }).waitFor();
  check(true, "camera scan of the patient's QR opens their visit screen");
  check(
    await rec.getByText("New patient").isVisible(),
    "first visit flagged as new patient",
  );

  // Example 5: £520 -> 6 stamps, needs manager code
  await rec.getByLabel(/total before discounts/).fill("520");
  await rec.getByText("patient pays").waitFor();
  check(
    (await rec.getByText(/→ 6 stamps/).count()) > 0,
    "£520 breakdown shows 6 stamps",
  );
  check(
    await rec.getByRole("button", { name: /Confirm/ }).isDisabled(),
    "cannot confirm 6 stamps without the manager code",
  );
  await rec.screenshot({
    path: path.join(OUT, "visit-520.png"),
    fullPage: true,
  });
  await rec.getByLabel("Manager code").fill("111111");
  await rec.getByRole("button", { name: /Confirm/ }).click();
  await rec.getByText("That manager code is wrong.").waitFor();
  check(true, "wrong manager code rejected");
  await rec.getByLabel("Manager code").fill("482913");
  await rec.getByRole("button", { name: /Confirm/ }).click();
  await rec.getByText("Visit saved").waitFor();
  check(
    await rec.getByText("6 stamps added").isVisible(),
    "visit saved: 6 stamps added",
  );
  check(
    await rec.getByText("Manager code used (logged).").isVisible(),
    "manager code use shown",
  );
  await rec.screenshot({
    path: path.join(OUT, "visit-done.png"),
    fullPage: true,
  });

  // Same patient again today: cap reached (search instead of scan)
  await rec.getByRole("link", { name: "Next patient" }).click();
  await rec.waitForURL(`${BASE}/staff`);
  await rec.getByRole("button", { name: "Start scanning" }).waitFor();
  await rec.getByPlaceholder("Name, mobile or member code").fill("07700900777");
  await rec.getByRole("button", { name: "Search" }).click();
  await rec.getByRole("link", { name: /Quinn Scanner/ }).click();
  await rec.getByText("6 of 6").waitFor();
  await rec.getByLabel(/total before discounts/).fill("400");
  await rec.getByText(/Daily limit: 6 stamps already today/).waitFor();
  check(true, "daily cap explained on screen (search by mobile works)");

  // 4. Seed patients: reward and referral coupon --------------------------------
  sql(`insert into public.rewards (patient_id, card_number, expires_at)
       values ('10000000-0000-4000-a000-000000000012', 1, now() + interval '6 months')
       on conflict do nothing`);
  await rec.goto(`${BASE}/staff`, { waitUntil: "networkidle" });
  await rec.getByPlaceholder("Name, mobile or member code").fill("Sam");
  await rec.getByRole("button", { name: "Search" }).click();
  await rec.getByRole("link", { name: /Sam Sample/ }).click();
  await rec.getByLabel(/total before discounts/).fill("200");
  await rec.getByLabel(/£50 loyalty reward/).check();
  await rec.getByText(/patient pays £150 → 1 stamp/).waitFor();
  check(
    true,
    "example 3 on screen: £200 − £50 loyalty reward → patient pays £150 → 1 stamp",
  );
  await rec.getByRole("button", { name: /Confirm/ }).click();
  await rec.getByText("Visit saved").waitFor();
  check(
    await rec.getByText(/Redeemed: £50 loyalty reward/).isVisible(),
    "done screen lists the redeemed reward",
  );

  await rec.goto(`${BASE}/staff`, { waitUntil: "networkidle" });
  await rec.getByPlaceholder("Name, mobile or member code").fill("Jo Friend");
  await rec.getByRole("button", { name: "Search" }).click();
  await rec.getByRole("link", { name: /Jo Friend/ }).click();
  await rec.getByRole("heading", { name: "Jo Friend" }).waitFor();
  check(
    await rec.getByText("Referred by Alex Example").isVisible(),
    "referred friend flagged",
  );
  await rec.getByLabel(/total before discounts/).fill("100");
  check(
    await rec.getByLabel(/welcome coupon/).isDisabled(),
    "coupon unavailable under £120",
  );
  await rec.getByLabel(/total before discounts/).fill("150");
  await rec.getByLabel(/welcome coupon/).check();
  check(
    await rec.getByRole("button", { name: /Confirm/ }).isDisabled(),
    "coupon blocked until both ticks",
  );
  await rec.getByLabel(/Voucher used on a treatment/).check();
  await rec.getByLabel(/Confirmed new patient/).check();
  await rec.getByText(/patient pays £130 → 1 stamp/).waitFor();
  await rec.getByRole("button", { name: /Confirm/ }).click();
  await rec.getByText("Visit saved").waitFor();
  check(
    await rec.getByText("£20 thank-you voucher sent to Alex.").isVisible(),
    "referrer's thank-you voucher issued",
  );

  // 5. Patient sees the stamps; audit log records staff + site ------------------
  await patient.goto(`${BASE}/card`, { waitUntil: "networkidle" });
  await patient.getByText("4 more stamps to £50 off").waitFor();
  check(true, "patient's card shows 6/10 (4 more to go)");
  const audit =
    sql(`select staff_name || '|' || s.name || '|' || manager_code_used from public.audit_log a
                     join public.sites s on s.id = a.site_id where action = 'visit_recorded' order by a.id limit 1`);
  check(
    audit === "Receptionist|Chester|true",
    `audit log: Receptionist at Chester, manager code used (${audit})`,
  );
  check(
    sql(
      `select count(*) from public.audit_log where action = 'manager_code_failed'`,
    ) === "1",
    "wrong code attempt logged",
  );

  await camBrowser.close();
  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL RECEPTION TESTS PASSED");
  if (fails) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
