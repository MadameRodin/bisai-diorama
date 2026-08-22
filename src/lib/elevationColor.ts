/**
 * 標高の色分け（塗りつぶしレイヤー）用の色スケール。
 *
 * すみれさんのフィードバック：「等高線（線）だけでは高低差が分からない。高くなるにつれて色が変わる
 * （空に近くなると青が濃くなる）、低くなるにつれて色が変わる（海抜より掘っていくと赤が強くなる）
 * ようにしたい」を受けて追加。
 *
 * 相対値（そのデータの最小〜最大）ではなく、標高の絶対値に対する固定の色スケールにしている。
 * 理由：同じ色が常に同じ標高を意味するようにするため（対象範囲を変えて再生成しても、
 * 同じ標高なら同じ色になり、地図同士を比較しやすい）。
 *
 * 色の刻み（低い・掘り下げる＝紫みの色／高い・空に近い＝寒色）：
 *   -10m以下：くすんだ紫みのワイン色（海抜より低い）
 *     0m：紫がかったピンク（海抜の目安）
 *    10m：くすんだベージュ（中間の低め）
 *    22m：淡い緑がかったベージュ（中間）
 *    34m：淡い青緑
 *    45m以上：青（高台・空に近い）
 * 区間内は線形補間する。
 *
 * 【2026-08-20追記1】当初0m付近を赤みのオレンジにしていたが、すみれさんから
 * 「どきっとする（怖い印象を与える）ので紫がかったピンクの方がいい」というフィードバックを受けて変更。
 * 本アプリは「クイズ・採点・恐怖をあおる演出はしない」方針（チーム共有サマリー§1）のため、
 * 低い土地＝危険、という連想を強めすぎない色合いに寄せている。
 *
 * 【2026-08-20追記2】ピンク（0m、色相およそ330°）とアイボリー（15m、色相およそ40°）を直接つなぐと、
 * RGB空間の直線補間が色相環の「短い方」＝赤（色相0°）付近を通ってしまい、0mのすぐ右あたりに
 * 意図しない赤紫（コーラル）が現れることが実機で判明した（すみれさんのフィードバック）。
 * 対策として、(1) 各刻みの彩度を全体的に下げて破調を目立ちにくくし、(2) 0mと中間色の間に
 * 低彩度のベージュ刻み（10m）を追加してワンクッション置くことで、赤みを感じにくい滑らかな
 * 移り変わりにした。
 *
 * 【2026-08-20追記3（9回目改修）】東京都全体に対象を広げた際、このスケールが45m以上を一律の色として
 * 扱うことに加え、処理コスト対策として標高帯の生成自体を100m（bandMaxM）で打ち切ったため、
 * 奥多摩の山地など標高の高い区域が地図上でまったく色が付かない「穴」のように見えてしまった。
 * すみれさんから「わく（東京都本土の境界線）の左側（山地）が色がついていないのは違和感がある。
 * 青紫で表現したらどうか」というフィードバックを受け、100m以上の区域だけを覆う1枚の
 * 「まとめ帯」を生成し（scripts/generate_contours.mjs参照）、下のOVERFLOW_COLORで塗るようにした。
 * 通常のグラデーション（COLOR_STOPS）はそのまま変更していない。青紫は「詳しい色分けの対象外の
 * 高い山地」であることが直感的に伝わるよう、45mの青よりもう一段寒色・紫みを強めた色にしている。
 */

export interface ColorStop {
  elevationM: number;
  rgb: [number, number, number];
}

/** 凡例表示用に色の刻みをそのまま公開する（RouteMap.tsxの凡例UIで使用） */
export const COLOR_STOPS: ColorStop[] = [
  { elevationM: -10, rgb: [135, 105, 125] }, // くすんだ紫みのワイン色：海抜より低い（掘り下げ）
  { elevationM: 0, rgb: [196, 168, 178] }, // 紫がかったピンク（低彩度）：海抜付近
  { elevationM: 10, rgb: [218, 206, 190] }, // くすんだベージュ：赤みを感じさせないための中継ぎ
  { elevationM: 22, rgb: [195, 213, 190] }, // 淡い緑がかったベージュ：中間の高さ
  { elevationM: 34, rgb: [150, 197, 197] }, // 淡い青緑
  { elevationM: 45, rgb: [104, 155, 197] }, // 青：高台・空に近い
];

/**
 * 標高帯データが「これより高い区域はまとめて1枚の帯として塗る」形で打ち切られている場合
 * （generate_contours.mjsの--bandMaxMオプション、band.overflowFillがtrueの場合）に使う固定色。
 * COLOR_STOPSの最高値（45m、青）よりもう一段寒色・紫みを強めた青紫にして、「詳しい色分けの
 * 対象外にした高い山地」であることが見た目で伝わるようにしている（すみれさんのフィードバックにより追加）。
 */
export const OVERFLOW_COLOR_RGB: [number, number, number] = [92, 90, 158];
export const OVERFLOW_COLOR = `rgb(${OVERFLOW_COLOR_RGB[0]},${OVERFLOW_COLOR_RGB[1]},${OVERFLOW_COLOR_RGB[2]})`;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 標高（メートル）から、色分けレイヤー用のrgb()文字列を返す。範囲外はスケールの両端の色にクランプする。 */
export function elevationFillColor(elevationM: number): string {
  const stops = COLOR_STOPS;
  if (elevationM <= stops[0].elevationM) {
    const [r, g, b] = stops[0].rgb;
    return `rgb(${r},${g},${b})`;
  }
  const last = stops[stops.length - 1];
  if (elevationM >= last.elevationM) {
    const [r, g, b] = last.rgb;
    return `rgb(${r},${g},${b})`;
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (elevationM >= a.elevationM && elevationM <= b.elevationM) {
      const t = (elevationM - a.elevationM) / (b.elevationM - a.elevationM);
      const r = Math.round(lerp(a.rgb[0], b.rgb[0], t));
      const g = Math.round(lerp(a.rgb[1], b.rgb[1], t));
      const bl = Math.round(lerp(a.rgb[2], b.rgb[2], t));
      return `rgb(${r},${g},${bl})`;
    }
  }
  // 理論上ここには到達しない（フォールバック）
  const [r, g, b] = stops[Math.floor(stops.length / 2)].rgb;
  return `rgb(${r},${g},${b})`;
}
