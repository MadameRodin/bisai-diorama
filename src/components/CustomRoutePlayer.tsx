"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRoutePlayer } from "@/hooks/useRoutePlayer";
import { useElevationAudio } from "@/hooks/useElevationAudio";
import { currentBearing, reverseRoute } from "@/lib/routeGeometry";
import { buildRawWalkingRouteFromSlopeRoute } from "@/lib/slopeRoutePlayback";
import type { SlopeRoute } from "@/types/slopeRoute";
import RoutePlayerControls from "./RoutePlayerControls";

/**
 * 「坂を聴く」自分で道を指定する機能（第3段階）。標高付きの自作ルート（`SlopeRoute`）を、
 * 既存サンプル（`RouteExperienceView`、`src/app/slope/page.tsx`）とまったく同じ仕組み
 * （`useRoutePlayer`・`useElevationAudio`・`RoutePlayerControls`）で再生する。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第3段階 実装指示書 自作ルートの標高データを、既存の88鍵ピアノ再生につなぐ」。
 *
 * 音を鳴らすタイミング（起点からの水平距離がNOTE_DISTANCE_M＝5mを跨ぐたびに1回）は
 * `RouteExperienceView`と共通。標高→鍵盤番号の変換（`playToneForElevation(elevationM)`）も、
 * 標高そのものを鍵盤indexとして使う絶対対応（59回目改修）に統一されており、既存の徒歩・都電・
 * バスサンプルとまったく同じ関数・同じ引数の渡し方で呼んでいる（ルートごとの相対変換は行わない）。
 *
 * 地図上の現在地点マーカーは、このコンポーネント自身では描画せず、`player.current`（＝音を
 * 鳴らす判定と同じ唯一のprogress由来の値）が変わるたびに`onPositionChange`で親
 * （`CustomRouteBuilder`）へ座標・向きを伝え、親が`CustomRouteMap`へ渡す（指示書§15〜§16
 * 「地図と音は必ず同じindexを使用する。別々のタイマーを持たない」）。
 *
 * 【2026-08-24追記（71回目改修：reversedを親に引き上げ）】58〜62回目改修までは、
 * 「進む向きを入れ替える」の状態（`reversed`）をこのコンポーネント自身が保持していた。その結果、
 * 高低差グラフ（`SlopeElevationChart`、親の`CustomRouteBuilder`が描画）は常に元の向き
 * （`slopeRoute.samples`そのまま）でしか描画されず、向きを入れ替えても現在地点の赤丸の位置が
 * ずれるだけでグラフの形自体は変わらない、という不具合をすみれさんの実機報告で確認した。
 * 既存サンプル（`RouteExperienceView`、`src/app/slope/page.tsx`）では`reversed`は親（WalkView等）
 * が保持し、断面図（`ElevationProfile`）にも入れ替え後のルートをそのまま渡す設計になっており、
 * この差異が原因だった。既存サンプルと同じ設計に合わせ、`reversed`と`onToggleReversed`を
 * 親（`CustomRouteBuilder`）から受け取るpropsに変更した（62回目改修のslopeRoute変化時リセットも、
 * 親側の同じパターンへ移動した）。
 */

/** 既存サンプル（RouteExperienceView）と同じ、音を鳴らす間隔（起点からの水平距離、m）。 */
const NOTE_DISTANCE_M = 5;

interface Props {
  slopeRoute: SlopeRoute;
  /** 【71回目改修】「進む向きを入れ替える」の状態。高低差グラフとの表示を一致させるため、
   * このコンポーネント自身では持たず、親（CustomRouteBuilder）から受け取る。 */
  reversed: boolean;
  onToggleReversed: () => void;
  onPositionChange: (
    position: { lat: number; lng: number; distanceM: number; elevationM: number },
    bearingDeg: number
  ) => void;
}

export default function CustomRoutePlayer({ slopeRoute, reversed, onToggleReversed, onPositionChange }: Props) {
  const baseRoute = useMemo(() => buildRawWalkingRouteFromSlopeRoute(slopeRoute), [slopeRoute]);
  // 【58回目改修】既存サンプル（RouteExperienceView）と同じ「始点と終点を入れ替える」仕組みを
  // 自作ルートにも追加した（すみれさんのご依頼）。reverseRoute自体は既存のまま変更しておらず、
  // 実測地点の並び順と距離（distanceM）だけを組み替える（架空の地点・標高は作らない）。
  const rawRoute = useMemo(
    () => (reversed ? reverseRoute(baseRoute) : baseRoute),
    [baseRoute, reversed]
  );
  const player = useRoutePlayer(rawRoute);
  const bearingDeg = currentBearing(rawRoute, player.progress);
  const audio = useElevationAudio();
  const lastNoteStepRef = useRef(-1);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // 既存サンプル（RouteExperienceView）とまったく同じロジック：自動再生中、進行値（progress）の
  // 変化を見て、起点からの水平距離がNOTE_DISTANCE_Mを跨ぐたびに1回だけ音を鳴らす。
  // 新設のRAFループ・タイマーは作らず、useRoutePlayerが更新するprogressを監視するだけにとどめる
  // （指示書§16「音用タイマーと地図用タイマーを別に作らない」）。
  useEffect(() => {
    if (!player.playing || !soundEnabled) {
      lastNoteStepRef.current = -1;
      return;
    }
    const noteStep = Math.floor(player.current.distanceM / NOTE_DISTANCE_M);
    if (noteStep !== lastNoteStepRef.current) {
      lastNoteStepRef.current = noteStep;
      // 標高そのものを鍵盤indexとして使う絶対対応（59回目改修）。既存サンプルと同一の
      // 呼び出し方（引数は標高のみ。ルートごとの相対変換は行わない）。
      audio.playToneForElevation(player.current.elevationM);

      if (process.env.NODE_ENV !== "production") {
        // 指示書§31：開発時のみ、地図位置（distance）と音（keyNumber）が同じサンプルを
        // 参照できているかを確認するためのログ。keyNumberは標高（m）をそのまま丸めた
        // 鍵盤index（絶対対応、59回目改修）。
        const keyNumber = Math.max(0, Math.min(87, Math.round(player.current.elevationM)));
        // eslint-disable-next-line no-console
        console.debug("[CustomRoutePlayer]", {
          distance: Math.round(player.current.distanceM),
          elevation: player.current.elevationM,
          key: keyNumber,
        });
      }
    }
    // player.currentはprogressから導出される値のため、progressの変化だけを監視すれば十分
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.playing, player.progress, soundEnabled]);

  // 地図側の現在地点マーカー・高低差グラフの現在地点マーカー（54回目改修で追加）へ、音と同じ
  // サンプル（player.current）由来の位置・距離・標高・向きを伝える。
  useEffect(() => {
    onPositionChange(
      {
        lat: player.current.latitude,
        lng: player.current.longitude,
        distanceM: player.current.distanceM,
        elevationM: player.current.elevationM,
      },
      bearingDeg
    );
    // onPositionChangeは呼び出し側でuseCallback化されていない前提のため依存に含めない
    // （player.currentの変化だけを見れば十分。含めると毎レンダー無限に発火するおそれがある）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.current.distanceM, player.current.latitude, player.current.longitude, player.current.elevationM, bearingDeg]);

  return (
    <RoutePlayerControls
      player={player}
      soundEnabled={soundEnabled}
      onToggleSound={() => setSoundEnabled((v) => !v)}
      onToggleReversed={onToggleReversed}
    />
  );
}
