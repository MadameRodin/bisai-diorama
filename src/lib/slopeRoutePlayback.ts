import type { RawRoutePoint, RawWalkingRoute } from "@/data/rawTypes";
import type { SlopeRoute, SlopeRouteSample } from "@/types/slopeRoute";
import { MAX_PLAYABLE_ELEVATION_KEY, isElevationKeyPlayable } from "@/lib/pianoKeys";

/**
 * 「坂を聴く」自分で道を指定する機能（第3段階）。第2段階で完成した標高付き1mサンプル
 * （`SlopeRoute`）を、既存の「坂を聴く」再生の仕組み（`useRoutePlayer`・`interpolateAlongRoute`・
 * `currentBearing`・`RouteMap`の現在地マーカー等が前提としている`RawWalkingRoute`形状）へ
 * 変換するだけの薄いアダプター。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第3段階 実装指示書 自作ルートの標高データを、既存の88鍵ピアノ再生につなぐ」
 * §2・§3（第1・第2段階の処理をやり直さない。既存の再生の仕組みだけを繋ぐ）。
 *
 * 【2026-08-24追記（59回目改修：絶対標高への統一）】当初は「そのルート自身の最低地点からの
 * 相対値」で鍵盤を決める既存仕様のままにしていたが、すみれさんのご指示により、標高そのものを
 * 鍵盤indexとして使う絶対対応（`src/lib/pianoKeys.ts`参照）へ統一した。既存の徒歩・都電・バス
 * サンプルの音の高さが変わることも含めて、すみれさんに確認済み。
 */

/**
 * ピアノ再生の対象範囲（標高0〜87m＝88鍵ピアノの鍵盤index 0〜87）。指示書§9〜§10・§34の
 * 安全弁で、標高データそのものを丸めたり削除したりはしない（あくまで「音声再生を提供するか
 * どうか」の判定にのみ使う）。実体は`src/lib/pianoKeys.ts`の`MAX_PLAYABLE_ELEVATION_KEY`
 * （既存の徒歩・都電・バスサンプルの再生可否判定とも共通の値）。
 */
export const MAX_PLAYABLE_ELEVATION_M = MAX_PLAYABLE_ELEVATION_KEY;

/**
 * このルートの最高地点・最低地点をそれぞれ鍵盤indexに丸めたとき、どちらも0〜87に収まって
 * いるかどうか。収まっていない場合、呼び出し側は「道をたどる」を表示せず、指示書§35の
 * 注記文言を表示する。
 */
export function isSlopeRoutePlayable(route: SlopeRoute): boolean {
  return (
    isElevationKeyPlayable(route.highestPoint.elevation) &&
    isElevationKeyPlayable(route.lowestPoint.elevation)
  );
}

/**
 * `SlopeRoute`（第2段階の成果物）を、既存の`useRoutePlayer`・`interpolateAlongRoute`が
 * そのまま扱える`RawWalkingRoute`へ変換する。
 *
 * 地点ラベル（`label`）は、自作ルートには既存サンプルのような名前付きの案内地点
 * （目白通り坂上・面影橋等）が存在しないため、架空の地名を作らず空文字のままにする
 * （`RoutePlayerControls`の現在地点表示では、地点名の欄が空のまま距離・標高だけ表示される）。
 * `level`は常に"surface"（地表）、`confidence`は"estimated"（国土地理院の標高タイル由来のため）
 * とする。
 */
export function buildRawWalkingRouteFromSlopeRoute(route: SlopeRoute): RawWalkingRoute {
  const routePoints: RawRoutePoint[] = route.samples.map((s, i) => ({
    sequence: i,
    label: "",
    latitude: s.lat,
    longitude: s.lng,
    elevationM: s.elevation,
    level: "surface",
    distanceM: s.distance,
    confidence: "estimated",
  }));

  // `route.distanceMeters`は経路探索エンジン（OSRM/ORS）が自己申告した道路距離であり、
  // 実際の1mサンプル列（`route.samples`、`interpolateRouteEveryMeter`が独自のHaversine計算で
  // 求めた累積距離）の終点とは、計算方法の違いによりわずかにズレることがある（54回目改修で
  // 発覚した不具合：エンジン申告値の方がわずかに大きいと、`interpolateAlongRoute`がprogress=1に
  // 達する前にサンプル列の終端を超えてしまい、そこから先は音・マーカーの位置が終端で固まった
  // まま、スライダーだけが100%まで進んでしまう）。`useRoutePlayer`・`interpolateAlongRoute`は
  // 「progress×totalDistanceMが必ずサンプル列の距離レンジ内に収まる」ことを前提にしているため、
  // 再生用のtotalDistanceMは、必ず実際のサンプル列の最後の地点の距離（累積距離の実測値）と
  // 一致させる。表示用の「約◯m」（`slopeRoute.distanceMeters`）はエンジン申告値のままでよい
  // （利用者に見せる距離と、内部の再生同期に使う距離は別々の値としてよい）。
  const lastSample = route.samples[route.samples.length - 1];

  return {
    routeId: "custom-route",
    name: "自分で指定した道",
    direction: "指定順",
    purpose: "custom-route-playback",
    totalDistanceM: lastSample.distance,
    totalElevationChangeM: route.elevationDifference,
    routePoints,
    source: route.source,
  };
}

/**
 * 【2026-08-24追記（71回目改修）】`SlopeRoute.samples`（起点→終点、指定順の1m地点列）を、
 * 「進む向きを入れ替える」表示用に反転する。実測地点そのもの（緯度経度・標高・elevationRaw）は
 * 一切変更せず、並び順と起点からの距離（distance）だけを組み替える（`reverseRoute`
 * 〔`src/lib/routeGeometry.ts`〕と同じ考え方）。
 *
 * すみれさんの実機報告「向きをかえても高低差グラフが変わらない」の原因調査で判明した不具合の
 * 修正用。以前は「進む向きを入れ替える」の状態（`reversed`）を`CustomRoutePlayer`だけが保持して
 * いたため、`CustomRouteBuilder`が高低差グラフ（`SlopeElevationChart`）へ渡す`samples`は常に
 * 元の向き（`slopeRoute.samples`そのまま）のままだった。既存サンプル（`RouteExperienceView`）の
 * 断面図（`ElevationProfile`）が、入れ替え後のルート（`reverseRoute`適用後）をそのまま渡す
 * 設計になっているのに揃え、`reversed`を`CustomRouteBuilder`側で保持したうえで、この関数で
 * 反転した`samples`を`SlopeElevationChart`へ渡すようにした。
 *
 * 距離の基準には`route.distanceMeters`（経路探索エンジンの自己申告値）ではなく、
 * `samples`自身の最後の地点の距離を使う（`buildRawWalkingRouteFromSlopeRoute`と同じ理由。
 * 54回目改修で発覚した、エンジン申告値とサンプル列実測値のわずかなズレを再発させないため）。
 */
export function reverseSlopeRouteSamples(samples: SlopeRouteSample[]): SlopeRouteSample[] {
  if (samples.length === 0) return samples;
  const total = samples[samples.length - 1].distance;
  return [...samples].reverse().map((s) => ({
    ...s,
    distance: total - s.distance,
  }));
}
