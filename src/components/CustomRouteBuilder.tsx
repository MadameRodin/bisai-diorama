"use client";

import { useCallback, useMemo, useState } from "react";
import CustomRouteMap from "./CustomRouteMap";
import SlopeElevationChart from "./SlopeElevationChart";
import CustomRoutePlayer from "./CustomRoutePlayer";
import { MAX_VIA_POINTS, type BuilderStage, type RoutePoint } from "@/types/routeBuilder";
import {
  ElevationError,
  WalkingRouteError,
  approxDistanceMeters,
  distanceToSegmentMeters,
  requestElevations,
  requestWalkingRoute,
} from "@/lib/customRouteApi";
import { debugCheckSampleDistances, interpolateRouteEveryMeter } from "@/lib/route/interpolateRoute";
import { SlopeRouteBuildError, buildSlopeRoute } from "@/lib/slopeRoute";
import { MAX_PLAYABLE_ELEVATION_M, isSlopeRoutePlayable, reverseSlopeRouteSamples } from "@/lib/slopeRoutePlayback";
import type { SlopeRoute } from "@/types/slopeRoute";
import styles from "./CustomRouteBuilder.module.css";

/** ローディング表示の段階（第2段階実装指示書§19「道を確認しています…」→「地形を調べています…」）。 */
type LoadingPhase = "idle" | "checkingRoute" | "checkingTerrain";

/**
 * 【57回目改修】地点同士の最低距離チェック（指示書§14「始点と終点を少し離して選んでください」を
 * 56回目改修の座標調査後に経由点同士にも拡大したもの）は、「使いにくい」というすみれさんの
 * フィードバックを受けて廃止した。代わりに、経由点の丸印マーカーをタップするとその場で該当の
 * 経由点だけを削除できる仕組み（`handlePointDelete`）に置き換えている。
 *
 * 【2026-08-24追記（61回目改修）】58回目改修後もなお「終点で道草を食う」という実機報告があり、
 * すみれさんが送ってくれた座標を確認したところ、経由点同士の直線距離は短いのに、経路探索
 * エンジンが実際には70〜90m離れた別の区画まで大回りしてから戻ってきていることが判明した
 * （座標処理・線の描画自体は正しく、道路網の都合による経路探索エンジンの自然な振る舞いと判断）。
 * すみれさんと相談し、次の2点を追加した。
 * 1. 「区間ごとの道のり」を座標確認パネルに追加し、直線距離に対して実際の道のりが明らかに
 *    長い区間（大回りの可能性がある区間）を目立たせる（`buildSegmentInfos`参照）。
 * 2. 経路を作り終えた（`stage === "complete"`）あとも、経由点が10か所未満なら地図をタップして
 *    経由点を追加できるようにした。これまでは終点を置いた時点で地図クリックが無効になり、
 *    大回りに気づいても「やり直す」で最初から作り直すしかなかった（すみれさんのご指摘
 *    「経由点をクリックすると再度道を描いてくれるが、経由点を増やせない」への対応）。
 */

/**
 * 区間（隣り合う2地点間）が「大回り」に見えるかどうかの目安。実際の道のりが直線距離の
 * `DETOUR_RATIO_THRESHOLD`倍を超え、かつ差が`DETOUR_MIN_EXCESS_M`m以上ある場合にのみ
 * 「大回りの可能性」として表示する。単純な倍率だけだと、短い区間（数mの直線距離）でのごく
 * 普通の道なりのズレまで大量に「大回り」表示されてしまうため、絶対値の差も条件に加えている。
 * あくまで利用者に気づいてもらうための目安であり、地点や座標そのものを自動で書き換えたり
 * 削除したりはしない（指示書の「架空の座標を作らない」方針を踏襲）。
 */
const DETOUR_RATIO_THRESHOLD = 1.8;
const DETOUR_MIN_EXCESS_M = 15;

/**
 * 【2026-08-24追記（66回目改修）】地点ごとのスナップ距離（クリックした位置から、経路探索
 * エンジンが実際に採用した道路上の位置までのズレ、メートル）が、この値を超えたら
 * 「別の道路に吸われている可能性」として目立たせる。区間の大回り判定（DETOUR_MIN_EXCESS_M）と
 * 同じ15mを目安値として使う。
 */
const SNAP_DISTANCE_WARNING_M = 15;

/** 地点（始点・経由点・終点）の表示ラベル（例："S(始点)"・"2(経由点)"・"G(終点)"）を統一して作る。 */
function labelForPoint(p: RoutePoint): string {
  return p.type === "start" ? "S(始点)" : p.type === "end" ? "G(終点)" : `${p.order}(経由点)`;
}

interface SegmentInfo {
  fromLabel: string;
  toLabel: string;
  straightM: number;
  actualM: number | null;
  isLong: boolean;
}

/**
 * クリックした地点（指定順に並べ替え済み）と、経路探索エンジンが返した区間ごとの道のり
 * （`legDistances`）を突き合わせ、区間ごとの直線距離・実際の道のり・「大回りの可能性」を
 * まとめる。`legDistances`の長さが地点数と合わない（エンジンやプロバイダの応答形式の違い等）
 * 場合は、該当区間の実際の道のりを不明（null）として扱い、大回り判定はしない（誤検知を避ける）。
 */
function buildSegmentInfos(clickedPoints: RoutePoint[], legDistances: number[]): SegmentInfo[] {
  const sorted = [...clickedPoints].sort((a, b) => a.order - b.order);

  const infos: SegmentInfo[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const straightM = approxDistanceMeters(sorted[i], sorted[i + 1]);
    const actualM = i < legDistances.length ? legDistances[i] : null;
    const isLong =
      actualM !== null &&
      actualM > straightM * DETOUR_RATIO_THRESHOLD &&
      actualM - straightM > DETOUR_MIN_EXCESS_M;
    infos.push({
      fromLabel: labelForPoint(sorted[i]),
      toLabel: labelForPoint(sorted[i + 1]),
      straightM,
      actualM,
      isLong,
    });
  }
  return infos;
}

interface PointSnapInfo {
  label: string;
  snapDistanceM: number;
  isFar: boolean;
}

/**
 * 【2026-08-24追記（66回目改修）】クリックした地点（指定順に並べ替え済み）と、経路探索エンジンが
 * 返した地点ごとのスナップ距離（`waypointSnaps`）を突き合わせる。区間の大回り（`buildSegmentInfos`）
 * だけでは「始点・終点のどちらが原因か」まで分からないため、地点単位でも確認できるようにした
 * （すみれさんの実機報告「S→1のように近接した区間で大回りが続く」の原因切り分け用）。
 * `waypointSnaps`が空（ORSで生成した場合）のときは空配列を返す。
 */
function buildPointSnapInfos(
  clickedPoints: RoutePoint[],
  waypointSnaps: { snapDistanceM: number }[]
): PointSnapInfo[] {
  if (waypointSnaps.length === 0) return [];
  const sorted = [...clickedPoints].sort((a, b) => a.order - b.order);
  return sorted.map((p, i) => {
    const snapDistanceM = i < waypointSnaps.length ? waypointSnaps[i].snapDistanceM : 0;
    return { label: labelForPoint(p), snapDistanceM, isFar: snapDistanceM > SNAP_DISTANCE_WARNING_M };
  });
}

/**
 * 既存の地点配列（points、順不同）に、order値が`insertAfterOrder`の地点の直後に新しい経由点を
 * 割り込ませる。`insertAfterOrder`より後ろの地点（経由点・終点）のorderは1つずつ繰り下げる。
 * 「終点確定後に地図をタップして経由点を追加する」（63回目改修）と「大回り区間に別ルートの
 * 候補地点を差し込む」（65回目改修）の両方から共通で使う。
 */
function insertViaAfterOrder(points: RoutePoint[], insertAfterOrder: number, lat: number, lng: number): RoutePoint[] {
  return [
    ...points.map((p) => (p.order > insertAfterOrder ? { ...p, order: p.order + 1 } : p)),
    { lat, lng, type: "via" as const, order: insertAfterOrder + 1 },
  ];
}

/**
 * 座標列（道なりの並び）の中から、始点からの累積距離（Haversine近似）が全体のちょうど半分に
 * 一番近い地点を返す。「大回りの可能性がある区間だけ、別の経路探索プロバイダに問い合わせて
 * 見つかった、より短い道」の代表地点を1つだけ経由点として提案するために使う（見つかった道の
 * 座標をすべて経由点にすると多くなりすぎるため、道の途中のだいたい真ん中の1点だけを提案する）。
 */
function pointNearestToMidDistance(coordinates: { lat: number; lng: number }[]): { lat: number; lng: number } {
  const cumulative: number[] = [0];
  for (let i = 1; i < coordinates.length; i++) {
    cumulative.push(cumulative[i - 1] + approxDistanceMeters(coordinates[i - 1], coordinates[i]));
  }
  const target = cumulative[cumulative.length - 1] / 2;
  let bestIndex = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < cumulative.length; i++) {
    const diff = Math.abs(cumulative[i] - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIndex = i;
    }
  }
  return coordinates[bestIndex];
}

/**
 * 【2026-08-24追記（65回目改修）】区間ごとの「別の経路も試す」機能の進行状況。すみれさんの
 * ご提案「大回りの可能性があるルートを示し、最短にするかどうか問い合わせる」への対応。
 * segmentInfosの配列indexをキーにして、区間ごとに独立して状態を持つ（複数の大回り区間が
 * あっても、それぞれ別々に試せる）。
 */
type RerouteState =
  | { status: "loading" }
  | { status: "improved"; distanceMeters: number; coordinates: { lat: number; lng: number }[] }
  | { status: "no_improvement"; distanceMeters: number }
  | { status: "error"; message: string };

/** 座標確認用パネル（56回目改修）で、道の座標列の始点側・終点側それぞれ何件まで表示するか。 */
const DEBUG_COORDS_PER_END = 15;

/** クリックした地点を「S(始点): 緯度, 経度」のような1行ずつのテキストに整形する（座標確認用）。 */
function formatClickedPoints(points: RoutePoint[]): string {
  return points.map((p) => `${labelForPoint(p)}: ${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`).join("\n");
}

/**
 * 経路探索エンジンが返した座標列を「[番号] 緯度, 経度」のような1行ずつのテキストに整形する
 * （座標確認用）。件数が多い場合は、始点側・終点側それぞれ`DEBUG_COORDS_PER_END`件までに絞り、
 * 中間は省略する（「始点⇄①」「③⇄終点」の道草調査には、道の両端付近の座標だけあれば十分なため）。
 */
function formatRouteCoordinates(coordinates: { lat: number; lng: number }[]): string {
  const formatOne = (c: { lat: number; lng: number }, i: number) => `[${i}] ${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}`;

  if (coordinates.length <= DEBUG_COORDS_PER_END * 2) {
    return coordinates.map(formatOne).join("\n");
  }

  const head = coordinates.slice(0, DEBUG_COORDS_PER_END).map(formatOne);
  const tailStartIndex = coordinates.length - DEBUG_COORDS_PER_END;
  const tail = coordinates
    .slice(-DEBUG_COORDS_PER_END)
    .map((c, i) => formatOne(c, tailStartIndex + i));
  const omitted = coordinates.length - DEBUG_COORDS_PER_END * 2;

  return [...head, `…（中間 ${omitted}件を省略）…`, ...tail].join("\n");
}

/**
 * 「坂を聴く」自分で道を指定する機能（第1段階・第2段階）。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第1段階 実装指示書 自分で道を指定して、道路に沿ったルートを地図上に表示する」
 * および「『坂を聴く』第2段階 実装指示書 生成した道路ルートを1m間隔に分割し、標高データを取得する」
 * （2026-08-24、すみれさんより）。第1段階（始点→経由点最大10か所→終点を指定→道路に沿った
 * 徒歩ルートを表示）に続き、第2段階として、生成されたルートを1mごとに補間し、各地点の標高を取得して
 * 最高地点・最低地点・高低差を表示するところまでを実装した。音階化・再生・「道をたどる」ボタン・
 * 保存・共有は第2段階実装指示書§29により対象外（このコンポーネントには「道をたどる」ボタン自体を
 * 置いていない）。
 *
 * 第3段階（自作ルートの標高データを既存の88鍵ピアノ再生につなぐ）として、生成済みの標高付き
 * ルート（`slopeRoute`）を「道をたどる」で再生できるようにした（`CustomRoutePlayer`参照）。
 * 標高の音階変換・再生の仕組みそのものは既存サンプル（`RouteExperienceView`）から一切変更して
 * いない。最高標高が88mを超えるルートは、指示書§9〜§10の安全弁により再生ボタンを表示しない
 * （地図・統計・断面図はそのまま表示する）。
 *
 * 地点の状態遷移（指示書§2・§6）：
 * "start" → 地図クリックで始点登録 → "via"
 * "via"   → 地図クリックで経由点追加（最大10か所）。「終点を選ぶ」を押すと "end" へ
 * "end"   → 地図クリックで終点登録 → "complete"（「この道をつくる」が押せる状態）
 * 「1つ戻す」は、終点設定後なら終点を消して"end"に戻し、経由点があれば最後の経由点を消し、
 * どちらもなければ始点自体を消して"start"に戻す（＝常に「最後に追加した地点」を消す）。
 * 「やり直す」はすべてを消して"start"に戻す。
 *
 * 【2026-08-24追記（61回目改修）】"complete"（終点確定後）でも、経由点が10か所未満なら地図
 * タップで経由点を追加できるようにした（`handleMapClick`の"complete"分岐）。道は地点が変わった
 * ため作り直しになる（既存の経由点削除・地点変更と同じ挙動）。あわせて、経路探索エンジンが
 * 返す区間ごとの道のり（`legDistances`）と直線距離を比較し、明らかに長い（大回りの可能性がある）
 * 区間があれば、座標確認パネルを開かなくても気づけるよう目立つ注記を出すようにした
 * （`buildSegmentInfos`・`longSegments`参照）。
 *
 * 【2026-08-24さらに追記（63回目改修）】61回目改修では、地図タップで追加した経由点を常に
 * 「終点の直前」に割り込ませていたが、すみれさんの実機報告により、大回りが起きている区間から
 * 離れた場所をタップしても終点の直前として扱われ、かえって大回りが悪化する（順番が噛み合わない）
 * ことが判明した。タップした位置に最も近い区間（隣り合う2地点の間）へ実際に割り込ませる方式
 * （`distanceToSegmentMeters`）に変更し、既存の経由点・終点の番号（order）を割り込み位置に応じて
 * 詰め直すようにした。
 *
 * 【2026-08-24さらに追記（65回目改修）】すみれさんのご提案「大回りの可能性があるルートを示し、
 * 最短にするかどうか問い合わせる」「S-1-2-3で問題がある区間（例：2-3）を選んで、ポイントを
 * 追加してリルートする」に対応し、大回りの可能性がある区間ごとに「別の経路も試す」ボタンを
 * 追加した。今回の道を作ったのとは別の経路探索プロバイダ（ORS⇔OSRM）に、その区間の2地点だけを
 * 渡して問い合わせ直し（`handleTryAlternateRoute`）、明らかに短い代替が見つかったときだけ、
 * その道なりの真ん中あたりの1点を経由点として提案する（`handleApplyAlternateRoute`。実際に
 * 追加するのは「経由点を追加する」を押したときだけ）。同じプロバイダに何度問い合わせても結果は
 * 変わらないため、必ず「今回使わなかった方」に問い合わせる。ORS_API_KEYが未設定でORSを試せない
 * 場合は、その旨をそのまま表示する（黙ってOSRMにフォールバックはしない）。
 *
 * 【2026-08-24さらに追記（66回目改修）】すみれさんの実機報告「S→1、1→2、2→3のような近接した
 * 区間で大回りが続く」件で、ChatGPTからの助言（各区間を個別評価し、異常区間は自動不採用にする）
 * を検討したが、区間の迂回距離の比較だけではもとの58回目改修で廃止した「15m以上離す」制限に
 * 近い硬さになり、本当に迂回が必要な区間まで機械的に拒否しかねないため見送った。代わりに、
 * OSRMが応答に含む地点ごとのスナップ距離（`waypoints[].distance`。クリックした位置から実際に
 * 採用した道路上の位置までのズレ）を座標確認パネルに表示するようにした（`buildPointSnapInfos`）。
 * 区間の大回りだけでは「始点・終点のどちらが原因か」まで分からないが、地点単位のスナップ距離が
 * あれば、どの地点が意図と違う道路に吸われているかをピンポイントで確認できる。ORSにはこの情報が
 * 標準応答に含まれないため、ORSで生成した場合はこの表示自体が出ない。
 *
 * 【2026-08-24さらに追記（71回目改修）】すみれさんの実機報告「向きをかえても高低差グラフが
 * 変わらない」を受けて調査した結果、「進む向きを入れ替える」の状態（`reversed`）を
 * `CustomRoutePlayer`だけが保持しており、高低差グラフ（`SlopeElevationChart`）へ渡す
 * `samples`は常に元の向き（`slopeRoute.samples`そのまま）のままだったことが原因と判明した。
 * 既存サンプル（`RouteExperienceView`）では`reversed`を親（WalkView等）が保持し、断面図
 * （`ElevationProfile`）にも入れ替え後のルートを渡す設計になっており、この差異が原因だった。
 * `reversed`をこのコンポーネントに引き上げ、`CustomRoutePlayer`へはprops経由で渡し、
 * `SlopeElevationChart`には`reverseSlopeRouteSamples`で反転した`samples`を渡すようにした。
 */
export default function CustomRouteBuilder() {
  const [points, setPoints] = useState<RoutePoint[]>([]);
  const [stage, setStage] = useState<BuilderStage>("start");
  const [route, setRoute] = useState<{ coordinates: { lat: number; lng: number }[]; distanceMeters: number } | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [loadingPhase, setLoadingPhase] = useState<LoadingPhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [slopeRoute, setSlopeRoute] = useState<SlopeRoute | null>(null);
  const [playbackPosition, setPlaybackPosition] = useState<
    { lat: number; lng: number; distanceM: number; elevationM: number } | null
  >(null);
  const [playbackBearing, setPlaybackBearing] = useState(0);
  /**
   * 【2026-08-24追記（71回目改修）】「進む向きを入れ替える」の状態。以前は`CustomRoutePlayer`が
   * 自分で保持していたが、それだと高低差グラフ（`SlopeElevationChart`）は常に元の向きのままにしか
   * 描画できず、「向きをかえても高低差グラフが変わらない」という実機報告につながった。既存サンプル
   * （`RouteExperienceView`）と同じく、親（このコンポーネント）で保持し、グラフ・再生の両方に
   * 同じ向きを渡す。新しい道が作られたとき（slopeRouteの参照が変わったとき）は、62回目改修と
   * 同じ「レンダー中に前回値と比較して直接リセットする」パターンで、必ず指定した順（S→…→G）から
   * 再生を始める状態に戻す。
   */
  const [reversed, setReversed] = useState(false);
  const [prevSlopeRouteForReversed, setPrevSlopeRouteForReversed] = useState(slopeRoute);
  if (slopeRoute !== prevSlopeRouteForReversed) {
    setPrevSlopeRouteForReversed(slopeRoute);
    setReversed(false);
  }
  /**
   * 「始点⇄①」「③⇄終点」で道草が起きるという報告の原因切り分け用（55回目改修まででは
   * ConsoleタブでのDevTools操作が難しいとのご連絡があったため、56回目改修で画面に直接
   * 表示する形に変更した）。クリックした地点と、経路探索エンジン（OSRM/ORS）が実際に返した
   * 座標列を、開発者ツールなしで確認できるようにするためだけの一時的な確認用データ。
   */
  const [debugRouteInfo, setDebugRouteInfo] = useState<{
    clickedPoints: RoutePoint[];
    coordinates: { lat: number; lng: number }[];
    distanceMeters: number;
    /** 【61回目改修】区間ごとの道のり（大回り検知用）。 */
    legDistances: number[];
    /** 【65回目改修】実際にこの道を生成したプロバイダ。「別の経路も試す」でどちらを避けるか判定する。 */
    provider: "ors" | "osrm";
    /** 【66回目改修】地点ごとのスナップ距離（OSRMのときのみ値が入る）。 */
    waypointSnaps: { snapDistanceM: number; snappedLat: number; snappedLng: number }[];
  } | null>(null);

  // 【61回目改修】区間ごとの直線距離・実際の道のりの比較（大回りの目安）。debugRouteInfoが
  // 更新される（＝道を作り直す）たびに再計算する。
  const segmentInfos = useMemo(
    () => (debugRouteInfo ? buildSegmentInfos(debugRouteInfo.clickedPoints, debugRouteInfo.legDistances) : []),
    [debugRouteInfo]
  );
  const longSegments = useMemo(
    () => segmentInfos.map((s, index) => ({ ...s, index })).filter((s) => s.isLong),
    [segmentInfos]
  );

  // 【66回目改修】地点ごとのスナップ距離（大回りの原因切り分け用）。ORSで生成した場合は
  // waypointSnapsが空のため、pointSnapInfosも空になる（その場合はパネルに表示しない）。
  const pointSnapInfos = useMemo(
    () => (debugRouteInfo ? buildPointSnapInfos(debugRouteInfo.clickedPoints, debugRouteInfo.waypointSnaps) : []),
    [debugRouteInfo]
  );

  /**
   * 【65回目改修】区間ごとの「別の経路も試す」の進行状況。debugRouteInfoが変わる（＝道を作り直す）
   * たびにリセットする。useEffect + setStateではなく、レンダー中に前回値と比較して直接リセットする
   * （62回目改修で修正したESLintのreact-hooks/set-state-in-effect対策と同じパターン）。
   */
  const [rerouteState, setRerouteState] = useState<Record<number, RerouteState>>({});
  const [prevDebugRouteInfoForReroute, setPrevDebugRouteInfoForReroute] = useState(debugRouteInfo);
  if (debugRouteInfo !== prevDebugRouteInfoForReroute) {
    setPrevDebugRouteInfoForReroute(debugRouteInfo);
    setRerouteState({});
  }

  const startPoint = useMemo(() => points.find((p) => p.type === "start") ?? null, [points]);
  const viaPoints = useMemo(() => points.filter((p) => p.type === "via"), [points]);
  const endPoint = useMemo(() => points.find((p) => p.type === "end") ?? null, [points]);

  // 【61回目改修】終点を置いたあと（stage === "complete"）も、経由点が10か所未満なら地図タップで
  // 経由点を追加できるようにした。大回りに気づいても「やり直す」で最初から作り直すしかなかった
  // 状態を解消するための変更（すみれさんのご指摘への対応）。
  const clickEnabled =
    !loading &&
    (stage === "start" ||
      stage === "via" ||
      stage === "end" ||
      (stage === "complete" && viaPoints.length < MAX_VIA_POINTS));

  const handleMapClick = useCallback(
    (lat: number, lng: number) => {
      setErrorMessage(null);

      if (stage === "start") {
        setPoints([{ lat, lng, type: "start", order: 0 }]);
        setStage("via");
        return;
      }

      if (stage === "via") {
        if (viaPoints.length >= MAX_VIA_POINTS) {
          setErrorMessage("経由点は10か所まで指定できます");
          return;
        }
        setPoints((prev) => [...prev, { lat, lng, type: "via", order: viaPoints.length + 1 }]);
        return;
      }

      if (stage === "end") {
        setPoints((prev) => [...prev, { lat, lng, type: "end", order: viaPoints.length + 1 }]);
        setStage("complete");
        setRoute(null);
        setSlopeRoute(null);
        setPlaybackPosition(null);
        setDebugRouteInfo(null);
        return;
      }

      if (stage === "complete") {
        // 【61回目改修→63回目改修で挿入位置を修正】終点確定後の経由点追加。
        // 61回目改修では、追加した経由点を常に「終点の直前」に割り込ませていたが、すみれさんの
        // 実機報告「経由点を追加するとき、ゴールより大きな数字になるからもっと変なルートになる」
        // により、大回りが起きている区間から離れた場所（始点寄り等）をタップしても、経路の順番
        // としては終点の直前のまま扱われ、かえって大回りが悪化することが判明した。
        // 63回目改修で、タップした位置に最も近い区間（隣り合う2地点の間）を
        // `distanceToSegmentMeters`で探し、その区間へ実際に割り込ませる方式に変更した。
        if (viaPoints.length >= MAX_VIA_POINTS) {
          setErrorMessage("経由点は10か所まで指定できます");
          return;
        }
        setRoute(null);
        setSlopeRoute(null);
        setPlaybackPosition(null);
        setDebugRouteInfo(null);
        setPoints((prev) => {
          const sorted = [...prev].sort((a, b) => a.order - b.order);
          let bestIndex = sorted.length - 2;
          let bestDistance = Infinity;
          for (let i = 0; i < sorted.length - 1; i++) {
            const d = distanceToSegmentMeters({ lat, lng }, sorted[i], sorted[i + 1]);
            if (d < bestDistance) {
              bestDistance = d;
              bestIndex = i;
            }
          }
          return insertViaAfterOrder(prev, sorted[bestIndex].order, lat, lng);
        });
      }
    },
    [stage, viaPoints.length]
  );

  /**
   * 【57回目改修】経由点の丸印マーカーをタップしたときに呼ばれる。地点同士の距離を制限する
   * 代わりに、道草に気づいたらその場で該当の経由点だけを削除して直せるようにする仕組み
   * （すみれさんとの相談結果。以前の「15m以上離す」制限は廃止した）。
   *
   * 削除後、残った経由点の番号（order）を1から詰め直す。番号を詰めないと、次に経由点を
   * 追加したときの新しい番号（`viaPoints.length + 1`から算出）が、既存の経由点の番号と
   * 重複するおそれがあるため（例：①②③のうち②を消すと①③が残るが、そのままだと次に追加する
   * 経由点も③になってしまう）。終点がある場合は、終点のorder（経由点数＋1）も同時に
   * 更新し直す（終点の見た目には使っていない値だが、内部の整合性のため）。
   */
  const handlePointDelete = useCallback((index: number) => {
    setErrorMessage(null);
    setRoute(null);
    setSlopeRoute(null);
    setPlaybackPosition(null);
    setDebugRouteInfo(null);

    setPoints((prev) => {
      const target = prev[index];
      if (!target || target.type !== "via") return prev;

      const withoutTarget = prev.filter((_, i) => i !== index);
      let nextViaOrder = 1;
      return withoutTarget.map((p) => {
        if (p.type === "via") {
          return { ...p, order: nextViaOrder++ };
        }
        if (p.type === "end") {
          return { ...p, order: withoutTarget.filter((q) => q.type === "via").length + 1 };
        }
        return p;
      });
    });
  }, []);

  /**
   * 【2026-08-24追記（65回目改修）】大回りの可能性がある区間について、「今使っていない方の経路探索
   * プロバイダ（ORS⇔OSRM）にも問い合わせてみて、明らかに短い代替が見つかったときだけ、その代表
   * 地点を経由点として提案する」機能。すみれさんのご提案「大回りの可能性があるルートを示し、
   * 最短にするかどうか問い合わせる」「S-1-2-3で問題がある区間（例：2-3）を選んで、ポイントを
   * 追加してリルートする」に対応する。
   *
   * 同じプロバイダに何度問い合わせても、その2地点間の最短路はすでに返ってきているため結果は
   * 変わらない。そのため、今回の道を作ったのとは別のプロバイダに、その区間の2地点だけを渡して
   * 問い合わせ直す（`onlyProvider`）。ORS_API_KEYが設定されていない場合はORS側を試せないため、
   * その旨をそのまま表示する（黙って諦めたり、OSRMにフォールバックしたりはしない。フォールバック
   * すると「別のプロバイダを試した」ことにならないため）。
   *
   * 見つかった代替が明らかに短い（今回は目安として、実際の道のりが元の区間の9割未満）場合のみ
   * 「改善あり」とし、その代表地点（道なりのだいたい真ん中の1点）を経由点として提案する
   * （`handleApplyAlternateRoute`で実際に追加する）。改善がない場合は、川・線路等の現実の障害物に
   * よる「本当に最短の道」である可能性が高い旨を伝える。
   */
  const handleTryAlternateRoute = useCallback(
    async (segmentIndex: number) => {
      if (!debugRouteInfo) return;
      const segment = segmentInfos[segmentIndex];
      if (!segment || segment.actualM === null) return;
      const sorted = [...debugRouteInfo.clickedPoints].sort((a, b) => a.order - b.order);
      const fromPoint = sorted[segmentIndex];
      const toPoint = sorted[segmentIndex + 1];
      if (!fromPoint || !toPoint) return;
      const otherProvider = debugRouteInfo.provider === "ors" ? "osrm" : "ors";

      setRerouteState((prev) => ({ ...prev, [segmentIndex]: { status: "loading" } }));
      try {
        const alt = await requestWalkingRoute([fromPoint, toPoint], { onlyProvider: otherProvider });
        if (alt.distanceMeters < segment.actualM * 0.9) {
          setRerouteState((prev) => ({
            ...prev,
            [segmentIndex]: { status: "improved", distanceMeters: alt.distanceMeters, coordinates: alt.coordinates },
          }));
        } else {
          setRerouteState((prev) => ({
            ...prev,
            [segmentIndex]: { status: "no_improvement", distanceMeters: alt.distanceMeters },
          }));
        }
      } catch (err) {
        const message =
          err instanceof WalkingRouteError ? err.message : "別の経路探索サービスを試せませんでした。";
        setRerouteState((prev) => ({ ...prev, [segmentIndex]: { status: "error", message } }));
      }
    },
    [debugRouteInfo, segmentInfos]
  );

  /**
   * 「別の経路も試す」で見つかった、より短い代替の代表地点（道なりのだいたい真ん中の1点）を、
   * その区間に割り込む経由点として実際に追加する。既存の経由点追加と同様、道は地点が変わるため
   * 作り直しになる（「この道をつくる」を押し直す必要がある）。
   */
  const handleApplyAlternateRoute = useCallback(
    (segmentIndex: number) => {
      const state = rerouteState[segmentIndex];
      if (!state || state.status !== "improved" || !debugRouteInfo) return;
      if (viaPoints.length >= MAX_VIA_POINTS) {
        setErrorMessage("経由点は10か所まで指定できます");
        return;
      }
      const sorted = [...debugRouteInfo.clickedPoints].sort((a, b) => a.order - b.order);
      const fromPoint = sorted[segmentIndex];
      if (!fromPoint) return;
      const midpoint = pointNearestToMidDistance(state.coordinates);

      setRoute(null);
      setSlopeRoute(null);
      setPlaybackPosition(null);
      setDebugRouteInfo(null);
      setPoints((prev) => insertViaAfterOrder(prev, fromPoint.order, midpoint.lat, midpoint.lng));
    },
    [rerouteState, debugRouteInfo, viaPoints.length]
  );

  const handleRequestEnd = () => {
    setErrorMessage(null);
    setStage("end");
  };

  const handleUndo = () => {
    setErrorMessage(null);
    setRoute(null);
    setSlopeRoute(null);
    setPlaybackPosition(null);
    setDebugRouteInfo(null);

    if (endPoint) {
      setPoints((prev) => prev.filter((p) => p.type !== "end"));
      setStage("end");
      return;
    }

    if (viaPoints.length > 0) {
      const lastOrder = Math.max(...viaPoints.map((p) => p.order));
      setPoints((prev) => prev.filter((p) => !(p.type === "via" && p.order === lastOrder)));
      return;
    }

    if (startPoint) {
      setPoints([]);
      setStage("start");
    }
  };

  const handleReset = () => {
    setPoints([]);
    setStage("start");
    setRoute(null);
    setSlopeRoute(null);
    setPlaybackPosition(null);
    setDebugRouteInfo(null);
    setErrorMessage(null);
    setLoading(false);
    setLoadingPhase("idle");
  };

  /**
   * 「道をたどる」再生中の現在地点マーカー用の位置・向き。`CustomRoutePlayer`（音を鳴らす判定と
   * 同じ唯一のprogress由来の値）からのみ更新する（指示書§15〜§16。地図用の別タイマーは作らない）。
   */
  const handlePlaybackPositionChange = useCallback(
    (
      position: { lat: number; lng: number; distanceM: number; elevationM: number },
      bearingDeg: number
    ) => {
      setPlaybackPosition(position);
      setPlaybackBearing(bearingDeg);
    },
    []
  );

  /**
   * 「道を確認しています…」の表示を、最低1フレームは確実に画面へ描画してから次の段階へ進める。
   * interpolateRouteEveryMeter自体は同期処理で一瞬で終わるため、そのままawaitなしで次のフェーズに
   * 進めるとReactが2つの状態更新をバッチ処理し、「道を確認しています…」が一度も画面に出ないまま
   * 「地形を調べています…」に切り替わってしまう（第2段階実装指示書§19）。二重rAFで
   * 「ブラウザが実際に1フレーム描画し終えた後」まで確実に待つ。
   */
  function waitForNextPaint(): Promise<void> {
    return new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  }

  const handleBuildRoute = async () => {
    if (!startPoint || !endPoint || loading) return;
    setLoading(true);
    setLoadingPhase("checkingRoute");
    setErrorMessage(null);
    setSlopeRoute(null);
    setPlaybackPosition(null);
    setDebugRouteInfo(null);

    try {
      const result = await requestWalkingRoute(points);
      // 経路探索エンジン（OSRM/ORS）が実際にどの座標列を返しているかを、DevTools不要で
      // 画面上から確認できるようにするための確認用データ（56回目改修）。「始点⇄①」
      // 「③⇄終点」で道草が起きるという報告の原因切り分け用。
      setDebugRouteInfo({
        clickedPoints: points,
        coordinates: result.coordinates,
        distanceMeters: result.distanceMeters,
        legDistances: result.legDistances,
        provider: result.provider,
        waypointSnaps: result.waypointSnaps,
      });
      setRoute(result);

      await waitForNextPaint();
      setLoadingPhase("checkingTerrain");
      await waitForNextPaint();

      const samples = interpolateRouteEveryMeter(result.coordinates);
      debugCheckSampleDistances(samples);

      const elevationSamples = await requestElevations(samples);
      const slope = buildSlopeRoute(elevationSamples, result.distanceMeters);
      setSlopeRoute(slope);
    } catch (err) {
      setSlopeRoute(null);
      if (err instanceof WalkingRouteError) {
        setRoute(null);
        setErrorMessage(err.message);
      } else if (err instanceof ElevationError || err instanceof SlopeRouteBuildError) {
        // 道自体は作れているので、道の表示は残したまま地形の取得だけ失敗したことを伝える。
        setErrorMessage(err.message);
      } else {
        console.error("[CustomRouteBuilder] ルート生成に失敗:", err);
        setErrorMessage("ルートを作成できませんでした。もう一度お試しください。");
      }
    } finally {
      setLoading(false);
      setLoadingPhase("idle");
    }
  };

  const instructionText = useMemo(() => {
    if (stage === "start") return "① 始点を選んでください";
    if (stage === "via") return "② 経由点を選んでください（最大10か所）";
    if (stage === "end") return "③ 終点を選んでください";
    // 【61回目改修】終点確定後も、経由点が10か所未満なら地図タップで経由点を追加できることを案内する。
    if (viaPoints.length < MAX_VIA_POINTS) {
      return "始点・経由点・終点を指定しました。「この道をつくる」を押してください。大回りが気になるときは、その付近を地図でタップして経由点を追加することもできます。";
    }
    return "始点・経由点・終点を指定しました。「この道をつくる」を押してください。";
  }, [stage, viaPoints.length]);

  const canUndo = points.length > 0 && !loading;
  const canReset = points.length > 0 && !loading;
  const canBuildRoute = Boolean(startPoint && endPoint) && !loading;

  return (
    <div className={styles.wrapper}>
      <p className={styles.instruction} aria-live="polite">
        {instructionText}
      </p>

      {errorMessage && (
        <p className={styles.errorNote} role="alert">
          {errorMessage}
        </p>
      )}

      <div className={styles.toolbar} role="group" aria-label="ルート作成の操作">
        {stage === "via" && (
          <button
            type="button"
            className={`${styles.actionButton} ${styles.primaryAction} tap-target`}
            onClick={handleRequestEnd}
          >
            終点を選ぶ
          </button>
        )}

        <button
          type="button"
          className={`${styles.actionButton} tap-target`}
          onClick={handleUndo}
          disabled={!canUndo}
        >
          <span aria-hidden="true">↺</span> 1つ戻す
        </button>

        <button
          type="button"
          className={`${styles.actionButton} tap-target`}
          onClick={handleReset}
          disabled={!canReset}
        >
          やり直す
        </button>

        <button
          type="button"
          className={`${styles.actionButton} ${styles.primaryAction} tap-target`}
          onClick={handleBuildRoute}
          disabled={!canBuildRoute}
        >
          この道をつくる
        </button>
      </div>

      {loading && (
        <p className={styles.loadingNote} role="status">
          {loadingPhase === "checkingTerrain" ? "地形を調べています…" : "道を確認しています…"}
        </p>
      )}

      <CustomRouteMap
        points={points}
        routeCoordinates={route?.coordinates ?? null}
        onMapClick={handleMapClick}
        clickEnabled={clickEnabled}
        ariaLabel={`道を指定する地図。${instructionText}`}
        currentPosition={playbackPosition}
        bearingDeg={playbackBearing}
        onPointDelete={loading ? undefined : handlePointDelete}
      />

      {viaPoints.length > 0 && (
        <p className={styles.disclaimerNote}>
          経由点の丸（①②③…）をタップすると、その地点だけを削除できます。終点を決めたあとでも、
          経由点が10か所未満なら地図をタップして経由点を追加できます（タップした位置に一番近い
          区間に割り込む形で追加されます）。交差点や分岐点そのものはできるだけ避け、分岐点と
          分岐点の間の道の途中を選ぶと、狙った道を選びやすくなります。
        </p>
      )}

      {/*
        【61回目改修→65回目改修で「別の経路も試す」ボタンを追加】直線距離に対して実際の道のりが
        明らかに長い区間（大回りの可能性がある区間）があれば、座標確認パネルを開かなくても気づける
        よう、ここに目立つ注記を出す。地点や座標を自動で書き換えたり削除したりはせず、あくまで
        気づき・確認のための表示にとどめている（「別の経路も試す」を押したときだけ、今使っていない
        方のプロバイダに問い合わせる。何もしなければ道は変わらない）。
      */}
      {longSegments.length > 0 && (
        <div className={styles.detourList}>
          {longSegments.map((s) => {
            const reroute = rerouteState[s.index];
            return (
              <div key={s.index} className={styles.errorNote} role="note">
                <p className={styles.detourText}>
                  {s.fromLabel}→{s.toLabel}の区間で大回りをしている可能性があります（実際の道のり約
                  {Math.round(s.actualM ?? 0)}m／直線約{Math.round(s.straightM)}m）。
                  気になる場合は、経由点をタップして削除するか、その付近に経由点を追加してみてください。
                </p>

                {(!reroute || reroute.status === "error") && (
                  <button
                    type="button"
                    className={`${styles.actionButton} tap-target`}
                    onClick={() => handleTryAlternateRoute(s.index)}
                  >
                    別の経路も試す
                  </button>
                )}
                {reroute?.status === "error" && <p className={styles.detourStatusNote}>{reroute.message}</p>}

                {reroute?.status === "loading" && (
                  <p className={styles.detourStatusNote} role="status">
                    別の経路探索サービスに問い合わせています…
                  </p>
                )}

                {reroute?.status === "no_improvement" && (
                  <p className={styles.detourStatusNote}>
                    別の経路探索サービスでも、大きな差はありませんでした（約{Math.round(reroute.distanceMeters)}m）。
                    川・線路などの障害物で迂回が必要な、本当に最短の道である可能性が高いです。
                  </p>
                )}

                {reroute?.status === "improved" && (
                  <div className={styles.detourStatusNote}>
                    <p>
                      別の経路探索サービスで、約{Math.round(reroute.distanceMeters)}mの道が見つかりました
                      （元は約{Math.round(s.actualM ?? 0)}m）。この道の途中に経由点を追加して、次に
                      「この道をつくる」を押したときにこちらを通るようにしますか？
                    </p>
                    <button
                      type="button"
                      className={`${styles.actionButton} ${styles.primaryAction} tap-target`}
                      onClick={() => handleApplyAlternateRoute(s.index)}
                    >
                      経由点を追加する
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {debugRouteInfo && (
        <details className={styles.chartDetails}>
          <summary className={styles.chartSummary}>地点と座標を確認する（道草調査用）</summary>
          <div className={styles.debugBlock}>
            <p className={styles.debugHeading}>クリックした地点</p>
            <pre className={styles.debugPre}>{formatClickedPoints(debugRouteInfo.clickedPoints)}</pre>
            {pointSnapInfos.length > 0 && (
              <>
                <p className={styles.debugHeading}>
                  地点ごとのスナップ距離（クリックした位置から、実際に採用された道路上の位置までのズレ）
                </p>
                <ul className={styles.segmentList}>
                  {pointSnapInfos.map((p, i) => (
                    <li key={i} className={p.isFar ? styles.segmentLong : undefined}>
                      {p.label}：約{p.snapDistanceM}m{p.isFar && "　別の道路に吸われている可能性"}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {segmentInfos.length > 0 && (
              <>
                <p className={styles.debugHeading}>区間ごとの道のり（大回りの目安）</p>
                <ul className={styles.segmentList}>
                  {segmentInfos.map((s, i) => (
                    <li key={i} className={s.isLong ? styles.segmentLong : undefined}>
                      {s.fromLabel} → {s.toLabel}：実際の道のり
                      {s.actualM !== null ? `約${Math.round(s.actualM)}m` : "不明"}
                      （直線約{Math.round(s.straightM)}m）
                      {s.isLong && "　大回りの可能性"}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className={styles.debugHeading}>
              道の座標列（エンジンが返した{debugRouteInfo.coordinates.length}件のうち、始点側・終点側
              それぞれ最大{DEBUG_COORDS_PER_END}件）
            </p>
            <pre className={styles.debugPre}>{formatRouteCoordinates(debugRouteInfo.coordinates)}</pre>
          </div>
        </details>
      )}

      {slopeRoute ? (
        <div className={styles.resultBlock}>
          <p className={styles.routeCaption}>
            <strong>あなたの道</strong>
            <span className={styles.routeCaptionMeta}>
              約{Math.round(slopeRoute.distanceMeters)}m／高低差{slopeRoute.elevationDifference.toFixed(1)}m
            </span>
          </p>

          <div className={styles.statsRow}>
            <span className={styles.statItem}>最高地点：約{slopeRoute.highestPoint.elevation.toFixed(1)}m</span>
            <span className={styles.statItem}>最低地点：約{slopeRoute.lowestPoint.elevation.toFixed(1)}m</span>
            <span className={styles.statItem}>高低差：約{slopeRoute.elevationDifference.toFixed(1)}m</span>
          </div>

          {isSlopeRoutePlayable(slopeRoute) ? (
            <CustomRoutePlayer
              slopeRoute={slopeRoute}
              reversed={reversed}
              onToggleReversed={() => setReversed((v) => !v)}
              onPositionChange={handlePlaybackPositionChange}
            />
          ) : (
            <p className={styles.playbackLimitNote} role="note">
              このルートには標高{MAX_PLAYABLE_ELEVATION_M}mを超える地点があるため、現在のバージョンでは音声再生できません。
            </p>
          )}

          <details className={styles.chartDetails}>
            <summary className={styles.chartSummary}>高低差のグラフを見る</summary>
            <SlopeElevationChart
              samples={reversed ? reverseSlopeRouteSamples(slopeRoute.samples) : slopeRoute.samples}
              current={
                playbackPosition
                  ? { distanceM: playbackPosition.distanceM, elevationM: playbackPosition.elevationM }
                  : null
              }
            />
          </details>

          <p className={styles.sourceNote}>出典：{slopeRoute.source}</p>
        </div>
      ) : (
        route && <p className={styles.routeSummary}>この道の長さ：約{Math.round(route.distanceMeters)}m</p>
      )}

      <p className={styles.disclaimerNote}>
        ここで作った道は、実際の歩行可能性や安全性を保証するものではありません。
        「坂を聴く」は現在、標高0〜{MAX_PLAYABLE_ELEVATION_M}mに対応しています。標高1mをピアノの鍵盤1つに対応させ、地形の高低を音として表現しています。
      </p>
    </div>
  );
}
