/**
 * scripts/generate_hydrology.mjs
 *
 * 河川・水路・池沼（湖・池・貯水池・堀など）のレイヤー用データを生成するNode.jsスクリプト。
 * OpenStreetMapのデータをOverpass API経由で取得し、対象範囲でwaterway=river/stream/canal/ditch
 * （線）とnatural=water／landuse=reservoir（面）を抽出して src/data/hydrology_<area>.json に書き出す。
 *
 * 【なぜこの構成か（generate_contours.mjsと同じ理由）】
 * Claudeの実装セッション（サンドボックス）からは、ネットワーク許可リストの制限により
 * Overpass API（overpass-api.de等）に接続できないことを確認済み（cyberjapandata.gsi.go.jp・
 * nlftp.mlit.go.jp等と同様）。そのため、このスクリプトは担当者（すみれさん）の端末で
 * 実行してもらい、結果のJSONファイルをアプリに組み込む運用にしている
 * （rail_network_n02.json・contours_*.jsonと同じパターン）。
 *
 * 【データの確からしさについて】
 * OpenStreetMapは有志の投稿・編集によるコミュニティデータであり、国土地理院・国土交通省のような
 * 公的機関が一次情報として提供するデータではない。個々の川・池の名称・形状・実在の有無に
 * 誤り・欠落がある可能性がある。そのため、このデータの確からしさ区分は一律「推定（estimated）」
 * として扱う（datasetの`confidence`フィールド、およびDataDisclosurePanel.tsxの説明を参照）。
 *
 * 【対応していない範囲】
 * Overpass APIはwayだけでなくrelation（複数のwayを組み合わせたマルチポリゴン。皇居のお堀のような
 * 複雑な形状の水域で使われることがある）も返すことがあるが、このスクリプトはway（単純なポリゴン）
 * のみを取り込み、relationは件数を表示したうえでスキップする（穴あきポリゴンの正しい処理には
 * 追加の実装が必要なため、今回のバージョンでは見送った）。
 *
 * 使い方：
 *   node scripts/generate_hydrology.mjs --area wards
 *   node scripts/generate_hydrology.mjs --area tokyo
 *   node scripts/generate_hydrology.mjs --area wards --out src/data/hydrology_wards.json
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..");

// ---- 対象範囲のプリセット ----
// scripts/generate_contours.mjsのAREA_PRESETS（wards/tokyo）と同じバウンディングボックスを
// あえて重複定義している（このスクリプトは単独でも実行できるようにするため。値がずれないよう
// 変更する場合は両方のファイルを更新すること）。
const AREA_PRESETS = {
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

// ---- Overpass APIエンドポイント（先頭から順に試し、最初に成功したものを使う） ----
// 【追記】初回実行時、overpass-api.deがHTTP 406（Not Acceptable）を返す不具合が判明した。
// 調査の結果、overpass-api.deはUser-Agentが空・汎用的（Node.jsのfetchの既定値等）だと
// bot対策として拒否することがあると分かった（OSMコミュニティフォーラム・GitHub Issue等で報告例あり）。
// 対策として、下のfetchOverpass()で連絡先入りの具体的なUser-Agentヘッダーを付与するようにした。
// あわせて、同じOverpass-APIクラスタの別ミラー（z./lz4.）と、kumi.systems・private.coffeeも
// 候補に加えた（overpass.openstreetmap.ruは接続自体に失敗したため候補から外した）。
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://z.overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

// OverpassのAPI利用ガイドライン（https://wiki.openstreetmap.org/wiki/Overpass_API）は、
// 用途・連絡先が分かるUser-Agentの送信を推奨している。個人の連絡先（メールアドレス等）は
// このリポジトリがハッカソン提出物として公開される可能性があるため含めず、プロジェクト名と
// 用途のみを記載する。
const USER_AGENT = "bisai-diorama-hackathon/1.0 (Tokyo Governor's Cup Hackathon 2026; non-commercial data script)";

function parseArgs(argv) {
  const args = { area: "wards" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--area") args.area = argv[++i];
    else if (a === "--out") args.out = argv[++i];
  }
  return args;
}

function buildQuery({ latMin, lonMin, latMax, lonMax }) {
  const bbox = `${latMin},${lonMin},${latMax},${lonMax}`;
  return `
[out:json][timeout:180];
(
  way["waterway"~"^(river|stream|canal|ditch)$"](${bbox});
  way["natural"="water"](${bbox});
  way["landuse"="reservoir"](${bbox});
  relation["natural"="water"](${bbox});
);
out geom;
`;
}

async function fetchOverpass(query) {
  let lastErr = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      console.log(`  Overpass APIに問い合わせ中: ${endpoint} ...`);
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": USER_AGENT,
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) {
        console.warn(`  ! ${endpoint} がエラーを返しました（HTTP ${res.status}）。次の候補を試します。`);
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const json = await res.json();
      return { json, endpoint };
    } catch (err) {
      console.warn(`  ! ${endpoint} に接続できませんでした（${err.message}）。次の候補を試します。`);
      lastErr = err;
    }
  }
  throw new Error(
    `すべてのOverpass APIエンドポイントへの接続に失敗しました。ネットワーク環境（ファイアウォール等）をご確認ください。最後のエラー: ${lastErr?.message}`
  );
}

// OSMのway（"out geom;"で返る{lat,lon}の配列）を[lon,lat]の配列に変換
function wayToCoords(way) {
  return (way.geometry ?? []).filter(Boolean).map((pt) => [pt.lon, pt.lat]);
}

function isClosedRing(coords) {
  if (coords.length < 4) return false;
  const [x1, y1] = coords[0];
  const [x2, y2] = coords[coords.length - 1];
  return x1 === x2 && y1 === y2;
}

// 退化した（面積ゼロの）ポリゴンを除外するためのシューレース公式（generate_contours.mjsと同じ考え方）
function shoelaceArea(coords) {
  let sum = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const [x1, y1] = coords[i];
    const [x2, y2] = coords[i + 1];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum / 2);
}

// ポリゴンのバウンディングボックスの縦横をおおよそメートル単位に変換（小さい範囲なので簡易な換算で十分）
function bboxSizeMeters(coords) {
  const lons = coords.map((p) => p[0]);
  const lats = coords.map((p) => p[1]);
  const lonMin = Math.min(...lons);
  const lonMax = Math.max(...lons);
  const latMin = Math.min(...lats);
  const latMax = Math.max(...lats);
  const midLatRad = ((latMin + latMax) / 2 / 180) * Math.PI;
  const mPerDegLat = 111320;
  const mPerDegLon = 111320 * Math.cos(midLatRad);
  return {
    widthM: (lonMax - lonMin) * mPerDegLon,
    heightM: (latMax - latMin) * mPerDegLat,
  };
}

/**
 * OSMの natural=water タグは、独立した池・湖沼と、「川はここでこのくらいの幅がある」という
 * 川自体の水域幅を表すポリゴンの、性質が異なる2種類を区別せずに使っている。前者は名前が
 * 付いていることが多く、形もおおむね丸い・コンパクトなのに対し、後者は名前がなく、川の流路に
 * 沿って細長い（アスペクト比が高い）形状になることが多い。この違いを、名前の有無と形状の
 * 細長さから簡易に判定し、川の幅を表しているとみなせるものは"riverChannel"として区別する
 * （RouteMap.tsx側で、独立した池とは違う「川の一部」としての見た目にするため）。
 *
 * 【なぜ必要になったか】この判定を入れる前は、すべて同じ「池」として塗りつぶしていたため、
 * OSM側でたまたま川の幅がマッピングされている区間だけ太い水色のかたまりが浮いて見え、
 * それ以外の区間（幅データがない）は細い線だけになるという、区間ごとに見た目がちぐはぐな
 * 状態になっていた（すみれさんのフィードバック：「薄く水色に色がついているところと
 * 線だけのところがあるんだけど、このちがいは？」）。
 */
function classifyWaterBody(tags, coords) {
  if (tags.landuse === "reservoir") return "reservoir";
  const w = tags.water;
  if (w === "pond") return "pond";
  if (w === "lake") return "lake";
  if (w === "reservoir") return "reservoir";
  if (w === "moat") return "moat";
  if (w === "basin") return "basin";
  if (!tags.name) {
    const { widthM, heightM } = bboxSizeMeters(coords);
    const longSide = Math.max(widthM, heightM);
    const shortSide = Math.max(1, Math.min(widthM, heightM));
    if (longSide > 250 && longSide / shortSide > 4) {
      return "riverChannel";
    }
  }
  return "unknown";
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const preset = AREA_PRESETS[args.area];
  if (!preset) {
    console.error(`不明な--area指定: ${args.area}（wards または tokyo を指定してください）`);
    process.exit(1);
  }

  console.log(`対象範囲: ${preset.label}`);
  console.log(`  緯度 ${preset.latMin}〜${preset.latMax} / 経度 ${preset.lonMin}〜${preset.lonMax}`);

  const query = buildQuery(preset);
  const { json, endpoint } = await fetchOverpass(query);
  const elements = json.elements ?? [];
  console.log(`  取得要素数: ${elements.length}`);

  const rivers = [];
  const waterBodies = [];
  let skippedRelations = 0;
  let skippedInvalid = 0;

  for (const el of elements) {
    if (el.type !== "way") {
      if (el.type === "relation") skippedRelations++;
      continue;
    }
    const tags = el.tags ?? {};
    const coords = wayToCoords(el);
    if (coords.length < 2) {
      skippedInvalid++;
      continue;
    }

    if (tags.waterway) {
      rivers.push({
        id: `way/${el.id}`,
        name: tags.name ?? null,
        waterway: tags.waterway,
        geometry: { type: "LineString", coordinates: coords },
      });
      continue;
    }

    if (tags.natural === "water" || tags.landuse === "reservoir") {
      if (!isClosedRing(coords)) {
        skippedInvalid++;
        continue;
      }
      const area = shoelaceArea(coords);
      if (area < 1e-12) {
        skippedInvalid++;
        continue;
      }
      waterBodies.push({
        id: `way/${el.id}`,
        name: tags.name ?? null,
        kind: classifyWaterBody(tags, coords),
        geometry: { type: "Polygon", coordinates: [coords] },
      });
    }
  }

  console.log(`  河川・水路: ${rivers.length}本`);
  console.log(`  池・湖沼など: ${waterBodies.length}個`);
  if (skippedRelations > 0) {
    console.log(
      `  （マルチポリゴンで表現された水域 ${skippedRelations}件は、このバージョンのスクリプトでは未対応のため除外しました）`
    );
  }
  if (skippedInvalid > 0) {
    console.log(`  （座標が不十分・閉じていない等の理由で除外した要素: ${skippedInvalid}件）`);
  }

  const dataset = {
    datasetId: `hydrology_${args.area}`,
    description: `${preset.label}の河川・水路・池沼データ（OpenStreetMapより抽出）`,
    boundingBoxUsed: {
      latMin: preset.latMin,
      latMax: preset.latMax,
      lonMin: preset.lonMin,
      lonMax: preset.lonMax,
      note: preset.label,
    },
    sourceMetadata: {
      publisher: "OpenStreetMap contributors",
      license: "Open Database License (ODbL) 1.0",
      method:
        'Overpass API（Overpass QL）で waterway=river/stream/canal/ditch（線）と natural=water／landuse=reservoir（面）をバウンディングボックス内で抽出。"out geom;"で座標を直接取得しているため、追加のノード解決は行っていない。',
      endpointUsed: endpoint,
      note: "OpenStreetMapは有志の投稿・編集によるコミュニティデータであり、国土地理院・国土交通省のような公的機関の一次データではない。個々の川・池の名称・形状・実在の有無に誤り・欠落がある可能性がある。",
    },
    confidence: "estimated",
    retrievedAt: new Date().toISOString(),
    rivers,
    waterBodies,
  };

  const outPath = args.out
    ? join(REPO_ROOT, args.out)
    : join(REPO_ROOT, `src/data/hydrology_${args.area}.json`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(dataset, null, 2));
  console.log(`書き出し完了: ${outPath}`);
}

main().catch((err) => {
  console.error("失敗しました:", err);
  process.exit(1);
});
