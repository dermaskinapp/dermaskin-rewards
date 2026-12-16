// End-to-end test of join, code, card and sign-in against LOCAL Supabase.
// Needs: npx supabase start, the app running (npm run build && npx next start -p 3100)
// with .env.local pointing at local Supabase. Run: npm run test:e2e
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE_URL || "http://localhost:3100",
  MAIL = "http://127.0.0.1:54324",
  S = process.argv[2] || ".";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function latestCode(email, after) {
  for (let i = 0; i < 30; i++) {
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
let fails = 0;
const check = (cond, label) => {
  console.log((cond ? "pass: " : "FAIL: ") + label);
  if (!cond) fails++;
};
(async () => {
  const b = await chromium.launch();
  const mk = async () => {
    const c = await b.newContext({ ...devices["Pixel 7"] });
    const p = await c.newPage();
    p.on("pageerror", (e) => {
      console.log("PAGE ERROR", e.message);
      fails++;
    });
    return p;
  };

  // 1. Join via a friend's invite link
  let p = await mk();
  const email = `e2e.${Date.now()}@example.com`;
  await p.goto(`${BASE}/r/alexref`, { waitUntil: "networkidle" });
  await p.getByText("Alex invited you").waitFor();
  check(true, "invite link shows who invited them");
  await p.screenshot({ path: `${S}/join.png`, fullPage: true });
  await p.getByRole("button", { name: /join/i }).click();
  await p.getByText("Please enter your full name.").waitFor();
  check(true, "empty form shows field errors");
  await p.getByLabel("Full name").fill("Pat Tester");
  await p.getByLabel("Mobile number").fill("+44 7700 900555");
  await p.getByLabel("Email").fill(email.toUpperCase());
  await p.getByLabel("Date of birth").fill("1991-04-12");
  await p.getByLabel(/receive offers/).check();
  let t = new Date(Date.now() - 2000);
  await p.getByRole("button", { name: /join/i }).click();
  await p.waitForURL("**/verify");
  await p.getByText(email).waitFor();
  check(
    await p.getByText(email).isVisible(),
    "verify page shows the email (lower-cased)",
  );
  await p.screenshot({ path: `${S}/verify.png` });
  await p.getByLabel("Code").fill("000000");
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByText(/didn't work/).waitFor();
  check(true, "wrong code is rejected");
  const code = await latestCode(email, t);
  await p.getByLabel("Code").fill(code);
  await p.getByRole("button", { name: "Continue" }).click();
  await p.waitForURL("**/card");
  await p.getByText("Hello Pat").waitFor();
  check(
    await p.getByText("Hello Pat").isVisible(),
    "after the code, the card opens",
  );
  check(
    await p.getByText("10 more stamps to £50 off").isVisible(),
    "new card shows 10 to go",
  );
  await p.screenshot({ path: `${S}/card.png`, fullPage: true });
  await p.getByRole("button", { name: "Sign out" }).click();
  await p.waitForURL(BASE + "/");
  await p.goto(`${BASE}/card`);
  await p.waitForURL("**/sign-in");
  check(true, "signed-out visitor sent from card to sign-in");

  // 2. Same email cannot join twice
  await p.goto(`${BASE}/join`, { waitUntil: "networkidle" });
  await p.getByLabel("Full name").fill("Pat Again");
  await p.getByLabel("Mobile number").fill("07700900555");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Date of birth").fill("1991-04-12");
  await p.getByRole("button", { name: /join/i }).click();
  await p.getByText("You already have an account").waitFor();
  check(true, "existing email told to sign in instead");

  // 3. Sign in again
  await p.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  await p.getByLabel("Email").fill("nobody.here@example.com");
  await p.getByRole("button", { name: /code/i }).click();
  await p.getByText(/couldn't find an account/).waitFor();
  check(true, "unknown email gets a clear message");
  await sleep(1500);
  t = new Date(Date.now() - 2000);
  await p.getByLabel("Email").fill(email);
  await p.getByRole("button", { name: /code/i }).click();
  await p.waitForURL("**/verify");
  await p.getByLabel("Code").fill(await latestCode(email, t));
  await p.getByRole("button", { name: "Continue" }).click();
  await p.waitForURL("**/card");
  await p.getByText("Hello Pat").waitFor();
  check(
    await p.getByText("Hello Pat").isVisible(),
    "returning patient signs in with a code",
  );
  await b.close();
  console.log(fails ? `${fails} FAILED` : "ALL BROWSER TESTS PASSED");
  console.log("EMAIL=" + email);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
