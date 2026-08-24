import type { RoutePoint } from "@/types/routeBuilder";
import type { RouteSample } from "@/lib/route/interpolateRoute";
import type { ElevationSample } from "@/types/slopeRoute";

/**
 * 「坂を聴く」自分で道を指定する機能（第1段階・第2段階）のクライアント側API呼び出し。
 * 外部API（ルーティング・標高タイル）へは直接アクセスせず、必ずサーバー側のAPI Route
 * （/api/route、/api/elevation）を介して呼び出す（第1段階実装指示書§9、第2段階実装指示書§13）。
 */

export interface WalkingRouteResult {
  coordinates: { lat: number; lng: number }[];
  distanceMeters: number;
  /**
   * 【2026-08-24追記（61回目改修）】指定した地点（始点→経由点→終点）の、隣り合う2地点間ごとの
   * 実際の道のり（メートル）。長さは送信したpoints.length - 1。「大回りをしている可能性がある
   * 区間」を利用者に知らせるために、呼び出し側（CustomRouteBuilder.tsx）で直線距離と比較する。
   */
  legDistances: number[];
  /** 【2026-08-24追記（65回目改修）】実際にルートを生成したプロバイダ。 */
  provider: "ors" | "osrm";
  /**
   * 【2026-08-24追記（66回目改修）】送信した各地点（順番はリクエストと同じ）について、
   * 経路探索エンジンが実際にスナップした道路上の位置と、クリックした位置からのズレ
   * （メートル）。OSRMのときのみ値が入り、ORSのときは空配列になる（ORSにはこの情報が
   * 標準応答に含まれないため）。
   */
  waypointSnaps: { snapDistanceM: number; snappedLat: number; snappedLng: number }[];
}

export type WalkingRouteErrorKind = "no_route" | "network" | "invalid_request" | "provider_unavailable";

export class WalkingRouteError extends Error {
  kind: WalkingRouteErrorKind;

  constructor(kind: WalkingRouteErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

/**
 * 指定した地点（始点→経由点→終点、指定順）を必ず通る徒歩ルートを取得する。
 * pointsは呼び出し側の追加順の配列を想定しているが、念のためorderで並べ替えてから送る。
 *
 * 【2026-08-24追記（65回目改修）】`options.onlyProvider`を指定すると、通常の
 * 「ORS優先→OSRMフォールバック」ではなく、指定したプロバイダだけを試す（フォールバックしない）。
 * 「大回りの可能性がある区間だけ、今は使っていない方のプロバイダに問い合わせてみる」機能
 * （`CustomRouteBuilder.tsx`の「別の経路も試す」）のために追加した。
 */
export async function requestWalkingRoute(
  points: RoutePoint[],
  options?: { onlyProvider?: "ors" | "osrm" }
): Promise<WalkingRouteResult> {
  const sorted = [...points].sort((a, b) => a.order - b.order);
  const payload = {
    points: sorted.map((p) => ({ lat: p.lat, lng: p.lng })),
    ...(options?.onlyProvider ? { onlyProvider: options.onlyProvider } : {}),
  };

  let response: Response;
  try {
    response = await fetch("/api/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new WalkingRouteError("network", "ルートを作成できませんでした。もう一度お試しください。");
  }

  if (!response.ok) {
    let body: { error?: string; message?: string } = {};
    try {
      body = (await response.json()) as { error?: string; message?: string };
    } catch {
      // 応答がJSONとして解析できない場合は既定のメッセージのまま
    }
    if (body.error === "no_route") {
      throw new WalkingRouteError(
        "no_route",
        body.message ?? "この地点を通る徒歩ルートを作れませんでした。地点を少しずらしてお試しください。"
      );
    }
    if (body.error === "provider_unavailable") {
      throw new WalkingRouteError(
        "provider_unavailable",
        body.message ?? "指定したプロバイダは利用できません。"
      );
    }
    throw new WalkingRouteError(
      "network",
      body.message ?? "ルートを作成できませんでした。もう一度お試しください。"
    );
  }

  return (await response.json()) as WalkingRouteResult;
}

export type ElevationErrorKind = "unavailable" | "network" | "invalid_request";

export class ElevationError extends Error {
  kind: ElevationErrorKind;

  constructor(kind: ElevationErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

/**
 * 1mごとに補間した地点列（`interpolateRouteEveryMeter`の結果）をまとめて送り、各地点の標高を
 * 取得する（第2段階実装指示書§13）。1地点ごとの個別リクエストは行わず、必ずこの1回のAPI呼び出しで
 * まとめて送る（タイルの使い回し自体はサーバー側`/api/elevation`が担う）。
 */
export async function requestElevations(samples: RouteSample[]): Promise<ElevationSample[]> {
  const payload = {
    points: samples.map((s) => ({ distance: s.distance, lat: s.lat, lng: s.lng })),
  };

  let response: Response;
  try {
    response = await fetch("/api/elevation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ElevationError("network", "地形を調べられませんでした。もう一度お試しください。");
  }

  if (!response.ok) {
    let body: { error?: string; message?: string } = {};
    try {
      body = (await response.json()) as { error?: string; message?: string };
    } catch {
      // 応答がJSONとして解析できない場合は既定のメッセージのまま
    }
    throw new ElevationError(
      "unavailable",
      body.message ?? "地形を調べられませんでした。もう一度お試しください。"
    );
  }

  const data = (await response.json()) as { samples: ElevationSample[] };
  return data.samples;
}

const METERS_PER_DEG_LAT = 111320;

/**
 * 2地点間のおおよその距離（メートル）。正距円筒図法による近似（src/lib/routeGeometry.tsの
 * projectToLocalMetersと同じ考え方）。始点・終点が近すぎるかどうかの簡易判定にのみ使う。
 */
export function approxDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const metersPerDegLon = METERS_PER_DEG_LAT * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const dx = (b.lng - a.lng) * metersPerDegLon;
  const dy = (b.lat - a.lat) * METERS_PER_DEG_LAT;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * 【2026-08-24追記（63回目改修）】点pから、地点a→bを結ぶ線分までの最短距離（メートル）。
 * a・bの中間緯度を基準に、正距円筒図法でローカルなX・Y（メートル）へ変換してから、線分への
 * 垂線距離を求める（approxDistanceMetersと同じ近似方法）。
 *
 * 終点確定後に地図をタップして経由点を追加する際、タップした位置が「既存のどの区間（隣り合う
 * 2地点の間）に一番近いか」を判定するために使う。61回目改修では、追加した経由点を常に
 * 「終点の直前」に割り込ませていたが、タップした場所が始点寄り・別の区間の近くだと、経路の
 * 順番としては終点の直前のまま扱われてしまい、かえって大回りが悪化するという実機報告
 * （すみれさん「経由点を追加するとき、ゴールより大きな数字になるからもっと変なルートになる」）
 * を受けて、タップ位置に最も近い区間へ割り込ませる方式に変更した。
 */
export function distanceToSegmentMeters(
  p: { lat: number; lng: number },
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const refLat = (a.lat + b.lat) / 2;
  const metersPerDegLon = METERS_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180);
  const toLocalXY = (q: { lat: number; lng: number }) => ({
    x: (q.lng - a.lng) * metersPerDegLon,
    y: (q.lat - a.lat) * METERS_PER_DEG_LAT,
  });
  const originXY = toLocalXY(a);
  const endXY = toLocalXY(b);
  const pointXY = toLocalXY(p);

  const abx = endXY.x - originXY.x;
  const aby = endXY.y - originXY.y;
  const lengthSq = abx * abx + aby * aby;
  const t =
    lengthSq === 0
      ? 0
      : Math.max(0, Math.min(1, ((pointXY.x - originXY.x) * abx + (pointXY.y - originXY.y) * aby) / lengthSq));
  const closestX = originXY.x + t * abx;
  const closestY = originXY.y + t * aby;
  const dx = pointXY.x - closestX;
  const dy = pointXY.y - closestY;
  return Math.sqrt(dx * dx + dy * dy);
}
