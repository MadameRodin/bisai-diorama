/**
 * 国土交通省ハザードマップポータルサイト「重ねるハザードマップ」の色分けのうち、
 * 出典を確認できた「浸水深ランク別の色」だけを定数として持つ。
 *
 * 洪水浸水想定区域（flood）：
 *   国土数値情報のQGIS操作マニュアル（nlftp.mlit.go.jp/ksj/manual/QGIS_manual_02.htm）に、
 *   「洪水浸水想定区域図作成マニュアル」で指定された色として、ランク1（0m以上0.5m未満）が
 *   R:247 G:245 B:169 と明記されている。この値と一致する6ランク分の色見本を
 *   https://ton2net.com/shinsuishin-color/ （「現在の凡例」QGIS用色見本のまとめ）で確認し、
 *   ランク1の値が公式マニュアルの記載と一致することを確かめたうえで、残り5ランクもあわせて採用した。
 *
 * 高潮浸水想定区域（hightide）：
 *   タイルURL（03_hightide_l2_shinsuishin_data）が洪水（01_flood_l2_shinsuishin_data）と同じ
 *   「l2_shinsuishin（想定最大規模の浸水深）」という命名規則を使っており、同じ浸水深ランク・
 *   色分けの考え方に基づくと考えられるため、便宜上ここでも同じ色見本を表示に使っている。
 *   ただし洪水ほど出典を直接確認できていないため、アプリ内では「洪水と同じ考え方の目安」と断って表示する。
 *
 * 津波浸水想定（tsunami）・内水浸水想定区域（naisui）・土砂災害警戒区域（doseki/kyukeisha）は、
 * 独自の凡例（tsunamiはタイルURLに"newlegend"とあり、洪水と別の凡例と考えられる）を使っており、
 * このアプリでは正確な色の対応を出典付きで確認できなかったため、色見本は表示せず文章での説明のみに
 * とどめている（DataDisclosurePanel.tsx参照）。
 */

export interface HazardDepthStop {
  /** 浸水深の範囲の表示ラベル */
  label: string;
  rgb: [number, number, number];
}

/** 洪水・高潮共通で使う、浸水深ランク別の色（低い方から高い方の順）。 */
export const FLOOD_DEPTH_STOPS: HazardDepthStop[] = [
  { label: "0.5m未満", rgb: [247, 245, 169] },
  { label: "0.5〜3m", rgb: [255, 216, 192] },
  { label: "3〜5m", rgb: [255, 183, 183] },
  { label: "5〜10m", rgb: [255, 145, 145] },
  { label: "10〜20m", rgb: [242, 133, 201] },
  { label: "20m以上", rgb: [220, 122, 220] },
];

export function hazardStopColor(stop: HazardDepthStop): string {
  const [r, g, b] = stop.rgb;
  return `rgb(${r},${g},${b})`;
}

export type HazardKey = "flood" | "naisui" | "hightide" | "tsunami" | "doseki" | "kyukeisha";

/**
 * 「地図に重ねるレイヤーを選ぶ」パネルの「詳しく」に表示する、レイヤーごとの短い色の意味の説明。
 *
 * groupは、色の意味の系統が同じかどうかを表す（すみれさんのフィードバック：「全部☑すると色が重なって
 * わからなくなるから、意味がちがうところは同時に選べない方がいい」を受けて、MapLayerToggle.tsx側で
 * 同じgroup内は1つしか選べないようにする排他制御に使っている）。
 * - "suishin"：洪水・内水・高潮・津波。いずれも「浸水した場合の深さ」を色の濃さで表す考え方は共通だが、
 *   実際の色の刻み方（凡例）が同じと確認できているのは洪水・高潮のみ（FLOOD_DEPTH_STOPS参照）。
 * - "doshasaigai"：土石流・急傾斜地の崩壊。どちらも「警戒区域（イエローゾーン）／特別警戒区域
 *   （レッドゾーン）」という同じ通称・考え方の色分け。
 */
export interface HazardLayerInfo {
  key: HazardKey;
  label: string;
  group: "suishin" | "doshasaigai";
  /** 「詳しく」を開いたときに表示する短い説明文 */
  summary: string;
  /** 洪水・高潮のみtrue。FLOOD_DEPTH_STOPSの色見本もあわせて表示する */
  showDepthSwatches?: boolean;
}

export const HAZARD_LAYER_INFO: HazardLayerInfo[] = [
  {
    key: "flood",
    label: "洪水浸水想定区域（想定最大規模）",
    group: "suishin",
    summary:
      "色が濃くなる（黄色っぽい色→ピンク・紫）ほど、浸水した場合に想定される深さ（浸水深）が深いことを表します。国土交通省「洪水浸水想定区域図作成マニュアル」で指定された色を出典に確認済みです。",
    showDepthSwatches: true,
  },
  {
    key: "hightide",
    label: "高潮浸水想定区域",
    group: "suishin",
    summary:
      "洪水と同じ「想定最大規模の浸水深」という配信データの命名規則のため、洪水と同じ色見本を目安として表示しています。ただし洪水ほど厳密には出典を確認できていません。",
    showDepthSwatches: true,
  },
  {
    key: "naisui",
    label: "内水（雨水出水）浸水想定区域",
    group: "suishin",
    summary:
      "色が濃くなるほど浸水深が深いという考え方は洪水と共通ですが、色の刻み方（凡例）は洪水とは別のものです。正確な色の対応はこのアプリでは出典付きで確認できていません。",
  },
  {
    key: "tsunami",
    label: "津波浸水想定",
    group: "suishin",
    summary:
      "色が濃くなるほど浸水深が深いという考え方は共通ですが、洪水・高潮とは別の凡例（タイルの名前に'newlegend'とあり、別バージョンの凡例と考えられます）です。正確な色の対応はこのアプリでは出典付きで確認できていません。",
  },
  {
    key: "doseki",
    label: "土砂災害警戒区域（土石流）",
    group: "doshasaigai",
    summary:
      "黄色っぽい色は「土砂災害警戒区域」（通称イエローゾーン）、赤・オレンジ系の色は「土砂災害特別警戒区域」（通称レッドゾーン。建築などに規制がかかる区域）を表す、というのが一般的な色使いです。正確なRGB値はこのアプリでは出典付きで確認できていません。",
  },
  {
    key: "kyukeisha",
    label: "土砂災害警戒区域（急傾斜地の崩壊）",
    group: "doshasaigai",
    summary:
      "黄色っぽい色は「土砂災害警戒区域」（通称イエローゾーン）、赤・オレンジ系の色は「土砂災害特別警戒区域」（通称レッドゾーン。建築などに規制がかかる区域）を表す、というのが一般的な色使いです。正確なRGB値はこのアプリでは出典付きで確認できていません。",
  },
];
