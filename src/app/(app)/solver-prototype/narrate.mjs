/*
  PROTOTYPE — THROWAWAY. Playwright narrative driver for /solver-demo.

  Walks the #71 demo story in a real Chromium against the dev server on :3001
  and screenshots every beat, for both implementations. Output lands in the
  directory given as argv[2] (default ./shots).

    node src/app/(app)/solver-prototype/narrate.mjs http://localhost:3001 ./shots
*/

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3001";
const OUT = process.argv[3] ?? "./shots";
mkdirSync(OUT, { recursive: true });

// --disable-dev-shm-usage: containers give /dev/shm ~64MB and Chromium
// crashes the tab ("Target crashed") when it fills.
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });

const IMPLS = process.argv[4] ? [process.argv[4]] : ["handroll", "assistant-ui"];

async function shoot(page, impl, step, name, fullPage = false) {
  const file = `${OUT}/${impl}-${String(step).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: file, fullPage });
  console.log(`  shot ${file}`);
}

async function narrate(impl) {
  console.log(`\n— ${impl} —`);
  const page = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  await page.goto(`${BASE}/solver-demo?impl=${impl}`, { waitUntil: "networkidle" });

  // Beat 1 — one underspecified request, nothing else on screen
  await shoot(page, impl, 1, "empty");

  // Send. The hand-rolled composer is prefilled; assistant-ui's needs typing.
  const input = page.locator("input[type=text], input:not([type]), textarea").first();
  const value = await input.inputValue().catch(() => "");
  if (!value) {
    await input.fill(
      "Build us a customer portal from this brief: professional and modern; managers approve expensive refunds; customers can delete their account.",
    );
  }
  await page.getByRole("button", { name: "Send" }).click();

  // Beat 2 — the factory advances on its own
  await page.getByText("Station 2 · Interpret").waitFor({ timeout: 15000 });
  await shoot(page, impl, 2, "statuses-arrive");

  // Beat 3 — Decision Surface 1: three rendered directions
  const dirB = page.getByRole("button", { name: /B — Product-modern/ });
  await dirB.waitFor({ timeout: 15000 });
  await shoot(page, impl, 3, "surface1-prototypes", true);
  await dirB.click();

  // Beat 4 — progressive narrowing within the pick
  const b2 = page.getByRole("button", { name: /B2 — Warm neutrals/ });
  await b2.waitFor({ timeout: 15000 });
  await shoot(page, impl, 4, "surface1b-narrowing", true);
  await b2.click();

  // Beat 5 — the threshold slider; move it and choose the dual chain
  const confirm = page.getByRole("button", { name: "Confirm threshold" });
  await confirm.waitFor({ timeout: 15000 });
  await page.locator("input[type=range]").evaluate((el) => {
    const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set;
    set.call(el, "8000");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.getByText("Manager + finance above").click();
  await shoot(page, impl, 5, "surface2-slider", true);
  await confirm.click();

  // Beat 6 — three readings of "delete", implications side by side
  const anonymise = page.getByRole("button", { name: /Anonymise/ });
  await anonymise.waitFor({ timeout: 15000 });
  await shoot(page, impl, 6, "surface3-options", true);
  await anonymise.click();

  // Beat 7 — a real defect from run 7450ad44, with its real remediation
  const apply = page.getByRole("button", { name: "Apply remediation" });
  await apply.waitFor({ timeout: 15000 });
  await shoot(page, impl, 7, "surface4-incident", true);
  await apply.click();

  // Beat 8 — the honest acceptance card, banner verbatim
  const accept = page.getByRole("button", { name: "Accept", exact: true });
  await accept.waitFor({ timeout: 15000 });
  await shoot(page, impl, 8, "surface5-acceptance", true);
  await accept.click();

  // Beat 9 — done: archive ready, every surface locked in the transcript
  await page.getByText("Archive ready").waitFor({ timeout: 15000 });
  await shoot(page, impl, 9, "done-locked-transcript", true);

  await page.close();
}

for (const impl of IMPLS) await narrate(impl);
await browser.close();
console.log("\nnarrative complete");
