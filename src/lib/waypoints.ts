export type GuideCharacter = "shoebill" | "mole";

export interface WaypointZone {
  id: string;
  title: string;
  message: string;
  guide: GuideCharacter;
  minDistanceM: number;
  maxDistanceM: number;
  /** 「詳しく知る」で表示する既存資料からの出典・注意書き（新規の防災情報は作らない） */
  detail: string;
}

/**
 * 「目白通り坂上 → 面影橋停留場」ルート（routes_mejiro-slope-to-omokagebashi.json）専用の
 * ウェイポイント（案内が出る区間）定義。
 *
 * ⚠️重要：このルートは、文京区公式ページに記載された「胸突坂」そのものの地点データではない
 * 可能性がある（claude/対象地域_一次情報リサーチメモ.md §8参照）。チーム判断でコースDの
 * 代替データとして使用しているだけなので、ここでは案内文（表示文言）としてのみ「胸突坂」を
 * 使用し、元データ（routePointsのlabel）は一切変更していない。
 */
export const MEJIRO_SLOPE_WAYPOINTS: WaypointZone[] = [
  {
    id: "start",
    title: "目白通り坂上",
    message: "ここから神田川低地へ下っていきます。",
    guide: "shoebill",
    minDistanceM: 0,
    maxDistanceM: 60,
    detail:
      "標高：国土地理院「地理院地図」DEM1Aより取得（取得日2026-08-18、confidence: official）。座標は地理院地図上で個別に特定。",
  },
  {
    id: "steep-slope",
    title: "胸突坂（急坂区間）",
    message: "高低差を体で感じやすい急な坂です。",
    guide: "mole",
    minDistanceM: 150,
    maxDistanceM: 300,
    detail:
      "⚠️このルートは文京区公式ページに記載された「胸突坂」そのものの地点ではない可能性があります。地形・地域のテーマは近いものの、実際には「坂道上部→坂道中腹」区間の実測データを仮に使用しています。",
  },
  {
    id: "river",
    title: "神田川・面影橋",
    message: "川と低地の関係を、地上と断面から見てみましょう。",
    guide: "shoebill",
    minDistanceM: 360,
    maxDistanceM: 567.6,
    detail:
      "面影橋停留場の座標は、国土数値情報N02（鉄道データ）の駅LineStringから算出したアプリ表示用の代表点（国が公式に提供する停留場中心点ではない。data/toden_stop_points_n02.json参照）。",
  },
];

export function findWaypoint(
  distanceM: number,
  zones: WaypointZone[] = MEJIRO_SLOPE_WAYPOINTS
): WaypointZone | null {
  return zones.find((z) => distanceM >= z.minDistanceM && distanceM <= z.maxDistanceM) ?? null;
}
