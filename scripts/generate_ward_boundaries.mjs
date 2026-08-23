// 41回目改修：すみれさんのご依頼「新宿区・豊島区・文京区の外枠を太くしてほしい」に対応するため、
// tokyo_3wards_chome_polygons.json（304町丁目ポリゴン）を区（city）単位で結合（dissolve）し、
// 区の外周線だけを別データとして生成する1回限りのビルドスクリプト。
//
// 個々の町丁目ポリゴンの内部境界（隣接する町丁目どうしの共有辺）を取り除き、区の外周だけを残す。
// turf.dissolve()はPolygon（MultiPolygonは不可）のFeatureCollectionと、結合キーにする
// プロパティ名（ここでは"city"）を受け取るため、まずMultiPolygon（新宿区山吹町のみ）を
// 単純なPolygonに分割してから渡す。
//
// 出力：src/data/ward_boundaries.json（区名ごとに1エントリ、rings=結合後のリング配列。
// 穴が生じた場合もそのまま保持し、地図側でfill-rule="evenodd"により正しく描画する）。
import fs from "node:fs";
import * as turf from "@turf/turf";

const SRC = "/home/claude/bisai-diorama/src/data/tokyo_3wards_chome_polygons.json";
const OUT = "/home/claude/bisai-diorama/src/data/ward_boundaries.json";

const geo = JSON.parse(fs.readFileSync(SRC, "utf-8"));

// MultiPolygon（新宿区山吹町）をPolygonへ分割し、city属性だけを保持したシンプルな
// FeatureCollectionを作る（turf.dissolveの入力要件）。
const simpleFeatures = [];
for (const f of geo.features) {
  const city = f.properties.city;
  if (f.geometry.type === "Polygon") {
    simpleFeatures.push(turf.polygon(f.geometry.coordinates, { city }));
  } else if (f.geometry.type === "MultiPolygon") {
    for (const polyCoords of f.geometry.coordinates) {
      simpleFeatures.push(turf.polygon(polyCoords, { city }));
    }
  }
}

const fc = turf.featureCollection(simpleFeatures);
const dissolved = turf.dissolve(fc, { propertyName: "city" });

// dissolve後、同じ区が複数Featureに分かれて残ることがある（飛び地等）。区ごとにまとめ、
// それぞれのPolygon/MultiPolygonからリング配列（[lng,lat][][]、複数ポリゴン・複数リングを
// フラットにまとめたもの）を作る。RouteMap.tsxのchoPolygons/choPolygonsと同じ
// 「rings: [number,number][][]」形状に揃え、既存の描画ロジック（evenoddで穴も正しく塗る）を
// そのまま再利用できるようにする。
const byCity = new Map();
for (const f of dissolved.features) {
  const city = f.properties.city;
  const rings =
    f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates.flat();
  if (!byCity.has(city)) byCity.set(city, []);
  byCity.get(city).push(...rings);
}

const wards = Array.from(byCity.entries()).map(([city, rings]) => ({
  city,
  ringCount: rings.length,
  rings,
}));

const totalVertices = wards.reduce(
  (sum, w) => sum + w.rings.reduce((s, r) => s + r.length, 0),
  0
);

const output = {
  datasetId: "tokyo-3wards-boundaries-dissolved",
  description:
    "tokyo_3wards_chome_polygons.json（すみれさんご提供、304町丁目）を区（city）単位でturf.dissolveし、" +
    "区の外周線だけを残したもの。個々の町丁目の内部境界は含まない。工事を覗く・文京区モードの地図で、" +
    "区の外枠を太く表示するために使う（41回目改修で新規追加）。",
  generatedFrom: "tokyo_3wards_chome_polygons.json",
  method: "@turf/turf dissolve()（propertyName: city）",
  wards,
};

fs.writeFileSync(OUT, JSON.stringify(output, null, 2), "utf-8");
console.log("wards:", wards.map((w) => `${w.city}（リング${w.ringCount}件）`).join(" / "));
console.log("total vertices:", totalVertices);
