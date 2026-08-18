import rawWalkingRouteJson from "./routes_mejiro-slope-to-omokagebashi.json";
import rawStationGroundPointsJson from "./station_ground_points.json";
import rawTodenStopsJson from "./toden_stop_points_n02.json";

import type {
  RawStationGroundPointsDataset,
  RawTodenStopsDataset,
  RawWalkingRoute,
} from "./rawTypes";

/**
 * 目白通り坂上 → 面影橋停留場 の徒歩ルートデータ。
 * 出典：claude/対象地域_一次情報リサーチメモ.md §9（地理院地図DEM1A、confidence: official）
 */
export const mejiroSlopeRoute: RawWalkingRoute = rawWalkingRouteJson as RawWalkingRoute;

/**
 * 各駅の地表代表地点（標高・出入口・エレベーター等の付帯情報を含む）。
 * 出典：claude/対象地域_一次情報リサーチメモ.md §4.1・§5.1
 */
export const stationGroundPoints: RawStationGroundPointsDataset =
  rawStationGroundPointsJson as RawStationGroundPointsDataset;

/**
 * 都電荒川線（東京さくらトラム）停留場の代表座標（国土数値情報N02由来）。
 * 出典：claude/対象地域_一次情報リサーチメモ.md §3.1
 *
 * 注意：これは国が公式に提供する停留場中心点ではなく、
 * 駅LineStringから算出したアプリ表示用の代表点（representativePointDisclaimer参照）。
 */
export const todenStops: RawTodenStopsDataset = rawTodenStopsJson as RawTodenStopsDataset;

export function findStationGroundPointById(id: string) {
  return stationGroundPoints.points.find((p) => p.id === id);
}

export function findTodenStopByName(stationName: string) {
  return todenStops.stops.find((s) => s.stationName === stationName);
}
