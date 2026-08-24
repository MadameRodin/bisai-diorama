/**
 * 「坂を聴く」自分で道を指定する機能（第2段階）。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第2段階 実装指示書 生成した道路ルートを1m間隔に分割し、標高データを取得する」
 * （2026-08-24、すみれさんより）§1〜§8。
 *
 * 第1段階のAPI Route（/api/route）が返す道路座標列（地点間隔は不均一）を、始点からの
 * 累積距離1mごとの地点列へ変換する。ここでいう「1m」は、道路上を1m進むごとに標高を確認する
 * サンプリング間隔であり、標高データそのものが1m解像度であることを意味しない（指示書§2）。
 * この変換自体は緯度経度の単純な直線補間・累積距離の計算だけで完結する軽い処理のため、
 * サーバーを介さずクライアント側でそのまま実行してよい（重い処理は標高取得〔getElevations〕側）。
 */

export interface RouteCoordinate {
  lat: number;
  lng: number;
}

export interface RouteSample {
  distance: number;
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6371000;
/** これより短い線分は、重複座標等とみなして距離計算・補間の対象外にする（指示書§8）。 */
const MIN_SEGMENT_M = 0.01;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** 2地点間のHaversine距離（メートル）。指示書§3のコード例と同じ計算式。 */
export function distanceMeters(a: RouteCoordinate, b: RouteCoordinate): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/**
 * 道路ルート（座標列）を、始点からの累積距離1mごとの地点列へ変換する。
 *
 * 指示書§4〜§8のとおり：
 * - 各線分（隣接する2座標の間）ごとに1mを刻むのではなく、ルート全体の累積距離を基準にする
 *   （線分が切り替わっても距離のカウンタを0に戻さない。§5）。
 * - 緯度経度は線分内の比率（ratio）で単純に線形補間する（§6。数百m〜数km規模の街歩き用途では
 *   これで十分という指示書の判断のとおり）。
 * - 終点は必ず座標列の最後に保持する。ルート長が整数mちょうどでない限り、1m刻みの最後の
 *   整数値とは別に終点そのものを追加する（§7）。
 * - 距離が極端に小さい線分（重複座標等）はスキップし、処理が止まらないようにする（§8）。
 */
export function interpolateRouteEveryMeter(coordinates: RouteCoordinate[]): RouteSample[] {
  if (coordinates.length === 0) return [];
  if (coordinates.length === 1) {
    return [{ distance: 0, lat: coordinates[0].lat, lng: coordinates[0].lng }];
  }

  const samples: RouteSample[] = [{ distance: 0, lat: coordinates[0].lat, lng: coordinates[0].lng }];
  let cumulativeDistance = 0;
  let nextSampleDistance = 1;

  for (let i = 0; i < coordinates.length - 1; i += 1) {
    const a = coordinates[i];
    const b = coordinates[i + 1];
    const segmentDistance = distanceMeters(a, b);
    if (segmentDistance < MIN_SEGMENT_M) continue;

    const segmentStart = cumulativeDistance;
    const segmentEnd = cumulativeDistance + segmentDistance;

    while (nextSampleDistance < segmentEnd) {
      const ratio = (nextSampleDistance - segmentStart) / segmentDistance;
      samples.push({
        distance: nextSampleDistance,
        lat: a.lat + (b.lat - a.lat) * ratio,
        lng: a.lng + (b.lng - a.lng) * ratio,
      });
      nextSampleDistance += 1;
    }

    cumulativeDistance = segmentEnd;
  }

  const last = coordinates[coordinates.length - 1];
  const lastSample = samples[samples.length - 1];
  // 終点は必ず保持する（1m刻みの最後の整数値と一致しなくても追加する。指示書§7）。
  if (Math.abs(lastSample.distance - cumulativeDistance) > 1e-6) {
    samples.push({ distance: cumulativeDistance, lat: last.lat, lng: last.lng });
  }

  return samples;
}

/**
 * 開発確認用：1m地点列のdistanceが0→1→2→…と連続しているか、途中でリセットされていないかを
 * 検証する（指示書§21）。本番のUIには出さず、開発時のみconsoleに警告を出す。
 */
export function debugCheckSampleDistances(samples: RouteSample[]): void {
  if (process.env.NODE_ENV === "production") return;
  for (let i = 1; i < samples.length; i += 1) {
    if (samples[i].distance < samples[i - 1].distance) {
      console.warn(
        `[interpolateRoute] distanceが後退しています（index ${i - 1}: ${samples[i - 1].distance} → index ${i}: ${samples[i].distance}）。ルート補間のロジックを確認してください。`
      );
      return;
    }
  }
}
