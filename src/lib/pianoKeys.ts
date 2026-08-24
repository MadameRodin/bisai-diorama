/**
 * 88鍵ピアノの鍵盤index（0〜87）まわりの共通定数・判定。
 *
 * 【2026-08-24追記（59回目改修：絶対標高への統一）】すみれさんのご指示により、標高（m）を
 * そのまま鍵盤indexとして使う絶対対応（標高0m＝鍵盤index 0＝A0、標高87m＝index 87＝C8）に
 * 統一した（実際の変換・発音は`src/hooks/useElevationAudio.ts`のplayToneForElevationが担う）。
 * この絶対対応は、自作ルート（`src/lib/slopeRoutePlayback.ts`）だけでなく、既存の徒歩・都電・
 * バスサンプル（`src/app/slope/page.tsx`のRouteExperienceView）にも共通で使われるようになった
 * ため、「標高が0〜87mの範囲に収まるかどうか」の判定をこの1箇所に集約し、両方から参照する。
 */

/** 88鍵ピアノの鍵盤indexの下限（標高0m＝A0）。 */
export const MIN_PLAYABLE_ELEVATION_KEY = 0;

/** 88鍵ピアノの鍵盤indexの上限（標高87m＝C8）。 */
export const MAX_PLAYABLE_ELEVATION_KEY = 87;

/**
 * 標高（m）を`useElevationAudio.playToneForElevation`と同じ丸め処理（Math.round）で鍵盤index化
 * したとき、0〜87に収まるかどうか。収まらない場合、呼び出し側は「道をたどる」を出さず、
 * 標高データ・地図・グラフ自体はそのまま表示する（丸めたり削除したりしない）。
 */
export function isElevationKeyPlayable(elevationM: number): boolean {
  const key = Math.round(elevationM);
  return key >= MIN_PLAYABLE_ELEVATION_KEY && key <= MAX_PLAYABLE_ELEVATION_KEY;
}
