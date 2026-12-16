// End-to-end test of step 7 against LOCAL Supabase (npx supabase db reset first):
// home page, Contact (order and links), Emergency, the install manifest and
// icons, the iPhone "Add to Home Screen" hint, and signed-in people going
// straight in from the home page (as when opening the installed app).
// Needs the app on :3100 with .env.local pointing at local Supabase.
// Run: npm run test:e2e:app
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

(async () => {
  const browser = await chromium.launch();
  const watch = (p) =>
    p.on("pageerror", (e) => {
      console.log("PAGE ERROR", e.message);
      fails++;
    });

  // Signed out: home, contact, emergency.
  const page = await (
    await browser.newContext({ ...devices["Pixel 7"] })
  ).newPage();
  watch(page);
  await page.goto(BASE, { waitUntil: "networkidle" });
  check(
    await page.getByRole("link", { name: "Join now" }).isVisible(),
    "home: Join now",
  );
  check(
    (await page.getByText("System check").count()) === 0,
    "home no longer shows the technical system check",
  );
  await page.getByRole("link", { name: "Contact us" }).click();
  await page.waitForURL("**/contact");
  await page.getByRole("heading", { name: "Manchester and Chester" }).waitFor();
  const rows = await page
    .locator("main section ul > li a")
    .evaluateAll((as) =>
      as.map((a) => [
        a.querySelector("span span")?.textContent,
        a.getAttribute("href"),
      ]),
    );
  check(
    JSON.stringify(rows.map((r) => r[0])) ===
      JSON.stringify(["WhatsApp", "Email", "Phone", "Emergency"]),
    `contact order: WhatsApp, Email, Phone, Emergency (${rows.map((r) => r[0]).join(", ")})`,
  );
  check(
    rows[0][1] === "https://wa.me/441618505060",
    "WhatsApp opens a chat with 0161 850 5060",
  );
  check(rows[1][1] === "mailto:Manchester@dermaskin.co.uk", "email link");
  check(rows[2][1] === "tel:+441618505060", "phone link");
  check(
    (await page
      .getByRole("link", { name: /Emergency/ })
      .evaluate((a) => getComputedStyle(a).backgroundColor)) ===
      "rgb(180, 35, 24)",
    "emergency row is red (#B42318)",
  );
  check(
    (await page
      .getByRole("link", { name: "Instagram @dermaskin.mcr" })
      .getAttribute("href")) === "https://www.instagram.com/dermaskin.mcr/",
    "Instagram link",
  );
  check(
    (await page
      .getByRole("link", { name: "Facebook" })
      .getAttribute("href")) === "https://www.facebook.com/share/1KYx6cvZxt/",
    "Facebook link",
  );
  await page.screenshot({
    path: path.join(OUT, "contact.png"),
    fullPage: true,
  });

  await page.getByRole("link", { name: /Emergency/ }).click();
  await page.waitForURL("**/emergency");
  const call = page.getByRole("link", { name: /Call the emergency line/ });
  await call.waitFor();
  check(
    (await call.getAttribute("href")) === "tel:+447465419942",
    "emergency call button rings 07465 419942",
  );
  check(
    await page
      .getByText("For any serious complication, call 999 or go to A&E.")
      .isVisible(),
    "999/A&E message always shown",
  );
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/London",
    }).format(new Date()),
  );
  const night = hour >= 23 || hour < 7;
  check(
    (await page.getByTestId("night-message").count()) === (night ? 1 : 0),
    `111 message ${night ? "shown" : "hidden"} at ${hour}:00 UK time`,
  );
  await page.screenshot({
    path: path.join(OUT, "emergency.png"),
    fullPage: true,
  });

  // Installable: manifest and icons.
  const manifest = await (await fetch(`${BASE}/manifest.webmanifest`)).json();
  check(
    manifest.name === "Dermaskin Rewards" &&
      manifest.display === "standalone" &&
      manifest.start_url === "/",
    "manifest: name, standalone, start at home",
  );
  for (const icon of manifest.icons) {
    const res = await fetch(BASE + icon.src);
    check(
      res.ok && res.headers.get("content-type") === "image/png",
      `icon ${icon.src} (${icon.sizes}${icon.purpose ? " " + icon.purpose : ""})`,
    );
  }
  check(
    (await fetch(`${BASE}/icons/apple-touch-icon.png`)).ok,
    "iPhone home-screen icon",
  );

  // iPhone patient: install hint, tabs, home goes straight to the card.
  const email = `iphone.${Date.now()}@example.com`;
  const ios = await (
    await browser.newContext({ ...devices["iPhone 13"] })
  ).newPage();
  watch(ios);
  await ios.goto(`${BASE}/join`, { waitUntil: "networkidle" });
  await ios.getByLabel("Full name").fill("Ivy Phone");
  await ios.getByLabel("Mobile number").fill("07700 900771");
  await ios.getByLabel("Email").fill(email);
  await ios.getByLabel("Date of birth").fill("1993-03-03");
  const t = new Date(Date.now() - 2000);
  await ios.getByRole("button", { name: /join/i }).click();
  await ios.waitForURL("**/verify");
  await ios.getByLabel("Code").fill(await latestCode(email, t));
  await ios.getByRole("button", { name: "Continue" }).click();
  await ios.waitForURL("**/card");
  await ios.getByText("Add Dermaskin to your home screen").waitFor();
  check(
    await ios.getByText(/Add to Home Screen/).isVisible(),
    "iPhone: explains Share → Add to Home Screen",
  );
  await ios.screenshot({
    path: path.join(OUT, "card-iphone.png"),
    fullPage: true,
  });
  await ios.getByRole("button", { name: "Not now" }).click();
  await ios.reload({ waitUntil: "networkidle" });
  await ios.getByRole("heading", { name: "Ready to use" }).waitFor();
  check(
    (await ios.getByText("Add Dermaskin to your home screen").count()) === 0,
    "hint stays hidden after Not now",
  );
  const tabs = await ios
    .getByRole("navigation", { name: "Main" })
    .getByRole("link")
    .allInnerTexts();
  check(
    tabs.join(",").replace(/\d/g, "") === "Card,Offers,Refer,Contact",
    `tabs: ${tabs.join(", ")}`,
  );
  await ios.goto(BASE, { waitUntil: "networkidle" });
  await ios.waitForURL("**/card");
  check(true, "signed-in patient opening the app goes straight to their card");

  // Staff opening the app go straight to reception.
  const staff = await (await browser.newContext()).newPage();
  watch(staff);
  await signIn(staff, "manchester@dermaskin.co.uk");
  await chooseSite(staff, "Manchester");
  await staff.goto(BASE, { waitUntil: "networkidle" });
  await staff.waitForURL(`${BASE}/staff`);
  check(true, "signed-in staff opening the app go straight to reception");

  const status = await (await browser.newContext()).newPage();
  await status.goto(`${BASE}/status`, { waitUntil: "networkidle" });
  await status.getByText(/System check: (connected|database)/i).waitFor();
  check(true, "system check still available at /status");

  // /install: the right steps for each phone, and a one-tap button when the phone offers it.
  const samsungUA = devices["Galaxy S9+"].userAgent.replace(
    "Chrome/",
    "SamsungBrowser/27.0 Chrome/",
  );
  const s24 = await (
    await browser.newContext({ ...devices["Galaxy S9+"], userAgent: samsungUA })
  ).newPage();
  await s24.goto(`${BASE}/install`, { waitUntil: "networkidle" });
  await s24.getByText("Add page to").waitFor();
  check(
    await s24.getByText("Home screen", { exact: true }).isVisible(),
    "install: Samsung Internet gets ≡ → Add page to → Home screen",
  );
  check(
    (await s24.getByTestId("install-link").textContent()).endsWith("/install"),
    "install: QR code and link to share",
  );

  const pixel = await (
    await browser.newContext({ ...devices["Pixel 7"] })
  ).newPage();
  await pixel.goto(`${BASE}/install`, { waitUntil: "networkidle" });
  await pixel.getByText("Install app", { exact: true }).waitFor();
  check(true, "install: Chrome without an offer gets ⋮ → Install app steps");
  // Pretend Chrome offers installation, as it does on a real phone.
  await pixel.evaluate(() => {
    const e = new Event("beforeinstallprompt");
    e.prompt = async () => {
      window.__prompted = true;
    };
    e.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(e);
  });
  await pixel.getByRole("button", { name: "Install the app" }).click();
  await pixel.getByText("The app is installed").waitFor();
  check(
    await pixel.evaluate(() => window.__prompted === true),
    "install: one tap opens the phone's own install box",
  );
  await pixel.screenshot({ path: path.join(OUT, "install.png") });

  const iphone = await (
    await browser.newContext({ ...devices["iPhone 13"] })
  ).newPage();
  await iphone.goto(`${BASE}/install`, { waitUntil: "networkidle" });
  check(
    await iphone.getByText("Add to Home Screen").isVisible(),
    "install: iPhone Safari gets Share → Add to Home Screen",
  );
  await iphone.goto(`${BASE}/`, { waitUntil: "networkidle" });
  check(
    await iphone.getByRole("link", { name: "Install the app" }).isVisible(),
    "install: linked from the home page",
  );

  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL APP TESTS PASSED");
  if (fails) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
