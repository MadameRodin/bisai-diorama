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

// ---- 坂を聴く：都電タブ ----
await page.goto(BASE + "/slope", { waitUntil: "load", timeout: 20000 });
await page.waitForTimeout(1000);
const tramTab = page.getByRole("button", { name: "都電" });
await tramTab.first().click();
await page.waitForTimeout(1500);
await page.screenshot({ path: "/tmp/screenshots/slope_tram_full.png", fullPage: true });
const caption = await page.getByText(/早稲田停留場/).count();
console.log("tram: caption with 早稲田停留場 found =", caption > 0);
const heightCard = await page.getByText("身近なものと比べる").count();
console.log("tram: HeightCompareCard should be ABSENT, found =", heightCard);
const swapBtn = page.getByRole("button", { name: /始点と終点を入れ替える/ });
console.log("tram: swap button present =", (await swapBtn.count()) > 0);
if ((await swapBtn.count()) > 0) {
  await swapBtn.first().click();
  await page.waitForTimeout(400);
  const reversedCaption = await page.getByText(/鬼子母神前停留場 → 早稲田停留場/).count();
  console.log("tram: after swap, reversed caption found =", reversedCaption > 0);
}

// ---- 駅を観る：マーカー検出 ＋ 雑司が谷アイコン確認 ----
let markerCount = 0;
for (let attempt = 0; attempt < 3 && markerCount === 0; attempt++) {
  if (attempt > 0) await page.goto(BASE + "/stations", { waitUntil: "load", timeout: 20000 });
  else await page.goto(BASE + "/stations", { waitUntil: "load", timeout: 20000 });
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(1000);
    markerCount = await page.$eval(".maplibregl-marker", (els) => els.length).catch(() => 0);
    if (markerCount > 0) break;
  }
  console.log(`stations attempt ${attempt}: marker count`, markerCount);
}

if (markerCount > 0) {
  // 雑司が谷駅バッジのaria-labelが「の階層図を見る」形式（矢印の直接リンクでない）ことを確認
  const zoshigayaBadge = page.getByRole("button", { name: /雑司が谷駅.*の階層図を見る/ });
  const zCount = await zoshigayaBadge.count();
  console.log("zoshigaya: popover-style badge found (not direct-link) =", zCount);
  if (zCount > 0) {
    await zoshigayaBadge.first().click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: "/tmp/screenshots/zoshigaya_popover.png", fullPage: true });
    const ifHereTitle = await page.getByText("もし、この駅で").count();
    console.log("zoshigaya: ifHere section present =", ifHereTitle > 0);
    const closeBtn = page.locator("button", { hasText: "×" }).first();
    if (await closeBtn.count()) await closeBtn.click();
    await page.waitForTimeout(300);
  }

  // 高田馬場駅のifHereも確認（round24で追加済み、round27でifHere新規追加）
  const takadanobabaBadge = page.getByRole("button", { name: /高田馬場駅.*の階層図を見る/ });
  if ((await takadanobabaBadge.count()) > 0) {
    await takadanobabaBadge.first().click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: "/tmp/screenshots/takadanobaba_ifhere.png", fullPage: true });
    const ifHereTitle = await page.getByText("もし、この駅で").count();
    console.log("takadanobaba: ifHere section present =", ifHereTitle > 0);
    const shinjukuWardLink = await page.getByText(/新宿区の防災情報/).count();
    console.log("takadanobaba: 新宿区 ward link label present =", shinjukuWardLink > 0);
  }
} else {
  console.log("stations: NO MARKERS FOUND (sandbox tile flakiness)");
}

await browser.close();
console.log("\n--- errors ---");
console.log(JSON.stringify(errors.slice(0, 20), null, 2));
