#!/usr/bin/env node
/**
 * 国土地理院「標高タイル」（DEM10B、10mメッシュ、地表面）から等高線GeoJSON相当のデータを
 * 事前生成するスクリプト。
 *
 * 【なぜこのスクリプトが必要か】
 * Claude（このアプリを実装しているセッション）が動いているサンドボックス環境は、
 * ネットワーク許可リストの制限により cyberjapandata.gsi.go.jp に一切接続できません
 * （curl・Node・Pythonいずれで試しても同じ制限）。そのため、このスクリプトは
 * すみれさんのPC（`npm run dev`が動いている環境）で一度だけ実行してください。
 * 実行後にできるJSONファイルはリポジトリに含めて配布するだけなので、
 * このスクリプトを毎回実行する必要はありません。
 *
 * 【使い方】
 *   1. 依存パッケージを一度だけインストール（このリポジトリのdevDependenciesに追加済み）：
 *      npm install
 *   2. まずは小さいテスト範囲（既存の徒歩ルート周辺、タイル数が少なく数十秒で終わる）で
 *      正しく動くか確認する：
 *        node scripts/generate_contours.mjs --area test
 *   3. 問題なければ、新宿区・豊島区・文京区をゆるく囲む範囲で本番生成する
 *      （タイル数が多いため数分かかります。GSIサーバーへの負荷を抑えるため
 *      タイル取得の間に短い待ち時間を入れています）：
 *        node scripts/generate_contours.mjs --area wards
 *   4. 生成された `src/data/contours_wards.json`（または `contours_test.json`）を
 *      そのままアプリに読み込ませます（コード側の対応は別途行います）。
 *
 * 【東京都本土全体（8回目改修で追加、9回目改修でメモリ不足対策を追加）】
 *   --area tokyo で23区＋多摩地域（伊豆・小笠原諸島は除く）を対象にできます。範囲が広い分、
 *   zoomは既定の14のままだとタイル数が1000枚を超え、処理にかなり時間がかかるため、
 *   低めのzoomを明示的に指定することを推奨します（zoom12で約91枚・数分、zoom13で約288枚・
 *   十分程度、zoom14で約1081枚・かなり時間がかかる見込み）。
 *
 *   【重要】zoom13の東京都本土全体はグリッドが約2000万画素になり、marching squares
 *   （等高線・標高帯の抽出処理）がこの画素数をそのまま処理しようとするとNode.jsのデフォルトの
 *   メモリ上限（約4GB）を使い切ってクラッシュします（9回目改修で実機にて確認・再現）。
 *   これを避けるため、`--downsample`オプションで等高線・標高帯の抽出処理**だけ**を粗いグリッドに
 *   間引けるようにしました（タイル取得時の解像度・標高値そのものは変えません）。またこのアプリの
 *   標高色スケール（elevationColor.ts）は45m以上をすべて同じ青系の色として扱うため、奥多摩の
 *   山地（〜雲取山2017m）まで細かく等高線・標高帯を生成するのは無駄が大きく、これも処理落ちの
 *   一因になります。`--maxM`（等高線の上限）・`--bandMaxM`（標高帯の上限）でこれ以上の高さは
 *   生成しないようにできます（実際の標高範囲・最大値はファイルのメタデータには引き続き正確に
 *   記録されます。生成を打ち切っているだけです）。
 *
 *   推奨コマンド（zoom13・グリッドを8x8＝64分の1に間引き・標高帯は0〜100mのみ生成）：
 *     node scripts/generate_contours.mjs --area tokyo --zoom 13 --downsample 8 --bandInterval 10 --bandMaxM 100 --maxM 100 --out src/data/contours_wards.json
 *
 *   タイル取得は312枚と数分かかるため、9回目改修で簡易ディスクキャッシュ（`.dem_tile_cache/`、
 *   gitignore済み）を追加しました。一度取得したタイルは再実行時に再ダウンロードしません
 *   （`--downsample`や`--bandMaxM`の値を変えて試行錯誤する際に有効です）。
 *
 * 【間隔（線の刻み・色分けの帯の太さ）を変える場合】
 *   --interval：等高線（線）の間隔（デフォルト5m）
 *   --bandInterval：標高の色分け（塗りつぶし）の帯の太さ（デフォルトは--intervalと同じ値）。
 *     等高線の間隔は変えずに、色分けだけ細かくしたい場合はこちらだけ指定してください。
 *     例：等高線は5mのまま、色分けだけ2m刻みにする
 *       node scripts/generate_contours.mjs --area wards --bandInterval 2
 *
 * 【9回目改修で追加したオプション（広域・メモリ対策用）】
 *   --downsample N：等高線・標高帯の抽出処理に渡す前に、標高グリッドをNxNブロックの平均値で
 *     間引く（デフォルト1＝間引かない）。タイル取得の解像度（zoom）はそのまま、抽出処理の
 *     計算量・メモリ使用量だけをN^2分の1に減らせる。Nは256の約数（2, 4, 8, 16等）を推奨。
 *   --maxM：等高線（線）を生成する標高の上限（デフォルトは上限なし＝実際の最大標高まで）。
 *   --bandMaxM：標高帯（塗りつぶし）を細かく生成する標高の上限（デフォルトは上限なし）。
 *     --bandMaxMを指定すると、それより高い区域は「1枚のまとめ帯」（overflowFill: true）として
 *     別途1回だけ生成し、アプリ側で固定の青紫色（elevationColor.tsのOVERFLOW_COLOR）で塗る
 *     （9回目改修で追加。それ以前は打ち切った標高より高い区域が何も塗られず、すみれさんから
 *     「わく（境界線）の左側の山地が色がついていないのは違和感がある」との指摘を受けた）。
 *     いずれも、実際に計測された標高の最小・最大値そのものは出力ファイルの
 *     elevationRangeMに正確に記録される（生成を打ち切っただけで、データを書き換えてはいない）。
 *
 * 【データについて】
 * - 出典：国土地理院 標高タイル（DEM10B、10mメッシュ、地表面）
 *   https://maps.gsi.go.jp/development/demtile.html
 * - 等高線は国土地理院が公式に提供する成果物ではなく、このスクリプトが
 *   標高タイルの数値を基に生成した参考等高線です（変換・加工した二次成果物）。
 * - 対象範囲は新宿区・豊島区・文京区の行政境界を正確にトレースしたものではなく、
 *   3区をゆるく囲む長方形（bounding box）です。境界付近では隣接区の等高線も
 *   含まれます（詳細はスクリプト内 WARDS_BBOX のコメント参照）。
 * - データに欠損（no-data）がある場合は周辺セルの平均値で簡易補間しており、
 *   欠損が多い場所（主に水面など）の等高線は参考程度に留めてください。
 */

import { PNG } from "pngjs";
import MarchingSquares from "marchingsquares";
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..");
// タイルの簡易ディスクキャッシュ（9回目改修で追加）。--area tokyoのように312枚規模の取得を
// 何度も試行錯誤する場合に、再ダウンロードを避けて時間を節約するためのもの。.gitignore済み。
const TILE_CACHE_DIR = join(REPO_ROOT, ".dem_tile_cache");

// ---- 対象範囲のプリセット ----
// test：既存の徒歩ルート・鉄道路線データと同じ範囲（rail_network_n02.jsonのboundingBoxUsedと同一）。
//       タイル数が少なく、スクリプトの動作確認に向く。
// wards：新宿区・豊島区・文京区をゆるく囲む長方形。各区役所・主要駅（新宿駅・池袋駅・
//       本郷三丁目駅・目白駅・高田馬場駅・大塚駅・巣鴨駅付近）が収まるよう、
//       実際の行政境界よりやや広めに取っている（正確な行政境界データは今回参照していない）。
// tokyo：東京都本土（23区＋多摩地域）をゆるく囲む長方形。伊豆諸島・小笠原諸島は対象外
//       （本州から1000km以上離れており、同じ長方形に含めるとタイル数が現実的でなくなるため）。
//       範囲が広いため、zoomはwards（14）より低め（12〜13程度）を推奨。タイル数の目安：
//       zoom12で約91枚、zoom13で約288枚、zoom14で約1081枚（安全上限2000枚に近づくため非推奨）。
//       標高の色分けも、都心の低地は細かく（bandInterval小さめ）、奥多摩の山地まで含めると
//       範囲全体の標高差が大きい（0m台〜雲取山2017m）ため、bandIntervalを大きめ（10m程度）に
//       する方がリング数・ファイルサイズを抑えられる。
const AREA_PRESETS = {
  test: {
    label: "テスト範囲（既存の徒歩ルート周辺）",
    latMin: 35.695,
    latMax: 35.735,
    lonMin: 139.695,
    lonMax: 139.735,
  },
  wards: {
    label: "新宿区・豊島区・文京区（概算のバウンディングボックス）",
    latMin: 35.68,
    latMax: 35.745,
    lonMin: 139.675,
    lonMax: 139.77,
  },
  tokyo: {
    label: "東京都本土（23区＋多摩地域。伊豆・小笠原諸島は除く。概算のバウンディングボックス）",
    latMin: 35.48,
    latMax: 35.9,
    lonMin: 138.92,
    lonMax: 139.93,
  },
};

// ---- CLI引数 ----
function parseArgs(argv) {
  // bandIntervalは未指定ならintervalと同じ値を使う（後段のmain()内で解決）
  const args = {
    area: "test",
    zoom: 14,
    interval: 5,
    major: 10,
    concurrency: 6,
    bandInterval: undefined,
    downsample: 1,
    maxM: undefined,
    bandMaxM: undefined,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--area") args.area = argv[++i];
    else if (a === "--zoom") args.zoom = Number(argv[++i]);
    else if (a === "--interval") args.interval = Number(argv[++i]);
    else if (a === "--bandInterval") args.bandInterval = Number(argv[++i]);
    else if (a === "--major") args.major = Number(argv[++i]);
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--downsample") args.downsample = Number(argv[++i]);
    else if (a === "--maxM") args.maxM = Number(argv[++i]);
    else if (a === "--bandMaxM") args.bandMaxM = Number(argv[++i]);
  }
  return args;
}

// ---- タイル座標変換（標準的なスリッピーマップ方式。GSI・OSM等で共通の方式） ----
// 参考：https://maps.gsi.go.jp/development/tileCoordCheck.html （タイル座標の考え方）
function lonToTileX(lonDeg, zoom) {
  const n = 2 ** zoom;
  return ((lonDeg + 180) / 360) * n;
}
function latToTileY(latDeg, zoom) {
  const n = 2 ** zoom;
  const latRad = (latDeg * Math.PI) / 180;
  return ((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n;
}
function tileXToLon(xTileFrac, zoom) {
  const n = 2 ** zoom;
  return (xTileFrac / n) * 360 - 180;
}
function tileYToLat(yTileFrac, zoom) {
  const n = 2 ** zoom;
  const t = Math.PI * (1 - (2 * yTileFrac) / n);
  return (Math.atan(Math.sinh(t)) * 180) / Math.PI;
}

// ---- GSI標高タイル（PNG）のデコード式 ----
// 出典：国土地理院「標高タイルの詳細仕様」https://maps.gsi.go.jp/development/demtile.html
// x = 2^16*R + 2^8*G + B
// x <  2^23 → h = x * u
// x == 2^23 → データなし（無効値）
// x >  2^23 → h = (x - 2^24) * u
// u = 0.01（単位：メートル）
const U = 0.01;
function decodeElevation(r, g, b) {
  const x = r * 65536 + g * 256 + b;
  if (x === 8388608) return null; // 2^23 = no data
  if (x < 8388608) return x * U;
  return (x - 16777216) * U; // 2^24
}

// ---- タイル取得（失敗・404は欠損として扱い、処理を止めない） ----
// ディスクキャッシュ（.dem_tile_cache/）を先に確認し、なければネットワーク取得してキャッシュに保存する。
// 戻り値の cached: true はネットワークアクセスを行わなかったことを示す（呼び出し側で待機時間をスキップするため）。
async function fetchTile(z, x, y) {
  const cachePath = join(TILE_CACHE_DIR, String(z), String(x), `${y}.png`);
  if (existsSync(cachePath)) {
    try {
      return { png: PNG.sync.read(readFileSync(cachePath)), cached: true };
    } catch {
      // キャッシュが壊れている場合は無視してネットワーク取得にフォールバック
    }
  }
  const url = `https://cyberjapandata.gsi.go.jp/xyz/dem_png/${z}/${x}/${y}.png`;
  try {
    const res = await fetch(url);
    if (!res.ok) return { png: null, cached: false }; // 海上など、タイル自体が存在しない範囲
    const buf = Buffer.from(await res.arrayBuffer());
    try {
      mkdirSync(dirname(cachePath), { recursive: true });
      writeFileSync(cachePath, buf);
    } catch (err) {
      console.warn(`  ! タイルキャッシュの書き込みに失敗（続行します）: ${err.message}`);
    }
    return { png: PNG.sync.read(buf), cached: false };
  } catch (err) {
    console.warn(`  ! タイル取得失敗 z${z}/${x}/${y}: ${err.message}`);
    return { png: null, cached: false };
  }
}

// ---- NaN（欠損）セルの簡易補間：近傍の有効値の平均で数回埋める ----
function fillGaps(grid, rows, cols, passes = 4) {
  for (let p = 0; p < passes; p++) {
    let remaining = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!Number.isNaN(grid[r][c])) continue;
        let sum = 0;
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
            const v = grid[rr][cc];
            if (!Number.isNaN(v)) {
              sum += v;
              count += 1;
            }
          }
        }
        if (count > 0) {
          grid[r][c] = sum / count;
        } else {
          remaining += 1;
        }
      }
    }
    if (remaining === 0) break;
  }
  // それでも埋まらないセル（範囲全体が欠損等）はグリッド全体の平均値で最終フォールバック
  let total = 0;
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!Number.isNaN(grid[r][c])) {
        total += grid[r][c];
        n += 1;
      }
    }
  }
  const fallback = n > 0 ? total / n : 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (Number.isNaN(grid[r][c])) grid[r][c] = fallback;
    }
  }
}

// ---- 簡易Douglas-Peucker間引き（ファイルサイズを抑えるため） ----
// 【重要な注意】等高線（marching squares）は、グリッド内部で完結する山・くぼ地の輪郭のように
// 「始点と終点が同じ座標の閉じたリング」になることが非常に多い。通常のDouglas-Peucker法は
// 始点・終点を結ぶ「弦」からの垂直距離で間引く点を選ぶが、閉じたリングでは弦の長さが0になり、
// 距離の計算式が全点で0を返してしまう（＝間引き対象が1つも見つからない）。その結果、
// リング全体が「始点と終点（＝同じ1点）」の2点だけに潰れてしまい、地図上では見えない点になる
// （実機で発生を確認・再現済み）。閉じたリングの場合は、始点から最も遠い点で2つに分割してから
// それぞれに通常のDouglas-Peucker法を適用することで、この問題を回避する。
function simplify(points, epsilon) {
  if (points.length <= 2) return points;
  const [x1, y1] = points[0];
  const [x2, y2] = points[points.length - 1];
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (dx === 0 && dy === 0) {
    // 閉じたリング（始点＝終点）：始点から最も遠い点で分割し、開いた線として再帰処理する
    let maxDist = 0;
    let maxIdx = 1;
    for (let i = 1; i < points.length - 1; i++) {
      const [px, py] = points[i];
      const dist = Math.hypot(px - x1, py - y1);
      if (dist > maxDist) {
        maxDist = dist;
        maxIdx = i;
      }
    }
    if (maxDist < epsilon) {
      // リング全体が間引きの許容誤差（epsilon）より小さい場合。
      // 【9回目改修で修正】以前はここで[始点・最遠点・終点]の3点を返していたが、始点＝終点（閉じた
      // リングの定義上必ず一致する）で中間点だけが別の場所にあるこの3点構成は、面積ゼロの「行って
      // 戻るだけの棘（スパイク）」にしかならず、線としても面としても意味のある形状を表現できない
      // （東京都本土全体をdownsample指定で生成した際、全リング・全区間の8割超がこの形になっていたことが
      // 実機データの検証で判明した——3点のうち始点と終点が同一座標という条件は満たすが、"すべての点が
      // 同一座標"を検出する旧isDegenerateチェックでは捕捉できていなかった）。
      // 許容誤差より小さい特徴は「このズーム・間引き設定では表現しない」という扱いにするのが正しいため、
      // 空配列を返す。呼び出し側の`if (simplified.length < 2) continue`（線）・
      // `if (simplified.length < 3) continue`（面のリング）が自動的にこれを除外する。
      return [];
    }
    const left = simplify(points.slice(0, maxIdx + 1), epsilon);
    const right = simplify(points.slice(maxIdx), epsilon);
    return left.slice(0, -1).concat(right);
  }

  const norm = Math.sqrt(dx * dx + dy * dy);
  let maxDist = 0;
  let maxIdx = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const dist = Math.abs(dy * px - dx * py + x2 * y1 - y2 * x1) / norm;
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplify(points.slice(0, maxIdx + 1), epsilon);
    const right = simplify(points.slice(maxIdx), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [points[0], points[points.length - 1]];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const preset = AREA_PRESETS[args.area];
  if (!preset) {
    console.error(`不明な --area 値: ${args.area}（test か wards を指定してください）`);
    process.exit(1);
  }
  const { latMin, latMax, lonMin, lonMax, label } = preset;
  const zoom = args.zoom;
  console.log(`対象範囲: ${label}`);
  console.log(`  緯度 ${latMin}〜${latMax} / 経度 ${lonMin}〜${lonMax} / ズーム ${zoom}`);

  // タイル範囲を算出（南北は反転している点に注意：緯度が高いほどタイルYは小さい）
  const xMinF = lonToTileX(lonMin, zoom);
  const xMaxF = lonToTileX(lonMax, zoom);
  const yMinF = latToTileY(latMax, zoom); // 北端
  const yMaxF = latToTileY(latMin, zoom); // 南端
  const xTileMin = Math.floor(xMinF);
  const xTileMax = Math.floor(xMaxF);
  const yTileMin = Math.floor(yMinF);
  const yTileMax = Math.floor(yMaxF);
  const tileCountX = xTileMax - xTileMin + 1;
  const tileCountY = yTileMax - yTileMin + 1;
  const totalTiles = tileCountX * tileCountY;
  console.log(`  タイル範囲: X ${xTileMin}〜${xTileMax}（${tileCountX}枚）/ Y ${yTileMin}〜${yTileMax}（${tileCountY}枚）= 合計${totalTiles}枚`);
  if (totalTiles > 2000) {
    console.error("タイル数が多すぎます（2000枚超）。--zoomを下げるか範囲を狭めてください。");
    process.exit(1);
  }

  const TILE_SIZE = 256;
  const rows = tileCountY * TILE_SIZE;
  const cols = tileCountX * TILE_SIZE;
  console.log(`  グリッドサイズ: ${cols} x ${rows} 画素`);

  // marchingsquares（isoLines）はプレーンな配列の配列を要求するため、
  // TypedArray（Float64Array等）ではなく通常のArrayを使う
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(NaN));

  let done = 0;
  let missing = 0;
  for (let ty = yTileMin; ty <= yTileMax; ty++) {
    for (let tx = xTileMin; tx <= xTileMax; tx++) {
      const { png, cached } = await fetchTile(zoom, tx, ty);
      done += 1;
      if (!png) {
        missing += 1;
      } else {
        const rowOffset = (ty - yTileMin) * TILE_SIZE;
        const colOffset = (tx - xTileMin) * TILE_SIZE;
        for (let py = 0; py < TILE_SIZE; py++) {
          for (let px = 0; px < TILE_SIZE; px++) {
            const idx = (py * TILE_SIZE + px) * 4;
            const r = png.data[idx];
            const g = png.data[idx + 1];
            const b = png.data[idx + 2];
            const h = decodeElevation(r, g, b);
            grid[rowOffset + py][colOffset + px] = h === null ? NaN : h;
          }
        }
      }
      if (done % 20 === 0 || done === totalTiles) {
        console.log(`  タイル取得 ${done}/${totalTiles}（欠損${missing}）`);
      }
      // GSIサーバーへの連続アクセスを避けるための小休止（ディスクキャッシュから読めた場合はスキップ）
      if (!cached) {
        await new Promise((r) => setTimeout(r, 40));
      }
    }
  }

  console.log("欠損セルを近傍補間中...");
  // Float64Arrayの行を通常配列的に扱えるようfillGaps内でNumber.isNaNを使う（型はFloat64Arrayのままでよい）
  fillGaps(grid, rows, cols);

  let minH = Infinity;
  let maxH = -Infinity;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = grid[r][c];
      if (v < minH) minH = v;
      if (v > maxH) maxH = v;
    }
  }
  console.log(`標高範囲: ${minH.toFixed(1)}m 〜 ${maxH.toFixed(1)}m`);

  const interval = args.interval;
  const major = args.major;
  const startLevel = Math.ceil(minH / interval) * interval;
  const rawEndLevel = Math.floor(maxH / interval) * interval;
  const endLevel =
    args.maxM !== undefined ? Math.min(rawEndLevel, Math.floor(args.maxM / interval) * interval) : rawEndLevel;

  function pixelToLonLat(px, py) {
    const xTileFrac = xTileMin + px / TILE_SIZE;
    const yTileFrac = yTileMin + py / TILE_SIZE;
    return [tileXToLon(xTileFrac, zoom), tileYToLat(yTileFrac, zoom)];
  }

  // ---- 等高線・標高帯の抽出用グリッドの間引き（9回目改修で追加） ----
  // marching squares（isoLines/isoBands）は、タイル取得時と同じ解像度のグリッドをそのまま渡すと
  // 東京都本土全体（zoom13で約2000万画素）のような広い範囲でメモリ不足（heap out of memory）を
  // 起こすことを実機で確認した。タイル取得・標高値そのものの解像度（zoom）は変えず、
  // 等高線・標高帯を抽出する直前だけ、downsample x downsampleブロックの平均値で粗いグリッドに
  // 変換することで、抽出処理の計算量・メモリ使用量をdownsample^2分の1に減らす。
  const downsample = Math.max(1, Math.round(args.downsample || 1));
  if (TILE_SIZE % downsample !== 0) {
    console.error(`--downsampleは${TILE_SIZE}の約数を指定してください（2, 4, 8, 16など）。指定値: ${downsample}`);
    process.exit(1);
  }
  let csGrid = grid;
  let csRows = rows;
  let csCols = cols;
  if (downsample > 1) {
    csRows = Math.floor(rows / downsample);
    csCols = Math.floor(cols / downsample);
    console.log(
      `  抽出用グリッドを${downsample}x${downsample}間引き: ${cols}x${rows} → ${csCols}x${csRows} 画素`
    );
    csGrid = Array.from({ length: csRows }, () => new Array(csCols).fill(0));
    for (let cr = 0; cr < csRows; cr++) {
      for (let cc = 0; cc < csCols; cc++) {
        let sum = 0;
        for (let dr = 0; dr < downsample; dr++) {
          const srcRow = grid[cr * downsample + dr];
          for (let dc = 0; dc < downsample; dc++) {
            sum += srcRow[cc * downsample + dc];
          }
        }
        csGrid[cr][cc] = sum / (downsample * downsample);
      }
    }
  }

  // 間引いたグリッド上の座標(csPx, csPy)を、そのブロックの中心にあたる元の画素座標に変換してから
  // 緯度経度へ変換する（downsample===1のときは従来どおりpixelToLonLatと完全に同じ結果になる）。
  function csPixelToLonLat(csPx, csPy) {
    if (downsample === 1) return pixelToLonLat(csPx, csPy);
    const px = csPx * downsample + downsample / 2;
    const py = csPy * downsample + downsample / 2;
    return pixelToLonLat(px, py);
  }

  // 簡易間引き（Douglas-Peucker）の許容誤差：抽出用グリッドの1〜2画素分に相当する角度差を目安にする
  const lonPerCsPixel = (lonMax - lonMin) / csCols;
  const epsilon = lonPerCsPixel * 1.5;

  const levels = [];
  for (let level = startLevel; level <= endLevel; level += interval) {
    const rawLines = MarchingSquares.isoLines(csGrid, level);
    const segments = [];
    for (const line of rawLines) {
      if (line.length < 2) continue;
      const lonLatPoints = line.map(([col, row]) => csPixelToLonLat(col, row));
      const simplified = simplify(lonLatPoints, epsilon);
      if (simplified.length < 2) continue;
      segments.push({
        geometry: { type: "LineString", coordinates: simplified },
      });
    }
    if (segments.length === 0) continue;
    levels.push({
      elevationM: level,
      major: level % major === 0,
      segmentCount: segments.length,
      segments,
    });
    console.log(`  標高${level}m: ${segments.length}本の等高線区間`);
  }

  // ---- 標高の色分け（塗りつぶし）用の面データ ----
  // 等高線（線）だけでは高低差が直感的に分からないというフィードバックを受けて追加。
  // isoBands()は指定した標高帯[lower, lower+bandWidth)を囲む閉じたリング（穴＝より高い区域を含む）を返す。
  // 1つの帯に複数リングが返ることがある（穴や離れた区域）。すべてを1つのpath要素にevenodd塗りで
  // まとめて描画すれば、穴（より高い区域）が正しくくり抜かれる。色そのものはアプリ側（RouteMap.tsx）で
  // 標高値から算出するため、ここでは標高範囲とリング座標だけを保存する。
  // 帯の太さ（bandInterval）は等高線の間隔（interval）と独立している
  // （すみれさんのフィードバック：等高線の間隔は変えずに、色分けだけ細かくしたい）。
  const bandInterval = args.bandInterval ?? interval;
  const bandStartLevel = Math.ceil(minH / bandInterval) * bandInterval;
  const rawBandEndLevel = Math.floor(maxH / bandInterval) * bandInterval;
  const bandEndLevel =
    args.bandMaxM !== undefined
      ? Math.min(rawBandEndLevel, Math.floor(args.bandMaxM / bandInterval) * bandInterval)
      : rawBandEndLevel;
  // isoBands()の生出力から、簡易間引き＋面積ゼロリングの除去まで行った有効なリング配列を作る共通処理
  // （通常の帯・末尾の「まとめ帯」の両方で使う）
  function buildValidRings(rawRings) {
    if (!rawRings || rawRings.length === 0) return [];
    const rings = [];
    for (const ring of rawRings) {
      if (ring.length < 3) continue;
      const lonLatPoints = ring.map(([col, row]) => csPixelToLonLat(col, row));
      const simplified = simplify(lonLatPoints, epsilon);
      if (simplified.length < 3) continue;
      // 念のための最終防御：simplify()が空配列を返すよう9回目改修で修正した後も、理論上ほかの経路で
      // 面積ゼロ（すべて同一直線上・点が重複）のリングが紛れ込む可能性はゼロではないため、
      // シューレース公式で実面積を計算し、ほぼゼロなら書き出し前に除外する
      // （8回目改修時点のisDegenerateチェックは「全点が同一座標」しか検出できず、
      // 「始点＝終点だが中間点が別の場所」という面積ゼロの棘を見逃していたことが9回目改修で判明した）。
      let shoelace = 0;
      for (let i = 0; i < simplified.length; i++) {
        const [x1, y1] = simplified[i];
        const [x2, y2] = simplified[(i + 1) % simplified.length];
        shoelace += x1 * y2 - x2 * y1;
      }
      if (Math.abs(shoelace / 2) < 1e-12) continue;
      rings.push({ geometry: { type: "LinearRing", coordinates: simplified } });
    }
    return rings;
  }

  const elevationBands = [];
  for (let lower = bandStartLevel - bandInterval; lower < bandEndLevel + bandInterval; lower += bandInterval) {
    const rawRings = MarchingSquares.isoBands(csGrid, lower, bandInterval);
    const rings = buildValidRings(rawRings);
    if (rings.length === 0) continue;
    elevationBands.push({
      elevationLowM: lower,
      elevationHighM: lower + bandInterval,
      ringCount: rings.length,
      rings,
    });
    console.log(`  標高帯${lower}〜${lower + bandInterval}m: ${rings.length}個のリング`);
  }

  // ---- 「まとめ帯」（--bandMaxMで打ち切った標高より高い区域を1枚でまとめて塗る帯） ----
  // 9回目改修で追加。すみれさんのフィードバック：「わく（東京都本土の境界線）の左側（山地）が
  // 色がついていないのは違和感がある。青紫で表現したらどうか」を受けたもの。bandMaxMより上を
  // 10m刻み等で細かく生成するのは処理コストが大きい（もともとbandMaxMを設けた理由そのもの）ため、
  // 代わりに[bandMaxM, 実際の最大標高]を1回のisoBands呼び出しでまとめて生成する
  // （呼び出し回数はこの1回だけ増えるのみで、処理コストへの影響はごくわずか）。
  // overflowFill: trueを付けて出力し、アプリ側（RouteMap.tsx）は通常のグラデーションではなく
  // 固定の青紫（elevationColor.tsのOVERFLOW_COLOR）で塗る。
  if (args.bandMaxM !== undefined && maxH > args.bandMaxM) {
    const overflowLower = args.bandMaxM;
    const overflowWidth = maxH - args.bandMaxM + 1; // +1は端数の取りこぼしを防ぐ安全マージン
    const rawRings = MarchingSquares.isoBands(csGrid, overflowLower, overflowWidth);
    const rings = buildValidRings(rawRings);
    if (rings.length > 0) {
      elevationBands.push({
        elevationLowM: overflowLower,
        elevationHighM: Math.ceil(maxH),
        ringCount: rings.length,
        rings,
        overflowFill: true,
      });
      console.log(`  まとめ帯${overflowLower}m〜${Math.ceil(maxH)}m（山地。青紫で表示）: ${rings.length}個のリング`);
    }
  }

  const dataset = {
    datasetId: `contours_${args.area}`,
    description: `国土地理院DEM10B標高タイルから生成した参考等高線（${label}）。国土地理院が公式に提供する等高線そのものではない。`,
    boundingBoxUsed: {
      latMin,
      latMax,
      lonMin,
      lonMax,
      note:
        args.area === "wards"
          ? "新宿区・豊島区・文京区をゆるく囲む長方形（正確な行政境界のトレースではない）"
          : args.area === "tokyo"
            ? "東京都本土（23区＋多摩地域）をゆるく囲む長方形。伊豆諸島・小笠原諸島は含まない"
            : "既存の徒歩ルート・鉄道路線データ（rail_network_n02.json）と同一の範囲",
    },
    sourceMetadata: {
      publisher: "国土地理院",
      dataset: "標高タイル（DEM10B、10mメッシュ、地表面）",
      url: "https://maps.gsi.go.jp/development/demtile.html",
      license: "国土地理院コンテンツ利用規約（出典明記で利用可）",
      attributionText: "地理院タイル（標高タイル）を加工して作成",
    },
    method:
      "各タイルをPNG標高タイルとして取得し、公式デコード式（x=2^16*R+2^8*G+B、h=x*0.01m、" +
      "x==2^23は無効値）で標高グリッドに変換。欠損セルは近傍平均で補間。marching squares法で" +
      `${interval}m間隔の等高線（線）と${bandInterval}m間隔の標高帯（塗りつぶし用の面）を抽出し、` +
      "Douglas-Peucker法で簡易間引き。色分けの色そのものはアプリ側で標高値から算出する" +
      "（このファイルには標高範囲と形状のみを保存）。" +
      (downsample > 1
        ? `等高線・標高帯の抽出処理は、タイル取得時の解像度をそのままmarching squaresに渡すとメモリ不足に` +
          `なる広域データ（9回目改修で対策）のため、抽出直前に${downsample}x${downsample}ブロックの` +
          `平均値へ間引いたグリッドを使用（タイル取得・標高値そのものの解像度は変えていない）。`
        : "") +
      (args.maxM !== undefined || args.bandMaxM !== undefined
        ? " このアプリの標高色スケールが45m以上を一律の色として扱うことに合わせ、" +
          (args.maxM !== undefined ? `等高線は${args.maxM}mまで、` : "") +
          (args.bandMaxM !== undefined ? `標高帯は${args.bandMaxM}mまで、` : "") +
          "それより高い区域の生成を打ち切っている（実際の標高最大値はelevationRangeM参照。データを書き換えたわけではない）。"
        : ""),
    intervalM: interval,
    bandIntervalM: bandInterval,
    majorIntervalM: major,
    zoomUsed: zoom,
    gridDownsample: downsample,
    contourMaxM: args.maxM ?? null,
    bandMaxM: args.bandMaxM ?? null,
    // 簡易間引き（Douglas-Peucker）の許容誤差（経度の度数）。9回目改修で追加。
    // 隣り合う標高帯どうしは、境界となる同じ実際の地形線を別々に（独立に）間引いているため、
    // 境界付近で最大この誤差ぶんだけ両者の線がずれることがある（実測で最大約185m、
    // downsample=8・zoom13の東京都全体データの場合）。アプリ側（RouteMap.tsx）はこの値を使って、
    // 現在の地図の縮尺に応じた継ぎ目を隠すための縁取り線の太さを動的に計算する。
    epsilonDeg: epsilon,
    elevationRangeM: { min: Math.round(minH * 10) / 10, max: Math.round(maxH * 10) / 10 },
    retrievedAt: "GENERATE_SCRIPT_RUN_DATE", // 実行時にすみれさんの環境で置き換えてください
    levels,
    elevationBands,
  };

  const outPath = args.out || join(REPO_ROOT, "src", "data", `contours_${args.area}.json`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(dataset));
  console.log(`書き出し完了: ${outPath}`);
  console.log(`（retrievedAtは仮の値です。書き出したJSON内の"GENERATE_SCRIPT_RUN_DATE"を実行日に置き換えてください）`);
}

main().catch((err) => {
  console.error("エラーで停止しました:", err);
  process.exit(1);
});
