import type { SlopeRouteSample } from "@/types/slopeRoute";

interface CurrentPoint {
  distanceM: number;
  elevationM: number;
}

interface Props {
  samples: SlopeRouteSample[];
  /**
   * 「道をたどる」再生中の現在地点（54回目改修で追加）。指定されている間だけ、既存の
   * `ElevationProfile.tsx`とまったく同じ見た目（赤い縦の点線＋赤い丸、白フチ）で現在地点を
   * 表示する。渡されない・nullのときは何も描かない（第2段階時点のこれまでどおりの見た目）。
   */
  current?: CurrentPoint | null;
}

const WIDTH = 560;
const HEIGHT = 160;
const PADDING = { top: 14, right: 16, bottom: 24, left: 44 };

/**
 * 「坂を聴く」自分で道を指定する機能（第2段階）用の、断面図（距離×標高）の簡易折れ線チャート。
 *
 * 出典：実装指示書§31（任意）。既存の`ElevationProfile.tsx`は再生位置（`current`）を前提とした
 * コンポーネントで、この段階にはまだ再生機能がないため流用せず、この専用の最小構成コンポーネントを
 * 新設した。指示書§20「1mごとの点をすべて地図上のマーカーとして描画しない」の趣旨に沿い、
 * 折れ線・面塗りのみとし、地点ごとの丸印（circle）は描画しない。
 *
 * 【2026-08-24追記（54回目改修）】すみれさんから「サンプルのように縦にオレンジ（実際は赤）が
 * 流れるとわかりやすい」というご依頼を受け、`current`propが渡されたときだけ、既存
 * `ElevationProfile.tsx`と同じ現在地マーカー（縦の点線＋丸）を追加した。第2段階時点の設計
 * （地点ごとの丸印は描画しない）自体は変えていない。
 */
export default function SlopeElevationChart({ samples, current }: Props) {
  if (samples.length === 0) return null;

  const elevations = samples.map((s) => s.elevation);
  const minEl = Math.min(...elevations);
  const maxEl = Math.max(...elevations);
  const elRange = Math.max(maxEl - minEl, 1);
  const maxDistance = Math.max(samples[samples.length - 1].distance, 1);

  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;

  const xFor = (distanceM: number) => PADDING.left + (distanceM / maxDistance) * plotWidth;
  const yFor = (elevationM: number) =>
    PADDING.top + plotHeight - ((elevationM - minEl) / elRange) * plotHeight;

  const pathD = samples
    .map((s, i) => `${i === 0 ? "M" : "L"} ${xFor(s.distance).toFixed(1)} ${yFor(s.elevation).toFixed(1)}`)
    .join(" ");
  const last = samples[samples.length - 1];
  const first = samples[0];
  const areaD = `${pathD} L ${xFor(last.distance).toFixed(1)} ${(HEIGHT - PADDING.bottom).toFixed(
    1
  )} L ${xFor(first.distance).toFixed(1)} ${(HEIGHT - PADDING.bottom).toFixed(1)} Z`;

  const gridElevations = [minEl, (minEl + maxEl) / 2, maxEl];

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`断面図。距離約${maxDistance.toFixed(0)}m、最高地点約${maxEl.toFixed(
        1
      )}m、最低地点約${minEl.toFixed(1)}m。`}
      style={{ width: "100%", height: "auto", background: "white", borderRadius: "12px" }}
    >
      {gridElevations.map((el, i) => (
        <g key={`${el}-${i}`}>
          <line
            x1={PADDING.left}
            x2={WIDTH - PADDING.right}
            y1={yFor(el)}
            y2={yFor(el)}
            stroke="#e3e0d4"
            strokeWidth={1}
          />
          <text x={2} y={yFor(el) + 4} fontSize={11} fill="#4a4a4a">
            {el.toFixed(0)}m
          </text>
        </g>
      ))}

      <path d={areaD} fill="#1d5f4a" fillOpacity={0.14} stroke="none" />
      <path d={pathD} fill="none" stroke="#1d5f4a" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />

      {current && (
        <>
          <line
            x1={xFor(current.distanceM)}
            x2={xFor(current.distanceM)}
            y1={PADDING.top}
            y2={HEIGHT - PADDING.bottom}
            stroke="#c0271b"
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
          <circle
            cx={xFor(current.distanceM)}
            cy={yFor(current.elevationM)}
            r={5.5}
            fill="#e21b1b"
            stroke="white"
            strokeWidth={2}
          />
        </>
      )}

      <text x={PADDING.left} y={HEIGHT - 6} fontSize={11} fill="#4a4a4a">
        始点(0m)
      </text>
      <text x={WIDTH / 2} y={HEIGHT - 6} fontSize={10} fill="#6b6b6b" textAnchor="middle">
        始点からの距離(m)
      </text>
      <text x={WIDTH - PADDING.right} y={HEIGHT - 6} fontSize={11} fill="#4a4a4a" textAnchor="end">
        {maxDistance.toFixed(0)}m
      </text>

      <text x={2} y={10} fontSize={10} fill="#6b6b6b">
        標高(m)
      </text>
    </svg>
  );
}
