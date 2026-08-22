import type { RawRoutePoint, RawWalkingRoute } from "@/data/rawTypes";

export interface InterpolatedPoint {
  longitude: number;
  latitude: number;
  elevationM: number;
  distanceM: number;
  level: RawRoutePoint["level"];
  nearestLabel: string;
}

/**
 * ルート上の進み具合（0〜1）から、緯度経度・標高・距離を線形補間して求める。
 *
 * 地点間の標高・位置は直線補間の近似値であり、実際の道の形状（カーブ等）を
 * 正確に反映しない「体験用の模式表現」であることに留意（仕様書§20 DataConfidence参照）。
 */
export function interpolateAlongRoute(
  route: RawWalkingRoute,
  progress: number
): InterpolatedPoint {
  const points = route.routePoints;
  if (points.length === 0) {
    throw new Error("interpolateAlongRoute: route.routePoints is empty");
  }

  const clamped = Math.min(1, Math.max(0, progress));
  const targetDistance = clamped * route.totalDistanceM;

  if (targetDistance <= points[0].distanceM) {
    const p = points[0];
    return {
      longitude: p.longitude,
      latitude: p.latitude,
      elevationM: p.elevationM,
      distanceM: p.distanceM,
      level: p.level,
      nearestLabel: p.label,
    };
  }

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (targetDistance >= a.distanceM && targetDistance <= b.distanceM) {
      const segmentLength = b.distanceM - a.distanceM;
      const t = segmentLength === 0 ? 0 : (targetDistance - a.distanceM) / segmentLength;
      return {
        longitude: a.longitude + (b.longitude - a.longitude) * t,
        latitude: a.latitude + (b.latitude - a.latitude) * t,
        elevationM: a.elevationM + (b.elevationM - a.elevationM) * t,
        distanceM: targetDistance,
        level: a.level,
        nearestLabel: t < 0.5 ? a.label : b.label,
      };
    }
  }

  const last = points[points.length - 1];
  return {
    longitude: last.longitude,
    latitude: last.latitude,
    elevationM: last.elevationM,
    distanceM: last.distanceM,
    level: last.level,
    nearestLabel: last.label,
  };
}

/**
 * ルートの向きを反転する（2026-08-21、「坂を聴く」始点・終点入れ替え機能のため追加）。
 *
 * 実測地点そのもの（緯度経度・標高）は一切変更せず、並び順と起点からの距離（distanceM）だけを
 * 組み替える。架空の地点・標高を作らないという方針を保ったまま、既存の`interpolateAlongRoute`・
 * `useRoutePlayer`にそのまま渡せる形の`RawWalkingRoute`を返す。
 */
export function reverseRoute(route: RawWalkingRoute): RawWalkingRoute {
  const total = route.totalDistanceM;
  const reversedPoints: RawRoutePoint[] = [...route.routePoints]
    .reverse()
    .map((p, i) => ({
      ...p,
      sequence: i + 1,
      distanceM: total - p.distanceM,
    }));

  return {
    ...route,
    direction: `${route.direction}（反転）`,
    routePoints: reversedPoints,
  };
}

const METERS_PER_DEG_LAT = 111320;

/**
 * 緯度経度を、基準点（refLat, refLon）からの東西・南北方向のローカルメートル座標へ
 * 簡易変換する（正距円筒図法による近似。数百m規模の範囲でのみ妥当）。
 *
 * x: 東方向（+）のメートル
 * z: 北方向を-z、南方向を+zとする（3Dシーンで見下ろした際に北が奥＝画面奥行き方向になるようにするための向き）
 */
export function projectToLocalMeters(
  lat: number,
  lon: number,
  refLat: number,
  refLon: number
): { x: number; z: number } {
  const metersPerDegLon = METERS_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180);
  return {
    x: (lon - refLon) * metersPerDegLon,
    z: -(lat - refLat) * METERS_PER_DEG_LAT,
  };
}

/**
 * 2点間の方位角（真北を0度として時計回り、0〜360度）を計算する。
 * 現在地マーカーを進行方向へ向けるために使用する。
 */
export function bearingBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaLambda = toRad(lon2 - lon1);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);
  const theta = Math.atan2(y, x);

  return (toDeg(theta) + 360) % 360;
}

/**
 * 現在地からごくわずかに先の進み具合における地点を求め、そこへの方位角を返す。
 * 終点付近では代わりに直前の地点からの方位角を使う（先がないため）。
 */
export function currentBearing(route: RawWalkingRoute, progress: number): number {
  const EPSILON = 0.002;
  const clamped = Math.min(1, Math.max(0, progress));

  if (clamped >= 1 - EPSILON) {
    const behind = interpolateAlongRoute(route, Math.max(0, clamped - EPSILON));
    const here = interpolateAlongRoute(route, clamped);
    return bearingBetween(behind.latitude, behind.longitude, here.latitude, here.longitude);
  }

  const here = interpolateAlongRoute(route, clamped);
  const ahead = interpolateAlongRoute(route, clamped + EPSILON);
  return bearingBetween(here.latitude, here.longitude, ahead.latitude, ahead.longitude);
}
