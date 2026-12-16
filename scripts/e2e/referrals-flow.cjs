// End-to-end test of step 6 (referrals) against LOCAL Supabase (npx supabase db reset first).
// A patient shares their invite link; a friend joins through it and gets the
// £20 welcome coupon; reception redeems it; the referrer gets £20; a refund of
// the friend's visit withdraws the referrer's unused voucher.
// Needs the app on :3100 with .env.local pointing at local Supabase.
// Run: npm run test:e2e:referrals
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, devices } = require("playwright");
const path = require("node:path");

const BASE = process.env.BASE_URL || "http://localhost:3100";
const MAIL = "http://127.0.0.1:54324";
const OUT = process.argv[2] || "/tmp";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (cond, label) => {
  console.log((cond ? "pass: " : "FAIL: ") + label);
  if (!cond) fails++;
};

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

async function join(page, name, mobile, viaLink) {
  const email = `${name.split(" ")[0].toLowerCase()}.${Date.now()}@example.com`;
  await page.goto(viaLink ?? `${BASE}/join`, { waitUntil: "networkidle" });
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Mobile number").fill(mobile);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Date of birth").fill("1990-01-15");
  const t = new Date(Date.now() - 2000);
  await page.getByRole("button", { name: /join/i }).click();
  await page.waitForURL("**/verify");
  await page.getByLabel("Code").fill(await latestCode(email, t));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/card");
}

(async () => {
  const browser = await chromium.launch();
  const watch = (p) =>
    p.on("pageerror", (e) => {
      console.log("PAGE ERROR", e.message);
      fails++;
    });

  // Referrer joins and opens the Refer tab.
  const ctx = await browser.newContext({
    ...devices["Pixel 7"],
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const rita = await ctx.newPage();
  watch(rita);
  await join(rita, "Rita Referrer", "07700 900661");
  await rita.getByRole("link", { name: "Refer" }).click();
  await rita.waitForURL("**/refer");
  const link = (await rita.getByTestId("invite-link").innerText()).trim();
  check(
    /^http:\/\/localhost:3100\/r\/[A-Z0-9]{7}$/.test(link),
    `invite link shown (${link})`,
  );
  const wa = await rita
    .getByRole("link", { name: "Share on WhatsApp" })
    .getAttribute("href");
  check(
    wa.startsWith("https://wa.me/?text=") &&
      decodeURIComponent(wa).includes(link),
    "WhatsApp share includes the link",
  );
  await rita.getByRole("button", { name: "Copy my link" }).click();
  await rita.getByRole("button", { name: "Link copied" }).waitFor();
  check(
    (await rita.evaluate(() => navigator.clipboard.readText())) === link,
    "Copy puts the link on the clipboard",
  );
  check(
    await rita
      .getByText("No friends have joined with your link yet.")
      .isVisible(),
    "no friends yet",
  );
  await rita.screenshot({ path: path.join(OUT, "refer.png"), fullPage: true });

  // Friend follows the link.
  const fred = await (
    await browser.newContext({ ...devices["Pixel 7"] })
  ).newPage();
  watch(fred);
  await fred.goto(link, { waitUntil: "networkidle" });
  await fred.getByText("Rita invited you").waitFor();
  check(
    await fred
      .getByText(/£20 welcome coupon/)
      .first()
      .isVisible(),
    "join page shows who invited them and the £20 coupon",
  );
  await join(fred, "Fred Friend", "07700 900662", fred.url());
  await fred.getByText("Welcome coupon", { exact: true }).waitFor();
  check(true, "friend's card lists the £20 welcome coupon");

  await rita.reload({ waitUntil: "networkidle" });
  await rita.getByText(/A friend joined on /).waitFor();
  check(
    await rita
      .getByText("Joined. You get £20 when they use their welcome coupon.")
      .isVisible(),
    "referrer sees the friend joined (waiting)",
  );
  check(
    (await rita.getByText("Fred").count()) === 0,
    "referrer never sees the friend's name",
  );

  // Reception redeems the coupon at the friend's first visit.
  const staff = await (await browser.newContext()).newPage();
  watch(staff);
  await signIn(staff, "vik@dermaskin.co.uk");
  await chooseSite(staff, "Manchester");
  await staff
    .getByPlaceholder("Name, mobile or member code")
    .fill("07700 900662");
  await staff.getByRole("button", { name: "Search" }).click();
  await staff.getByRole("link", { name: /Fred Friend/ }).click();
  await staff.getByText("Referred by Rita Referrer").waitFor();
  await staff.getByLabel(/total before discounts/).fill("150");
  await staff.getByLabel(/welcome coupon/).check();
  await staff.getByLabel(/Voucher used on a treatment/).check();
  await staff.getByLabel(/Confirmed new patient/).check();
  await staff.getByText(/patient pays £130 → 1 stamp/).waitFor();
  await staff.getByRole("button", { name: /Confirm/ }).click();
  await staff.getByText("£20 thank-you voucher sent to Rita.").waitFor();
  check(true, "friend's coupon redeemed; thank-you sent to the referrer");

  await rita.reload({ waitUntil: "networkidle" });
  await rita
    .getByText("Visited. You earned a £20 thank-you voucher.")
    .waitFor();
  check(
    await rita.locator("dd", { hasText: "£20" }).isVisible(),
    "referrer's Refer tab: £20 earned",
  );
  await rita.goto(`${BASE}/card`, { waitUntil: "networkidle" });
  await rita.getByText("Thank-you voucher", { exact: true }).waitFor();
  check(true, "referrer's card lists the £20 thank-you voucher");

  // The friend's visit is refunded: the unused thank-you is withdrawn.
  await staff.goto(`${BASE}/staff`, { waitUntil: "networkidle" });
  await staff
    .getByPlaceholder("Name, mobile or member code")
    .fill("07700 900662");
  await staff.getByRole("button", { name: "Search" }).click();
  await staff.getByRole("link", { name: /Fred Friend/ }).click();
  await staff
    .getByRole("link", { name: "History, refunds and corrections" })
    .click();
  await staff.getByRole("button", { name: "Refund", exact: true }).click();
  await staff
    .getByLabel("Reason (required)")
    .first()
    .fill("Treatment refunded");
  await staff.getByRole("button", { name: "Refund this visit" }).click();
  await staff
    .getByText(/referrer's unused £20 thank-you voucher was withdrawn/)
    .waitFor();
  check(
    true,
    "refund of the friend's visit withdraws the referrer's unused voucher",
  );

  await rita.goto(`${BASE}/refer`, { waitUntil: "networkidle" });
  await rita
    .getByText(
      "Their visit was refunded, so the thank-you voucher was withdrawn.",
    )
    .waitFor();
  check(
    await rita.locator("dd", { hasText: "£0" }).isVisible(),
    "referrer's earnings back to £0",
  );

  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL REFERRAL TESTS PASSED");
  if (fails) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
