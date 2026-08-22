import type { RawWalkingRoute } from "@/data/rawTypes";
import type { InterpolatedPoint } from "@/lib/routeGeometry";
import { MEJIRO_SLOPE_WAYPOINTS } from "@/lib/waypoints";
import type { LineModeKey } from "./LineModeToggle";
import styles from "./CrossSectionDiorama.module.css";

interface Props {
  route: RawWalkingRoute;
  current: InterpolatedPoint;
  highlightLine: LineModeKey;
}

const W = 640;
const H = 372;
const PADDING_LEFT = 8;
const PADDING_RIGHT = 8;
const GROUND_PLOT_TOP = 88;
const GROUND_PLOT_BOTTOM = 224;
// 地下要素の重なり順は「実際の高低差で低い（深い）方を下に」表示する。
// 上水道・下水道・通信管路等の生活インフラは地表付近（数m程度）に埋設されることが多く、
// 地下鉄のトンネル・ホームはそれよりも深いのが一般的なため、地下インフラ帯を浅く（上）、
// 副都心線の模式帯を深く（下）に配置している（この地点固有の実測深度ではなく、一般的な傾向による模式的な順序）。
const UNDERGROUND_INFRA_TOP = 232;
const UNDERGROUND_INFRA_BOTTOM = 262;
const FUKUTOSHIN_BAND_TOP = 270;
const FUKUTOSHIN_BAND_BOTTOM = 308;
const BEDROCK_TOP = 324;

/** 3Dジオラマ・平面図と揃えた配色（徒歩ルート＝橙色、現在地＝濃い橙色、神田川＝青緑、都電＝深緑、副都心線＝茶） */
const PALETTE = {
  route: "#e07b12",
  routeEdge: "#a6440c",
  current: "#a6440c",
  river: "#3f8f8a",
  toden: "#1f7d57",
  fukutoshin: "#93613a",
};

const RIVER_ZONE = MEJIRO_SLOPE_WAYPOINTS.find((z) => z.id === "river")!;
const STEEP_ZONE = MEJIRO_SLOPE_WAYPOINTS.find((z) => z.id === "steep-slope")!;

// スカイライン（建物シルエット）は実在の建物データではなく、完全に装飾目的の模式表現
const BUILDING_HEIGHTS = [18, 32, 24, 40, 20, 28, 36, 22, 30, 26, 38, 20, 24, 34, 19, 27];
const BUILDING_FILLS = ["#eef0e6", "#e3e6da", "#d9dccd"];

/** 地下インフラ帯の中に並べる、模式的な管路アイコン（正確な位置・深度は表さない） */
const INFRA_LINES = [
  { label: "上水道（模式）", color: "#7fa8c9", offsetRatio: 0.28 },
  { label: "下水道（模式）", color: "#8f7a5a", offsetRatio: 0.55 },
  { label: "通信管路（模式）", color: "#8a8f6a", offsetRatio: 0.82 },
];

/**
 * 「街を縦に切って横から見る」断面ジオラマ（SVG）。
 *
 * 上から：空 → 建物シルエット（装飾） → 都電の軌道（実データに近い位置） → 道路・階段・歩行者 →
 * 神田川・面影橋（模式） → 地表面（実データ） → 地下インフラ（模式・浅め） →
 * 副都心線（模式・この断面線の直下ではない、地下インフラより深め） → 地盤、の順に層を重ねている。
 * 地下要素の重なり順（地下インフラを浅く、副都心線を深く）は、生活インフラは地表付近、
 * 地下鉄はそれより深いという一般的な傾向に基づく模式的な順序であり、この地点固有の実測深度ではない。
 *
 * 事実データと模式表現の区別：
 * - 地表標高・距離：地理院地図DEM1Aによる実測値（confidence: official）
 * - 都電荒川線：この徒歩ルートの最短距離約20mを並走しており、位置関係の近さは実データに基づく。
 *   ただし軌道の正確な線形・軌間は模式的に描いている。
 * - 副都心線：この断面線の直下を通っているわけではない（最も近い区間でも徒歩ルートから約160m、
 *   最寄りの雑司が谷駅まで徒歩約240m）。地下深度も確認済み資料がないため、模式的な参考表示として
 *   帯の中に配置しているのみ。
 * - JR山手線：この断面線から約850m以上離れており、直接の関係を示せないため断面図には含めていない
 *   （平面図では表示）。
 * - 神田川・面影橋：正確な川幅・橋の形状データではなく、位置関係を伝えるための模式表現
 * - 地下インフラ：正確な埋設位置・深度は不明のため、模式的な帯として表示するのみ
 */
export default function CrossSectionDiorama({ route, current, highlightLine }: Props) {
  const points = route.routePoints;
  const maxDistance = route.totalDistanceM;
  const elevations = points.map((p) => p.elevationM);
  const minEl = Math.min(...elevations);
  const maxEl = Math.max(...elevations);
  const elRange = Math.max(maxEl - minEl, 1);

  const plotWidth = W - PADDING_LEFT - PADDING_RIGHT;

  const xFor = (distanceM: number) => PADDING_LEFT + (distanceM / maxDistance) * plotWidth;
  const yFor = (elevationM: number) =>
    GROUND_PLOT_BOTTOM - ((elevationM - minEl) / elRange) * (GROUND_PLOT_BOTTOM - GROUND_PLOT_TOP);

  // 縦方向の誇張倍率（横方向の縮尺に対して縦方向を何倍に誇張しているか）を実際の値から計算する
  const verticalScale = (GROUND_PLOT_BOTTOM - GROUND_PLOT_TOP) / elRange;
  const horizontalScale = plotWidth / maxDistance;
  const exaggerationRatio = Math.round((verticalScale / horizontalScale) * 10) / 10;

  const groundPathD = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(p.distanceM).toFixed(1)} ${yFor(p.elevationM).toFixed(1)}`)
    .join(" ");

  // 地面から下（副都心線帯・地下インフラ・地盤）を塗りつぶすための閉じたパス
  const groundFillD =
    `${groundPathD} L ${xFor(maxDistance).toFixed(1)} ${H} L ${xFor(0).toFixed(1)} ${H} Z`;

  const curX = xFor(current.distanceM);
  const curY = yFor(current.elevationM);

  // 神田川・面影橋（模式）：面影橋ウェイポイント区間の後半に、川の切り欠きと橋を配置する
  const riverX1 = xFor(RIVER_ZONE.minDistanceM + (RIVER_ZONE.maxDistanceM - RIVER_ZONE.minDistanceM) * 0.55);
  const riverX2 = xFor(RIVER_ZONE.minDistanceM + (RIVER_ZONE.maxDistanceM - RIVER_ZONE.minDistanceM) * 0.85);
  const bridgeY = yFor(9.3); // 面影橋停留場付近の地表標高（実データ）に合わせた橋面の高さ
  const riverBottomY = bridgeY + 46;
  const riverMidX = (riverX1 + riverX2) / 2;

  // 階段（模式）：急坂区間に、地面沿いの短いティックマークを並べる
  const stairTicks = Array.from({ length: 7 }, (_, i) => {
    const d = STEEP_ZONE.minDistanceM + ((STEEP_ZONE.maxDistanceM - STEEP_ZONE.minDistanceM) * i) / 6;
    const x = xFor(d);
    // 地表面の標高をその距離で線形に概算（表示目的の簡易近似）
    const nearestBelow = [...points].reverse().find((p) => p.distanceM <= d) ?? points[0];
    const nearestAbove = points.find((p) => p.distanceM >= d) ?? points[points.length - 1];
    const span = nearestAbove.distanceM - nearestBelow.distanceM;
    const t = span === 0 ? 0 : (d - nearestBelow.distanceM) / span;
    const el = nearestBelow.elevationM + (nearestAbove.elevationM - nearestBelow.elevationM) * t;
    return { x, y: yFor(el) };
  });

  const showToden = highlightLine === "all" || highlightLine === "toden-arakawa";
  const showFukutoshin = highlightLine === "all" || highlightLine === "fukutoshin";

  return (
    <div className={styles.wrapper}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`断面ジオラマ（縦方向を横方向に対し約${exaggerationRatio}倍に誇張して表示）。起点から${current.distanceM.toFixed(
          0
        )}m地点、標高${current.elevationM.toFixed(1)}m。`}
        className={styles.svg}
      >
        <defs>
          <linearGradient id="cs-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e7f2f6" />
            <stop offset="100%" stopColor="#c8e2ea" />
          </linearGradient>
          <linearGradient id="cs-river" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5aa3a0" />
            <stop offset="100%" stopColor="#316f6c" />
          </linearGradient>
          <linearGradient id="cs-bedrock" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a9927a" />
            <stop offset="100%" stopColor="#8f7a63" />
          </linearGradient>
        </defs>

        {/* 空（グラデーション） */}
        <rect x={0} y={0} width={W} height={H} fill="url(#cs-sky)" />

        {/* 縦方向の誇張倍率の明記（グラフではなくイラストとして見せつつ、誇張していることは明示する） */}
        <text x={W - PADDING_RIGHT - 6} y={16} fontSize={10} fill="#5a6b70" textAnchor="end">
          縦方向は高低差を強調して表示（横方向の約{exaggerationRatio}倍）
        </text>

        {/* 建物シルエット（装飾。実在の建物データではない）。小窓の点描で密度感を出す */}
        {BUILDING_HEIGHTS.map((h, i) => {
          const bw = W / BUILDING_HEIGHTS.length;
          const x = i * bw;
          const buildingW = bw * 0.66;
          const buildingX = x + bw * 0.12;
          const buildingY = GROUND_PLOT_TOP - h;
          const fill = BUILDING_FILLS[i % BUILDING_FILLS.length];
          const rows = Math.max(1, Math.floor(h / 9));
          const cols = 2;
          return (
            <g key={i}>
              <rect x={buildingX} y={buildingY} width={buildingW} height={h} fill={fill} opacity={0.92} />
              {Array.from({ length: rows }).map((_, r) =>
                Array.from({ length: cols }).map((_, c) => (
                  <rect
                    key={`${r}-${c}`}
                    x={buildingX + buildingW * (0.22 + c * 0.42)}
                    y={buildingY + 4 + r * 9}
                    width={2.2}
                    height={3}
                    fill="#fffaf0"
                    opacity={0.55}
                  />
                ))
              )}
            </g>
          );
        })}

        {/* 副都心線（模式）：この断面線の直下ではなく、近傍の参考位置として帯の中に表示 */}
        <rect
          x={PADDING_LEFT}
          y={FUKUTOSHIN_BAND_TOP}
          width={plotWidth}
          height={FUKUTOSHIN_BAND_BOTTOM - FUKUTOSHIN_BAND_TOP}
          fill={PALETTE.fukutoshin}
          opacity={showFukutoshin ? 0.16 : 0.05}
        />
        {showFukutoshin && (
          <>
            <line
              x1={PADDING_LEFT + 8}
              x2={W - PADDING_RIGHT - 8}
              y1={(FUKUTOSHIN_BAND_TOP + FUKUTOSHIN_BAND_BOTTOM) / 2}
              y2={(FUKUTOSHIN_BAND_TOP + FUKUTOSHIN_BAND_BOTTOM) / 2}
              stroke={PALETTE.fukutoshin}
              strokeWidth={4}
              strokeDasharray="3 3"
              opacity={0.85}
            />
            <text x={PADDING_LEFT + 6} y={FUKUTOSHIN_BAND_TOP + 12} fontSize={10} fill="#5a4028">
              副都心線（模式・この断面線の直下ではありません。雑司が谷駅まで徒歩約240m）
            </text>
          </>
        )}

        {/* 地下インフラ（模式）：正確な位置・深度は不明のため、帯の中に模式的な管路アイコンを並べるのみ */}
        <rect
          x={PADDING_LEFT}
          y={UNDERGROUND_INFRA_TOP}
          width={plotWidth}
          height={UNDERGROUND_INFRA_BOTTOM - UNDERGROUND_INFRA_TOP}
          fill="#b9c4cf"
          opacity={0.3}
          strokeDasharray="4 3"
          stroke="#7c8894"
          strokeWidth={1}
        />
        {INFRA_LINES.map((line) => {
          const y = UNDERGROUND_INFRA_TOP + (UNDERGROUND_INFRA_BOTTOM - UNDERGROUND_INFRA_TOP) * line.offsetRatio;
          return (
            <g key={line.label}>
              <line
                x1={PADDING_LEFT + 8}
                x2={W - PADDING_RIGHT - 8}
                y1={y}
                y2={y}
                stroke={line.color}
                strokeWidth={3}
                strokeLinecap="round"
                strokeDasharray="10 6"
                opacity={0.75}
              />
            </g>
          );
        })}
        <text x={PADDING_LEFT + 6} y={UNDERGROUND_INFRA_TOP + 12} fontSize={10} fill="#4a4a4a">
          地下インフラ（模式・正確な位置ではありません）
        </text>

        {/* 地盤 */}
        <rect x={0} y={BEDROCK_TOP} width={W} height={H - BEDROCK_TOP} fill="url(#cs-bedrock)" />
        <text x={PADDING_LEFT + 6} y={BEDROCK_TOP + 16} fontSize={10} fill="#3d3327">
          地盤
        </text>

        {/* 地面から下の塗り（地表の下は土色） */}
        <path d={groundFillD} fill="#cbb98f" opacity={0.9} />

        {/* 神田川（模式）：正確な川幅・水深ではなく、位置関係を伝えるための表現。水面のうねりを軽く添える */}
        <path
          d={`M ${riverX1} ${bridgeY} L ${riverX1} ${riverBottomY} Q ${riverMidX} ${
            riverBottomY + 14
          } ${riverX2} ${riverBottomY} L ${riverX2} ${bridgeY} Z`}
          fill="url(#cs-river)"
          opacity={0.92}
        />
        <path
          d={`M ${riverX1 + 4} ${bridgeY + 10} Q ${riverMidX} ${bridgeY + 4} ${riverX2 - 4} ${bridgeY + 10}`}
          fill="none"
          stroke="#dff2f0"
          strokeWidth={1.4}
          opacity={0.55}
        />

        {/* 都電荒川線（この徒歩ルートの最短距離約20mを並走。軌道の正確な線形は模式表現） */}
        {showToden && (
          <path
            d={groundPathD}
            fill="none"
            stroke={PALETTE.toden}
            strokeWidth={2.4}
            strokeDasharray="1 5"
            strokeLinecap="round"
            transform="translate(0,-9)"
            opacity={0.85}
          />
        )}

        {/* 道路・地表面（実データに基づく標高曲線） */}
        <path d={groundPathD} fill="none" stroke={PALETTE.route} strokeWidth={5} strokeLinecap="round" />
        <path d={groundPathD} fill="none" stroke={PALETTE.routeEdge} strokeWidth={1} strokeDasharray="2 3" opacity={0.5} />

        {/* 面影橋（簡略模型）：川の上を渡る橋面 */}
        <line x1={riverX1} y1={bridgeY} x2={riverX2} y2={bridgeY} stroke="#8f8f8f" strokeWidth={6} strokeLinecap="round" />
        <line x1={riverX1 + 6} y1={bridgeY} x2={riverX1 + 6} y2={riverBottomY - 4} stroke="#8f8f8f" strokeWidth={2} />
        <line x1={riverX2 - 6} y1={bridgeY} x2={riverX2 - 6} y2={riverBottomY - 4} stroke="#8f8f8f" strokeWidth={2} />

        {/* 階段（模式）：急坂区間の目印 */}
        {stairTicks.map((t, i) => (
          <line
            key={i}
            x1={t.x - 4}
            y1={t.y - 5}
            x2={t.x + 4}
            y2={t.y + 5}
            stroke="#6b5636"
            strokeWidth={2}
          />
        ))}

        {/* 地点マーカー */}
        {points.map((p) => (
          <circle key={p.sequence} cx={xFor(p.distanceM)} cy={yFor(p.elevationM)} r={3.5} fill="#4a4a4a" />
        ))}

        {/* 現在地（歩行者ピクトグラム）：足元に薄い影を落として接地感を出す */}
        <ellipse cx={curX} cy={curY - 1} rx={7} ry={2.4} fill="#000000" opacity={0.18} />
        <line x1={curX} y1={curY - 3} x2={curX} y2={curY - 15} stroke={PALETTE.current} strokeWidth={3} strokeLinecap="round" />
        <line x1={curX - 5} y1={curY - 9} x2={curX + 5} y2={curY - 9} stroke={PALETTE.current} strokeWidth={2.4} strokeLinecap="round" />
        <line x1={curX} y1={curY - 15} x2={curX - 4} y2={curY - 22} stroke={PALETTE.current} strokeWidth={2.4} strokeLinecap="round" />
        <line x1={curX} y1={curY - 15} x2={curX + 4} y2={curY - 22} stroke={PALETTE.current} strokeWidth={2.4} strokeLinecap="round" />
        <circle cx={curX} cy={curY - 26} r={5.5} fill={PALETTE.current} stroke="white" strokeWidth={1.5} />
      </svg>

      <p className={styles.note}>
        地下鉄・地下インフラは模式表現です（JR山手線はこの断面から遠いため省略）。詳しくは下の「データと表現について」をご覧ください。
      </p>
    </div>
  );
}
