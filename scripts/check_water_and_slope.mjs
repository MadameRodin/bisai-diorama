import { chromium } from "playwright";
import fs from "fs";

const BASE = "http://localhost:3100";

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const page = await browser.newPage({ viewport: { width: 390, height: 900 } });

const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push("CONSOLE: " + msg.text());
});
page.on("pageerror", (err) => errors.push("PAGEERROR: " + err.message));

fs.mkdirSync("/tmp/screenshots", { recursive: true });

// ---- 坂を聴く：21mって、どのくらい？カード ----
await page.goto(BASE + "/slope", { waitUntil: "load", timeout: 20000 });
await page.waitForTimeout(1500);
const summary = page.getByText("21mって、どのくらい？");
console.log("slope: 21m summary found =", (await summary.count()) > 0);
await page.screenshot({ path: "/tmp/screenshots/slope_before_open.png", fullPage: true });
if ((await summary.count()) > 0) {
  await summary.first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/tmp/screenshots/slope_21m_open.png", fullPage: false, clip: undefined });
  const box = await summary.first().boundingBox();
  console.log("21m card box:", box);
}
// 折りたたみ動作確認：クリックして閉じる→開く
await summary.first().click();
await page.waitForTimeout(300);
const imgVisibleAfterClose = await page.locator('img[alt*="21mの高低差"]').isVisible().catch(() => false);
console.log("after 1st click (should close, was open by default), image visible =", imgVisibleAfterClose);
await summary.first().click();
await page.waitForTimeout(300);
const imgVisibleAfterReopen = await page.locator('img[alt*="21mの高低差"]').isVisible().catch(() => false);
console.log("after 2nd click (should reopen), image visible =", imgVisibleAfterReopen);
await page.screenshot({ path: "/tmp/screenshots/slope_full.png", fullPage: true });

// ---- 水を学ぶ：画面A→画面B ----
await page.goto(BASE + "/water", { waitUntil: "load", timeout: 20000 });
let markerCount = 0;
for (let attempt = 0; attempt < 3 && markerCount === 0; attempt++) {
  if (attempt > 0) await page.goto(BASE + "/water", { waitUntil: "load", timeout: 20000 });
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(1000);
    markerCount = await page.$eval(".maplibregl-marker", (els) => els.length).catch(() => 0);
    if (markerCount > 0) break;
  }
  console.log(`water attempt ${attempt}: marker count`, markerCount);
}
await page.screenshot({ path: "/tmp/screenshots/water_screenA.png", fullPage: true });

const layerTogglePresent = (await page.getByText("地図に重ねるレイヤーを選ぶ").count()) > 0;
console.log("water: MapLayerToggle present (should be false) =", layerTogglePresent);

const previewTilesPresent = (await page.getByText("川を選ぶと分かること").count()) > 0;
console.log("water: preview tiles heading present (should be true, before selection) =", previewTilesPresent);

if (markerCount > 0) {
  const marker = page.locator(".maplibregl-marker").first();
  await marker.click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/tmp/screenshots/water_screenB.png", fullPage: true });

  const selectedHeading = (await page.getByText("神田川を覗く").count()) > 0;
  console.log("water: selected heading '神田川を覗く' present =", selectedHeading);

  const moshiCard = (await page.getByText("もしもを考える").count()) > 0;
  console.log("water: moshi card present =", moshiCard);

  const officialLinkOrUnconfirmed =
    (await page.getByText("公開情報では確認できません").count()) +
    (await page.locator('a:has-text("公式")').count());
  console.log("water: official link / unconfirmed note total count =", officialLinkOrUnconfirmed);

  // トピック切替
  const protectBtn = page.getByRole("button", { name: "守るしくみを見る" });
  if ((await protectBtn.count()) > 0) {
    await protectBtn.first().click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: "/tmp/screenshots/water_protect_mode.png", fullPage: true });
  }

  const resetBtn = page.getByRole("button", { name: /川を選び直す/ });
  console.log("water: reset button present =", (await resetBtn.count()) > 0);
  if ((await resetBtn.count()) > 0) {
    await resetBtn.first().click();
    await page.waitForTimeout(500);
    const backToPreview = (await page.getByText("川を選ぶと分かること").count()) > 0;
    console.log("water: back to screen A after reset =", backToPreview);
    await page.screenshot({ path: "/tmp/screenshots/water_after_reset.png", fullPage: true });
  }
} else {
  console.log("water: NO MARKERS FOUND after retries (known sandbox WebGL flakiness)");
}

await browser.close();
console.log("\n--- console/page errors ---");
console.log(JSON.stringify(errors, null, 2));
