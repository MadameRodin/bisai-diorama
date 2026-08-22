import { chromium } from "playwright";

/**
 * 27回目改修の動作確認スクリプト（`npx next dev -p 3100` などでローカルサーバーを起動した状態で実行）。
 *
 * 確認内容：
 * 1. 「坂を聴く」バスタブ：キャプション・統計値・方向切替（2方向とも実データ）
 * 2. 「工事を覗く」：環状第5の1号線の工事中概略範囲ポリゴン（オレンジ塗り・破線・ラベルピン）と、
 *    選択時に開く覗き窓の必須注意文（「手動確認した代表点を囲んだ概略表示です。正確な施工境界、
 *    通行規制、歩行可能範囲を示すものではありません。」）・確認日の表示
 * 3. 「駅を観る」：雑司が谷駅の出入口3バッジがそれぞれ表示され、どれを選んでも同じ駅ページが開くこと
 *
 * このサンドボックス環境は地理院タイルの取得が不安定なことがあり（net::ERR_TUNNEL_CONNECTION_FAILED）、
 * 地図が読み込み完了しないと駅バッジ・ラベルピン自体が生成されないことがある。そのため各チェックは
 * 数回リトライする。
 */

const BASE_URL = process.env.CHECK_BASE_URL ?? "http://localhost:3100";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });

async function withRetry(label, fn, attempts = 5) {
  for (let i = 1; i <= attempts; i++) {
    const page = await browser.newPage();
    try {
      const ok = await fn(page);
      if (ok) {
        console.log(`[OK] ${label}（${i}回目の試行で成功）`);
        await page.close();
        return true;
      }
    } catch (err) {
      console.log(`[試行${i}失敗] ${label}:`, err.message.split("\n")[0]);
    }
    await page.close();
  }
  console.log(`[NG] ${label}（${attempts}回試したが確認できず。サンドボックスの地図タイル取得状況を疑う）`);
  return false;
}

// 1. 坂を聴く：バスタブ
await withRetry("バスタブの表示・方向切替", async (page) => {
  await page.goto(`${BASE_URL}/slope`, { waitUntil: "load", timeout: 30000 });
  await page.getByRole("button", { name: "バス", exact: true }).click();
  await page.waitForTimeout(500);
  const caption1 = await page.locator("p").filter({ hasText: "池86" }).first().innerText();
  console.log("  往路キャプション:", caption1.split("\n")[0]);
  await page.getByRole("button", { name: /入れ替え/ }).first().click();
  await page.waitForTimeout(500);
  const caption2 = await page.locator("p").filter({ hasText: "池86" }).first().innerText();
  console.log("  復路キャプション:", caption2.split("\n")[0]);
  return caption1 !== caption2;
});

// 2. 工事を覗く：環状第5の1号線の概略範囲
await withRetry("環状第5の1号線・概略範囲ポリゴン＋覗き窓の注意文", async (page) => {
  await page.goto(`${BASE_URL}/construction`, { waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(2000);
  const pin = page.getByRole("button", { name: /工事中・概略範囲/ });
  if ((await pin.count()) === 0) return false;
  await pin.first().click();
  await page.waitForTimeout(500);
  const disclaimer = await page.locator("text=手動確認した代表点を囲んだ概略表示です").count();
  const confirmedDate = await page.locator("text=確認日：2026-08-22").count();
  console.log("  注意文の表示:", disclaimer > 0, " / 確認日の表示:", confirmedDate > 0);
  return disclaimer > 0 && confirmedDate > 0;
});

// 3. 駅を観る：雑司が谷駅の出入口3バッジ
await withRetry("雑司が谷駅の出入口3バッジ→同じ駅ページ", async (page) => {
  await page.goto(`${BASE_URL}/stations`, { waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(2000);
  const badges = page.getByRole("button", { name: /雑司が谷駅 出入口/ });
  const count = await badges.count();
  console.log("  出入口バッジの数:", count);
  if (count !== 3) return false;
  let allOpenSamePage = true;
  for (let i = 0; i < 3; i++) {
    await badges.nth(i).click({ force: true });
    await page.waitForTimeout(400);
    const title = await page.locator("text=雑司が谷駅／鬼子母神前停留場").count();
    if (title === 0) allOpenSamePage = false;
    const closeBtn = page.locator('button[aria-label*="閉じる"]').first();
    if ((await closeBtn.count()) > 0) await closeBtn.click().catch(() => {});
    await page.waitForTimeout(200);
  }
  return allOpenSamePage;
});

await browser.close();
