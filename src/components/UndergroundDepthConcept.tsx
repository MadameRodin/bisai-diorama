import { findStationGroundPointById, floodControlFacilities } from "@/data";
import styles from "./UndergroundDepthConcept.module.css";

const W = 640;
const H = 320;
const PADDING = 10;
const GROUND_Y = 34;

const LIFELINE_TOP = 48;
const LIFELINE_BOTTOM = 104;

const FLOOD_TOP = 122;
const FLOOD_BOTTOM = 176;

const SUBWAY_TOP = 194;
const SUBWAY_BOTTOM = 300;
const SUBWAY_MID_GAP = 10;

const COLORS = {
  lifeline: ["#7fa8c9", "#8f7a5a", "#8a8f6a"],
  flood: "#3f8f8a",
  metro: "#93613a",
  toei: "#1f6fa8",
};

interface PlatformInfo {
  structureNote?: string;
  confidence?: string;
}

function platformInfoOf(id: string): PlatformInfo | undefined {
  const point = findStationGroundPointById(id);
  return point?.platformData as PlatformInfo | undefined;
}

const ZOSHIGAYA_ID = "zoshigaya-exit1-ground";
const SUGAMO_ID = "sugamo-toei-mita-reference";

/**
 * 「地下の世界をのぞいてみる」概念図（UndergroundDepthConcept）。
 *
 * 断面図（CrossSectionDiorama）が地理院地図DEM1Aの実測標高に基づく「横から見た断面」であるのに対し、
 * こちらは標高（海抜）をいっさい使わず、地表からの「深さ」だけを軸にした、独立した概念図。
 *
 * 背景（すみれさんのフィードバック、2026-08-20）：
 * 「入口によって正しい標高が得られない」「地下鉄部分は標高を無視して地下◯◯メートルという概念にした方がいい」
 * 「営団地下鉄と都営、上下水道、貯水池は、正確な高度ではなく情報の寄せ集めとして覗いてみたい」
 * という指摘を受けて新設した、断面図とは別コンポーネント。
 *
 * 実際にリサーチできた地下鉄5駅（西早稲田・東池袋・大塚・新宿三丁目・雑司が谷）はいずれもホーム深度の
 * 公式数値がなく（対象地域_一次情報リサーチメモ.md §4.1.1・§5.1.1・§5.3）、都営三田線・巣鴨駅
 * （比較参考用に新規調査、§5.4）でも同様だった。つまり「標高を揃えて正確に描く」という前提が
 * 地下部分では成立しないデータ状況であるため、この図は縦方向の帯の位置を実測値ではなく
 * 「生活インフラは浅め、地下鉄はそれより深め」という一般的な傾向に基づく模式的な配置とし、
 * SVG図はラベルのみのシンプルな帯にとどめ、実際に確認できた個別の数値・文言は図の下のカード（HTML）に
 * 出典・確からしさとともに分けて表示する構成にしている（SVG内に長文を入れると読みにくくなるため）。
 */
export default function UndergroundDepthConcept() {
  const zoshigayaPlatform = platformInfoOf(ZOSHIGAYA_ID);
  const sugamoPlatform = platformInfoOf(SUGAMO_ID);

  const subwayColWidth = (W - PADDING * 2 - SUBWAY_MID_GAP) / 2;
  const metroX = PADDING;
  const toeiX = PADDING + subwayColWidth + SUBWAY_MID_GAP;

  const nearRouteFacility = floodControlFacilities.facilities.find((f) => f.nearRoute);
  const referenceFacility = floodControlFacilities.facilities.find((f) => !f.nearRoute);

  return (
    <div className={styles.wrapper}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="地下の世界をのぞいてみる概念図。標高ではなく地表からの深さを軸にした模式図。上から生活インフラ、治水施設、地下鉄（東京メトロ系・都営系）の順に配置している。詳細は図の下の説明カードを参照。"
        className={styles.svg}
      >
        {/* 地表 */}
        <rect x={0} y={GROUND_Y} width={W} height={H - GROUND_Y} fill="#efe6d3" opacity={0.5} />
        <line x1={0} y1={GROUND_Y} x2={W} y2={GROUND_Y} stroke="#6b5636" strokeWidth={2} />
        <text x={PADDING} y={GROUND_Y - 8} fontSize={11} fill="#4a4a4a" fontWeight={700}>
          地表
        </text>
        <text x={W - PADDING} y={GROUND_Y - 8} fontSize={10} fill="#8a8a8a" textAnchor="end">
          ↓ 深い
        </text>

        {/* 生活インフラ帯 */}
        <rect
          x={PADDING}
          y={LIFELINE_TOP}
          width={W - PADDING * 2}
          height={LIFELINE_BOTTOM - LIFELINE_TOP}
          fill="#b9c4cf"
          opacity={0.3}
          stroke="#7c8894"
          strokeDasharray="4 3"
          strokeWidth={1}
        />
        <text x={PADDING + 6} y={LIFELINE_TOP + 14} fontSize={10.5} fill="#3a3a3a" fontWeight={700}>
          生活インフラ（模式・浅め）
        </text>
        {["上水道", "下水道", "通信管路"].map((label, i) => {
          const x = PADDING + 10 + i * 200;
          const y = LIFELINE_TOP + 36;
          return (
            <g key={label}>
              <line
                x1={x}
                x2={x + 40}
                y1={y}
                y2={y}
                stroke={COLORS.lifeline[i]}
                strokeWidth={3}
                strokeLinecap="round"
                strokeDasharray="6 4"
              />
              <text x={x + 46} y={y + 3} fontSize={9.5} fill="#4a4a4a">
                {label}（模式）
              </text>
            </g>
          );
        })}

        {/* 治水施設帯 */}
        <rect
          x={PADDING}
          y={FLOOD_TOP}
          width={W - PADDING * 2}
          height={FLOOD_BOTTOM - FLOOD_TOP}
          fill={COLORS.flood}
          opacity={0.14}
          stroke={COLORS.flood}
          strokeDasharray="4 3"
          strokeWidth={1}
        />
        <text x={PADDING + 6} y={FLOOD_TOP + 14} fontSize={10.5} fill="#265a57" fontWeight={700}>
          治水施設（分水路・調節池／模式・中くらい〜深い）
        </text>
        {nearRouteFacility && (
          <text x={PADDING + 6} y={FLOOD_TOP + 32} fontSize={9.5} fill="#265a57">
            {nearRouteFacility.name}（対象ルートから少し下流）。埋設の深さは要データ確認
          </text>
        )}

        {/* 地下鉄帯：東京メトロ系・都営系を左右に並べる */}
        <text x={PADDING} y={SUBWAY_TOP - 6} fontSize={10.5} fill="#3a3a3a" fontWeight={700}>
          地下鉄（模式・生活インフラ・治水施設より深め）
        </text>

        {/* 東京メトロ（旧営団）系：雑司が谷駅 */}
        <rect
          x={metroX}
          y={SUBWAY_TOP}
          width={subwayColWidth}
          height={SUBWAY_BOTTOM - SUBWAY_TOP}
          fill={COLORS.metro}
          opacity={0.14}
          stroke={COLORS.metro}
          strokeWidth={1}
        />
        <text x={metroX + 8} y={SUBWAY_TOP + 18} fontSize={10.5} fill="#5a4028" fontWeight={700}>
          東京メトロ系（旧営団地下鉄）
        </text>
        <text x={metroX + 8} y={SUBWAY_TOP + 36} fontSize={9.5} fill="#5a4028">
          例：雑司が谷駅（副都心線・F10）
        </text>
        <text x={metroX + 8} y={SUBWAY_TOP + 54} fontSize={9.5} fill="#5a4028">
          くわしくは下のカードを参照
        </text>

        {/* 都営地下鉄系：巣鴨駅（比較参考） */}
        <rect
          x={toeiX}
          y={SUBWAY_TOP}
          width={subwayColWidth}
          height={SUBWAY_BOTTOM - SUBWAY_TOP}
          fill={COLORS.toei}
          opacity={0.12}
          stroke={COLORS.toei}
          strokeWidth={1}
        />
        <text x={toeiX + 8} y={SUBWAY_TOP + 18} fontSize={10.5} fill="#1a4a70" fontWeight={700}>
          都営地下鉄系
        </text>
        <text x={toeiX + 8} y={SUBWAY_TOP + 36} fontSize={9.5} fill="#1a4a70">
          比較参考：巣鴨駅（三田線・I15）
        </text>
        <text x={toeiX + 8} y={SUBWAY_TOP + 54} fontSize={9.5} fill="#1a4a70">
          対象ルートの駅ではありません
        </text>
      </svg>

      <div className={styles.cards}>
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>東京メトロ系（雑司が谷駅）</h4>
          <p>{zoshigayaPlatform?.structureNote ?? "構造の情報は確認できていません"}</p>
          <p>
            ネット上でよく見る数値としては「地表から33.8m」という情報もありますが、東京メトロ公式の資料には
            記載がなく、出典不明の参考情報です（確からしさ：{zoshigayaPlatform?.confidence ?? "unverified"}）。
          </p>
        </div>
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>都営地下鉄系（巣鴨駅・比較参考）</h4>
          <p>{sugamoPlatform?.structureNote ?? "構造の情報は確認できていません"}</p>
          <p>メートル単位の深さの数値・噂は見つかりませんでした（確からしさ：{sugamoPlatform?.confidence ?? "unverified"}）。</p>
        </div>
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>治水施設</h4>
          {nearRouteFacility && (
            <p>
              {nearRouteFacility.name}：{nearRouteFacility.scaleNote}。{nearRouteFacility.proximityNote}
            </p>
          )}
          <p>埋設の深さは今回の調査では確認できていません（要データ確認）。</p>
          {referenceFacility && (
            <p>
              参考（別区間・{referenceFacility.location}）：{referenceFacility.name}は{referenceFacility.depthNote}
              とされています（二次情報）。
            </p>
          )}
        </div>
      </div>

      <div className={styles.disclosure}>
        <p className={styles.disclosureLead}>
          これは正確な深度を表す断面図ではありません。標高（海抜）をいっさい使わず、公開情報を組み合わせた
          <strong>概念図</strong>です。
        </p>
        <ul className={styles.disclosureList}>
          <li>
            帯の縦方向の位置（浅い・深い）は、生活インフラは地表付近、治水施設・地下鉄はそれより深いという
            一般的な傾向に基づく模式的な配置で、実測値ではありません。
          </li>
          <li>
            対象ルート（面影橋・胸突坂・西早稲田・東池袋・大塚・新宿三丁目・雑司が谷）の地下鉄5駅はいずれも
            ホーム深度の公式数値がなく（要データ確認）、都営三田線・巣鴨駅（比較参考用に追加調査）も同様でした。
          </li>
          <li>実際の避難行動・工事情報の確認には、必ず各事業者・自治体の最新の公式情報をご覧ください。</li>
        </ul>
      </div>
    </div>
  );
}
