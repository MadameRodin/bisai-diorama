import type { RawWalkingRoute } from "@/data/rawTypes";
import type { InterpolatedPoint } from "@/lib/routeGeometry";

interface Props {
  route: RawWalkingRoute;
  current: InterpolatedPoint;
}

const WIDTH = 560;
const HEIGHT = 220;
const PADDING = { top: 16, right: 16, bottom: 28, left: 44 };

/**
 * 断面図（距離×標高の折れ線グラフ）。SVGで直接描画する。
 * 地点間は直線補間（体験用の模式表現）であり、実際の道の形状の正確な再現ではない。
 *
 * 【2026-08-21追記】すみれさんのフィードバック「現在地の●が薄すぎてわからない　赤で小さな点で
 * 主張して」に沿い、現在地マーカーを橙色（#c97b16）から赤（#e21b1b）・半径7→5.5に変更した。
 *
 * 【2026-08-22追記（29回目改修）】すみれさんから「縦軸が標高なのか高低差なのか、初見では少し迷う」
 * というご指摘を受け、左上に軸ラベル「標高(m)」、下部中央に「起点からの距離(m)」を追記した。
 */
export default function ElevationProfile({ route, current }: Props) {
  const points = route.routePoints;
  const maxDistance = route.totalDistanceM;
  const elevations = points.map((p) => p.elevationM);
  const minEl = Math.min(...elevations);
  const maxEl = Math.max(...elevations);
  const elRange = Math.max(maxEl - minEl, 1);

  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;

  const xFor = (distanceM: number) => PADDING.left + (distanceM / maxDistance) * plotWidth;
  const yFor = (elevationM: number) =>
    PADDING.top + plotHeight - ((elevationM - minEl) / elRange) * plotHeight;

  const pathD = points
    .map(
      (p, i) => `${i === 0 ? "M" : "L"} ${xFor(p.distanceM).toFixed(1)} ${yFor(p.elevationM).toFixed(1)}`
    )
    .join(" ");
  // 面塗り（引き継ぎ資料「坂を聴く」サンプルのarea-fill表現。折れ線の下を軽く塗って高低差を面で見せる）
  const areaD = `${pathD} L ${xFor(points[points.length - 1].distanceM).toFixed(1)} ${(HEIGHT - PADDING.bottom).toFixed(1)} L ${xFor(points[0].distanceM).toFixed(1)} ${(HEIGHT - PADDING.bottom).toFixed(1)} Z`;

  const markerX = xFor(current.distanceM);
  const markerY = yFor(current.elevationM);
  const gridElevations = [minEl, (minEl + maxEl) / 2, maxEl];

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`断面図。起点から${current.distanceM.toFixed(0)}m地点、標高${current.elevationM.toFixed(
        1
      )}m。`}
      style={{ width: "100%", height: "auto", background: "white", borderRadius: "12px" }}
    >
      {gridElevations.map((el) => (
        <g key={el}>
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

      {points.map((p) => (
        <circle key={p.sequence} cx={xFor(p.distanceM)} cy={yFor(p.elevationM)} r={4} fill="#1d5f4a" />
      ))}

      <line
        x1={markerX}
        x2={markerX}
        y1={PADDING.top}
        y2={HEIGHT - PADDING.bottom}
        stroke="#c0271b"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
      <circle cx={markerX} cy={markerY} r={5.5} fill="#e21b1b" stroke="white" strokeWidth={2} />

      <text x={PADDING.left} y={HEIGHT - 6} fontSize={11} fill="#4a4a4a">
        起点(0m)
      </text>
      <text x={WIDTH / 2} y={HEIGHT - 6} fontSize={10} fill="#6b6b6b" textAnchor="middle">
        起点からの距離(m)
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
