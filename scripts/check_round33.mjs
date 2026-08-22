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

// ---- 工事を覗くページ：路線図（都電荒川線・副都心線・JR山手線）と駅・停留場マーカーが
// showRailLines={false}のとおり出ないことを確認（32回目改修・つづき） ----
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await withRetry(() => page.goto(`${BASE}/construction`, { waitUntil: "load" }), "goto construction");
  await page.waitForTimeout(1500);

  const railOpacities = await page.evaluate(() => {
    const svg = document.querySelector("svg");
    if (!svg) return [];
    return Array.from(svg.querySelectorAll("path"))
      .filter((p) => ["#1f7d57", "#93613a", "#84ad54"].includes(p.getAttribute("stroke")))
      .map((p) => p.getAttribute("stroke-opacity"));
  });
  check(
    "construction: 都電荒川線・副都心線・JR山手線の路線がすべて非表示（stroke-opacity=0）",
    railOpacities.length > 0 && railOpacities.every((o) => o === "0")
  );

  const stationMarkerCount = await page.evaluate(
    () => Array.from(document.querySelectorAll("div")).filter((d) => d.style.width === "10px").length
  );
  const hiddenStationMarkerCount = await page.evaluate(
    () =>
      Array.from(document.querySelectorAll("div")).filter((d) => d.style.width === "10px" && d.style.display === "none")
        .length
  );
  check(
    "construction: 駅・停留場の小さな円マーカーがすべてdisplay:noneになっている",
    stationMarkerCount > 0 && stationMarkerCount === hiddenStationMarkerCount
  );

  // 工事バッジ（駅の階層図バッジ、オレンジ角丸四角）は引き続き表示されること（今回削除対象ではない）
  const badgeText = await page.locator("main").innerText();
  check("construction: 工事の概要カード等、既存の説明文は変わらず表示される", badgeText.includes("地図で選んだ工事"));

  await page.screenshot({ path: "/tmp/round33_construction_final.png", fullPage: true });
  await page.close();
}

// ---- 水を学ぶページ：同じ路線図バグの修正確認 ＋ ハザードマップ表示/非表示スイッチ（33回目改修） ----
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await withRetry(() => page.goto(`${BASE}/water`, { waitUntil: "load" }), "goto water");
  await page.waitForTimeout(1500);

  const railOpacities = await page.evaluate(() => {
    const svg = document.querySelector("svg");
    if (!svg) return [];
    return Array.from(svg.querySelectorAll("path"))
      .filter((p) => ["#1f7d57", "#93613a", "#84ad54"].includes(p.getAttribute("stroke")))
      .map((p) => p.getAttribute("stroke-opacity"));
  });
  check(
    "water: 都電荒川線・副都心線・JR山手線の路線がすべて非表示（stroke-opacity=0）",
    railOpacities.length > 0 && railOpacities.every((o) => o === "0")
  );

  const beforeText = await page.locator("main").innerText();
  check("water: ハザードマップを表示 スイッチが画面上にある", beforeText.includes("ハザードマップを表示"));
  check("water: 初期状態では詳細設定（浸水想定の見出し）が閉じている", !beforeText.includes("浸水想定（国土交通省"));

  const checkbox = page.locator('label:has-text("ハザードマップを表示") input[type="checkbox"]');
  check("water: スイッチの初期状態はOFF", !(await checkbox.isChecked()));

  // MapLibreのラスタータイルはcanvas（WebGL）に描画されるためimgタグでは検出できない。
  // 代わりに、タイルへのネットワークリクエストが発生するかどうかを見る。
  let sawHazardTileRequest = false;
  page.on("request", (req) => {
    if (req.url().includes("disaportaldata.gsi.go.jp")) sawHazardTileRequest = true;
  });

  await checkbox.click({ force: true });
  await page.waitForTimeout(1200);

  check("water: スイッチをONにするとチェック状態になる", await checkbox.isChecked());
  check("water: ONにすると国交省ハザードマップのタイルへのリクエストが発生する", sawHazardTileRequest);

  // 詳しく を開いて、詳細設定と出典説明が見えることを確認
  const detailsButton = page.locator('button:has-text("詳しく")');
  await detailsButton.click({ force: true });
  await page.waitForTimeout(500);
  const afterDetailsText = await page.locator("main").innerText();
  check("water: 詳しくを押すと浸水想定の見出しが表示される", afterDetailsText.includes("浸水想定（国土交通省"));
  check("water: 詳しくを押すと土砂災害警戒区域の見出しが表示される", afterDetailsText.includes("土砂災害警戒区域"));
  check(
    "water: 出典説明（ハザードマップポータルサイト）が表示される",
    afterDetailsText.includes("ハザードマップポータルサイト")
  );
  check(
    "water: 洪水浸水想定区域が既定で選ばれている（チェック済み）",
    await page.locator('label:has-text("洪水浸水想定区域（想定最大規模）") input[type="checkbox"]').isChecked()
  );

  await page.screenshot({ path: "/tmp/round33_water_hazard_open.png", fullPage: true });

  // OFFにして、再度ONにしたときに同じ種類（洪水）へ戻ることを確認
  await checkbox.click({ force: true });
  await page.waitForTimeout(500);
  check("water: OFFにすると再びチェックが外れる", !(await checkbox.isChecked()));
  await checkbox.click({ force: true });
  await page.waitForTimeout(800);
  check(
    "water: 再度ONにすると直前に選んでいた洪水浸水想定区域に戻る",
    await page.locator('label:has-text("洪水浸水想定区域（想定最大規模）") input[type="checkbox"]').isChecked()
  );

  await page.close();
}

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n=== ${results.length - failed.length}/${results.length} passed ===`);
if (failed.length > 0) {
  console.log("FAILED:", failed.map((f) => f.label));
  process.exit(1);
}
