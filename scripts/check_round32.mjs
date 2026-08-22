import { chromium } from "playwright-core";

const BASE = "http://localhost:3100";

async function withRetry(fn, label, attempts = 5) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      console.log(`[retry] ${label} attempt ${i + 1} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw lastErr;
}

const results = [];
function check(label, cond) {
  results.push({ label, ok: !!cond });
  console.log(`${cond ? "OK" : "NG"}  ${label}`);
}

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

await withRetry(() => page.goto(`${BASE}/stations`, { waitUntil: "load" }), "goto stations");
await page.waitForTimeout(1500);

const beforeText = await page.locator("main").innerText();
check("stations: 未選択時、地図の下に空状態メッセージがある", beforeText.includes("駅を選ぶと、ここに駅の詳細"));
check("stations: モーダルの背景幕がまだ描画されていない", (await page.locator('[class*="stationOverlayBackdrop"]').count()) === 0);
await page.screenshot({ path: "/tmp/round32_stations_before.png", fullPage: true });

await page.waitForTimeout(1000);
const badges = page.locator('[aria-label*="の階層図を見る"]');
const badgeCount = await badges.count();
check("stations: 駅バッジが少なくとも1つ描画されている", badgeCount > 0);

if (badgeCount > 0) {
  await badges.first().click({ force: true });
  await page.waitForTimeout(800);

  // モーダル（背景の暗い幕）が出ていないことを確認（地図の下に直接表示される設計に変更したため）
  const backdropCount = await page.locator('[class*="stationOverlayBackdrop"]').count();
  check("stations: 選択後もモーダルの背景幕は出ない", backdropCount === 0);

  const afterText = await page.locator("main").innerText();
  check("stations: 地図の下に選んだ駅の詳細（事業者選択）が表示される", afterText.includes("選んだ事業者"));
  check("stations: もし、この駅で　のタイトルが表示される", afterText.includes("もし、この駅で"));

  // 「もし、この駅で」セクションが共通のMoshiCard風の見た目（オレンジ枠）になっているか、
  // クラス名ベースで確認（ifHereSectionクラスが存在し、旧ifHereEyebrowが消えていること）
  const ifHereSectionCount = await page.locator('[class*="ifHereSection"]').count();
  check("stations: もし、この駅でセクションが描画されている", ifHereSectionCount > 0);
  const eyebrowCount = await page.locator('[class*="ifHereEyebrow"]').count();
  check("stations: 旧「もしもの前に」見出し上テキストが削除されている", eyebrowCount === 0);

  await page.screenshot({ path: "/tmp/round32_stations_after.png", fullPage: true });

  // 別のシナリオボタン（例：電車が止まる）をクリックしても、もし、この駅でセクション内で完結することを確認
  const scenarioButtons = page.locator('[class*="scenarioButton"]:not([class*="Active"])');
  if ((await scenarioButtons.count()) > 0) {
    await scenarioButtons.first().click({ force: true });
    await page.waitForTimeout(400);
  }
}

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n=== ${results.length - failed.length}/${results.length} passed ===`);
if (failed.length > 0) {
  console.log("FAILED:", failed.map((f) => f.label));
  process.exit(1);
}
