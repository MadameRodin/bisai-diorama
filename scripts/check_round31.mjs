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

// ---- 坂を聴く ----
await withRetry(() => page.goto(`${BASE}/slope`, { waitUntil: "load" }), "goto slope");
await page.waitForTimeout(1500);
const slopeLead = await page.locator("main p").first().innerText();
check("slope: 新しい導入文が反映されている", slopeLead.includes("高低図・音で体感"));
const slopeMapBox = await page.locator("main section >> nth=0").first();
await page.screenshot({ path: "/tmp/round31_slope.png", fullPage: true });

// ---- 駅を観る ----
await withRetry(() => page.goto(`${BASE}/stations`, { waitUntil: "load" }), "goto stations");
await page.waitForTimeout(1500);
const stationsLead = await page.locator("main p").first().innerText();
check("stations: 新しい導入文が反映されている", stationsLead.includes("公式情報で確認"));
const guideText = await page.locator("main").innerText();
check("stations: 地図直前の案内文がある", guideText.includes("駅を選ぶと、その駅をつくり、守っている事業者への入口が開きます"));
check("stations: 未選択の空状態メッセージがある", guideText.includes("駅を選ぶと、ここに駅の情報が開きます"));
check("stations: もし、この駅でカードの見出しがある", guideText.includes("もし、この駅で電車が止まったら"));
await page.screenshot({ path: "/tmp/round31_stations_before.png", fullPage: true });

// 駅バッジを1つクリックしてみる（地図の描画完了を待つ）
await page.waitForTimeout(1000);
const badges = page.locator('[aria-label*="の階層図を見る"]');
const badgeCount = await badges.count();
check("stations: 駅バッジが少なくとも1つ描画されている", badgeCount > 0);
if (badgeCount > 0) {
  await badges.first().click({ force: true });
  await page.waitForTimeout(800);
  const afterSelectText = await page.locator("main").innerText();
  check("stations: 選択後、駅名を含む概要が表示される", /がつくり、守る駅/.test(afterSelectText));
  // オーバーレイを閉じる
  const closeBtn = page.locator('button[aria-label="閉じる"]');
  if (await closeBtn.count() > 0) {
    await closeBtn.first().click({ force: true });
    await page.waitForTimeout(500);
  }
  const afterCloseText = await page.locator("main").innerText();
  check("stations: 覗き窓を閉じても概要が残る（地図だけで終わらない）", /がつくり、守る駅/.test(afterCloseText));
  check("stations: もし、この駅でカードに実データのシナリオが出る", /この場合：|の場合：/.test(afterCloseText));
  await page.screenshot({ path: "/tmp/round31_stations_after.png", fullPage: true });
}

// ---- 工事を覗く ----
await withRetry(() => page.goto(`${BASE}/construction`, { waitUntil: "load" }), "goto construction");
await page.waitForTimeout(1500);
const constructionLead = await page.locator("main p").first().innerText();
check("construction: 新しい導入文が反映されている", constructionLead.includes("街の何を守る工事なのか"));
const constructionText = await page.locator("main").innerText();
check("construction: 状態で絞り込む見出しがある", constructionText.includes("状態で絞り込む"));
check("construction: 種類で絞り込む見出しがある", constructionText.includes("種類で絞り込む"));
check("construction: 地図で選んだ工事の見出しがある", constructionText.includes("地図で選んだ工事"));
check("construction: 未選択時の空状態メッセージがある", constructionText.includes("ここに工事の概要が表示されます"));
check("construction: もし、いつもの通路が工事中だったらカードがある", constructionText.includes("もし、いつもの通路が工事中だったら"));
// 見出しの順序確認：絞り込み→地図→選んだ工事の概要→今、確認できている工事情報 の順
const headings = await page.locator("main h1, main h2, main h3").allInnerTexts();
console.log("construction headings order:", headings);
const idxFilter = headings.indexOf("絞り込み");
const idxSummary = headings.indexOf("地図で選んだ工事");
const idxExperience = headings.indexOf("今、確認できている工事情報");
check("construction: 見出しの順序が 絞り込み→地図で選んだ工事→今、確認できている工事情報", idxFilter >= 0 && idxSummary >= 0 && idxExperience >= 0 && idxFilter < idxSummary && idxSummary < idxExperience);
await page.screenshot({ path: "/tmp/round31_construction_before.png", fullPage: true });

// 工事のピンを選んでみる
await page.waitForTimeout(1000);
const pins = page.locator('[aria-label*="を覗く"]');
const pinCount = await pins.count();
check("construction: 地点マーカー/範囲が少なくとも1つ描画されている", pinCount > 0);
if (pinCount > 0) {
  await pins.first().click({ force: true });
  await page.waitForTimeout(800);
  const closeBtn = page.locator('button[aria-label="閉じる"]');
  if (await closeBtn.count() > 0) {
    await closeBtn.first().click({ force: true });
    await page.waitForTimeout(500);
  }
  const afterCloseText = await page.locator("main").innerText();
  check("construction: 覗き窓を閉じても地図直後の概要が残る", afterCloseText.includes("何の工事か"));
  await page.screenshot({ path: "/tmp/round31_construction_after.png", fullPage: true });
}

// ---- 水を学ぶ ----
await withRetry(() => page.goto(`${BASE}/water`, { waitUntil: "load" }), "goto water");
await page.waitForTimeout(1500);
const waterLead = await page.locator("main p").first().innerText();
check("water: 新しい導入文が反映されている", waterLead.includes("守るしくみと水の変化"));
const waterText = await page.locator("main").innerText();
check("water: 概念表現の注記が地図直後にある", waterText.includes("選んだあとに表示する仕組みの"));
check("water: もし、この川の水が増えたらカードがある", waterText.includes("もし、この川の水が増えたら"));
await page.screenshot({ path: "/tmp/round31_water_before.png", fullPage: true });

await page.waitForTimeout(1000);
const riverPin = page.locator('[aria-label*="神田川を覗く"]');
if (await riverPin.count() > 0) {
  await riverPin.first().click({ force: true });
  await page.waitForTimeout(800);
  const afterText = await page.locator("main").innerText();
  check("water: 選択後に「選んだ川：」の一行が出る", afterText.includes("選んだ川：神田川・面影橋周辺"));
  await page.screenshot({ path: "/tmp/round31_water_after.png", fullPage: true });
}

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n=== ${results.length - failed.length}/${results.length} passed ===`);
if (failed.length > 0) {
  console.log("FAILED:", failed.map((f) => f.label));
  process.exit(1);
}
