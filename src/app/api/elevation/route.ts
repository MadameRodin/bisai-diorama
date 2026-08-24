import { NextResponse } from "next/server";
import { getElevationsForPoints } from "@/lib/elevation/getElevations";

/**
 * 「坂を聴く」自分で道を指定する機能（第2段階）用の標高取得API。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第2段階 実装指示書 生成した道路ルートを1m間隔に分割し、標高データを取得する」§13。
 *
 * フロントで1mごとに補間した地点列（`interpolateRouteEveryMeter`の結果）をまとめて受け取り、
 * 国土地理院「標高タイル」から各地点の標高を取得して返す。1地点ごとの個別リクエストにはせず、
 * `getElevationsForPoints`側で同じタイルに含まれる地点をまとめてタイル取得する（指示書§12）。
 *
 * 一部地点の標高が取得できなくても（海上・タイル欠損・異常値等）、その地点だけ`elevation: null`
 * として返し、リクエスト全体は失敗させない（指示書§25）。
 */

interface InputPoint {
  distance: number;
  lat: number;
  lng: number;
}

function isValidInputPoint(p: unknown): p is InputPoint {
  if (typeof p !== "object" || p === null) return false;
  const c = p as Record<string, unknown>;
  return (
    typeof c.distance === "number" &&
    typeof c.lat === "number" &&
    typeof c.lng === "number" &&
    Number.isFinite(c.distance) &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng)
  );
}

/** 1リクエストあたりの上限地点数。極端に長いルートで無制限にタイルを取得しないための安全弁。 */
const MAX_POINTS_PER_REQUEST = 5000;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_request", message: "リクエストの形式が正しくありません。" },
      { status: 400 }
    );
  }

  const points = (body as { points?: unknown } | null)?.points;
  if (!Array.isArray(points) || points.length === 0 || !points.every(isValidInputPoint)) {
    return NextResponse.json(
      {
        error: "invalid_request",
        message: "地点（points）はdistance・lat・lngを持つ配列で、1地点以上指定してください。",
      },
      { status: 400 }
    );
  }

  if (points.length > MAX_POINTS_PER_REQUEST) {
    return NextResponse.json(
      {
        error: "invalid_request",
        message: `地点数が多すぎます（上限${MAX_POINTS_PER_REQUEST}地点）。`,
      },
      { status: 400 }
    );
  }

  const typedPoints = points as InputPoint[];

  let elevations: (number | null)[];
  try {
    elevations = await getElevationsForPoints(
      typedPoints.map((p) => ({ lat: p.lat, lng: p.lng }))
    );
  } catch (err) {
    console.error("[api/elevation] 標高取得処理に失敗:", err);
    return NextResponse.json(
      {
        error: "elevation_unavailable",
        message: "地形を調べられませんでした。もう一度お試しください。",
      },
      { status: 502 }
    );
  }

  const samples = typedPoints.map((p, i) => ({
    distance: p.distance,
    lat: p.lat,
    lng: p.lng,
    elevation: elevations[i] ?? null,
  }));

  return NextResponse.json({ samples });
}
