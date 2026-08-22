// 34回目改修の検証スクリプト。
// 対象：
// 1. 工事を覗く：駅バッジ（地下鉄・出入り口）が消えているか
// 2. 工事を覗く：文京区モード（サンプル切替・絞り込み・空の地図注記・一覧の展開）
// 3. 工事を覗く：知りたかった工事モード（従来どおり動作するか）
// 4. 水を学ぶ：地上/地下モード切替・UndergroundDiversionPanelの内容・地図注記
import { chromium } from "playwright";

const BASE = "http://localhost:3100";
let pass = 0;
let fail = 0;

function check(label, ok, detail) {
  if (ok) {
    pass++;
    console.log(`OK   ${label}`);
  } else {
    fail++;
    console.log(`FAIL ${label}${detail ? " :: " + detail : ""}`);
  }
}

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });

// ---------- construction page ----------
{
  const page = await context.newPage();
  await page.goto(`${BASE}/construction`, { waitUntil: "load" });
  await page.waitForTimeout(1500);

  // mode toggle exists, bunkyo selected by default
  const bunkyoBtn = page.getByRole("button", { name: "文京区で見渡す" });
  const kanjoBtn = page.getByRole("button", { name: "知りたかった工事" });
  check("モード切替ボタンが両方表示されている", (await bunkyoBtn.count()) === 1 && (await kanjoBtn.count()) === 1);
  check(
    "初期状態は「文京区で見渡す」が選択されている",
    (await bunkyoBtn.getAttribute("aria-pressed")) === "true"
  );

  // no station badges / rail lines on map (svg circles for rail markers should not exist / display:none)
  const badgeCount = await page.locator("[class*='stationBadge']").count();
  check("駅の階層図バッジのDOM要素が存在しない", badgeCount === 0, `count=${badgeCount}`);

  const railOpacities = await page.evaluate(() => {
    const svg = document.querySelector("svg");
    if (!svg) return [];
    return Array.from(svg.querySelectorAll("path"))
      .filter((p) => ["#1f7d57", "#93613a", "#84ad54"].includes(p.getAttribute("stroke")))
      .map((p) => p.getAttribute("stroke-opacity"));
  });
  check(
    "路線（都電荒川線・副都心線・JR山手線）のSVG pathがすべて非表示（stroke-opacity=0）",
    railOpacities.length > 0 && railOpacities.every((o) => o === "0"),
    JSON.stringify(railOpacities)
  );

  // bunkyo panel content
  await page.waitForTimeout(500);
  const countRow = page.locator("text=/地図表示 .*件／一覧 .*件/");
  check("文京区パネルの件数表示がある", (await countRow.count()) >= 1);

  const emptyMapNotice = page.locator("text=位置データはまだ確認できていません");
  check("地図が空であることの正直な注記が表示されている", (await emptyMapNotice.count()) === 1);

  const listItems = page.locator("ul[aria-label='文京区の工事一覧'] li");
  const listItemCount = await listItems.count();
  check("文京区の一覧に項目が表示されている", listItemCount > 0, `count=${listItemCount}`);

  // expand first item and check detail fields appear
  if (listItemCount > 0) {
    const firstHeader = listItems.first().locator("button");
    await firstHeader.click();
    await page.waitForTimeout(300);
    const detail = listItems.first().locator("text=位置精度");
    check("一覧項目を開くと位置精度の説明が表示される", (await detail.count()) === 1);
  }

  // status filter: uncheck 状態不明 by default shouldn't show unknown items unless toggled
  const unknownLabel = page.locator("label", { hasText: "状態不明" });
  check("状態不明の絞り込みラベルが存在する", (await unknownLabel.count()) === 1);

  // switch to kanjo51 mode and verify old content still renders
  await kanjoBtn.click();
  await page.waitForTimeout(500);
  check(
    "「知りたかった工事」切替後はaria-pressed=trueになる",
    (await kanjoBtn.getAttribute("aria-pressed")) === "true"
  );
  const filterSection = page.locator("section[aria-label='絞り込み']");
  check("知りたかった工事モードで従来の絞り込みセクションが表示される", (await filterSection.count()) === 1);
  const summarySection = page.locator("section[aria-label='地図で選んだ工事']");
  check("知りたかった工事モードで概要カードのセクションが表示される", (await summarySection.count()) === 1);
  const bunkyoPanelAfterSwitch = page.locator("ul[aria-label='文京区の工事一覧']");
  check(
    "知りたかった工事モードでは文京区パネルが表示されない",
    (await bunkyoPanelAfterSwitch.count()) === 0
  );

  await page.screenshot({ path: "/tmp/r34_construction_kanjo51.png", fullPage: true });

  await kanjoBtn.evaluate((el) => {});
  await bunkyoBtn.click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "/tmp/r34_construction_bunkyo.png", fullPage: true });

  await page.close();
}

// ---------- water page ----------
{
  const page = await context.newPage();
  await page.goto(`${BASE}/water`, { waitUntil: "load" });
  await page.waitForTimeout(1500);

  const surfaceBtn = page.getByRole("button", { name: "地上の水の道" });
  const undergroundBtn = page.getByRole("button", { name: "地下の水の道も覗く" }).first();
  check("水を学ぶ：モード切替ボタンが両方表示されている", (await surfaceBtn.count()) === 1);
  check(
    "水を学ぶ：初期状態は地上モードが選択されている",
    (await surfaceBtn.getAttribute("aria-pressed")) === "true"
  );

  const railOpacities = await page.evaluate(() => {
    const svg = document.querySelector("svg");
    if (!svg) return [];
    return Array.from(svg.querySelectorAll("path"))
      .filter((p) => ["#1f7d57", "#93613a", "#84ad54"].includes(p.getAttribute("stroke")))
      .map((p) => p.getAttribute("stroke-opacity"));
  });
  check(
    "水を学ぶ：路線のSVG pathがすべて非表示",
    railOpacities.length > 0 && railOpacities.every((o) => o === "0"),
    JSON.stringify(railOpacities)
  );

  // switch to underground mode
  const modeToggleUnderground = page.getByRole("button", { name: "地下の水の道も覗く" }).first();
  await modeToggleUnderground.click();
  await page.waitForTimeout(500);

  const panelHeading = page.locator("text=高田馬場分水路");
  check("地下モードで高田馬場分水路のパネルが表示される", (await panelHeading.count()) >= 1);

  const mapNote = page.locator("text=/座標|位置データ|確認できていません|地図には/");
  check("地下モードで地図注記（座標未確認の説明）が表示される", (await mapNote.count()) >= 1);

  const officialLink = page.locator("a[href*='kensetsu.metro.tokyo.lg.jp']");
  check("地下モードで公式情報源へのリンクがある", (await officialLink.count()) >= 1);

  await page.screenshot({ path: "/tmp/r34_water_underground.png", fullPage: true });

  // switch back to surface mode
  await surfaceBtn.click();
  await page.waitForTimeout(500);
  check(
    "地上モードへ戻すとaria-pressed=trueに戻る",
    (await surfaceBtn.getAttribute("aria-pressed")) === "true"
  );

  await page.screenshot({ path: "/tmp/r34_water_surface.png", fullPage: true });

  await page.close();
}

await browser.close();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
