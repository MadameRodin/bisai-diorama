"use client";

import { useState } from "react";
import StatusBadge from "./StatusBadge";
import { kanjo51ConstructionArea } from "@/data";
import styles from "./ConstructionDetailPanel.module.css";

/**
 * 「工事を覗く」の覗き窓（construction-kanjo-5-1-sample.html を移植。2026-08-21追加）。
 *
 * 地図上の代表地点マーカー（RouteMap.tsxのpointFeatures）を選ぶと開く。地図上のマーカーは
 * 「学習院下交差点側」「雑司が谷」の2点のみ（すみれさんのご指示：座標が公式データから確定できない
 * 「グリーン大通り側（南池袋二丁目）」はマーカーを実装せず座標確認中とする）。
 * この覗き窓自体の「地上から覗く」概念図（plan-panel）は、位置関係を理解するための模式図であり、
 * 実際の地図・座標とは独立しているため、サンプルどおり3地点を並べて示している（3点目には
 * 「座標確認中」のバッジを明記し、地図には反映されていないことを分かるようにした）。
 *
 * 3地点とも「工事区間全体の正確な起終点を示すものではなく、工事を覗くための代表地点」であることを
 * すみれさんのご指示どおり明記している。
 *
 * 【2026-08-21追記（27回目改修）】地図上の工事中概略範囲ポリゴン（`RouteMap.tsx`の
 * `constructionAreas`）を選んだときもこの覗き窓が開く。すみれさんのご指示「詳細カードには必ず
 * 次を表示してください」に従い、どの地点・どの表示（地上／地下）を見ていても常に見える位置に、
 * 概略範囲についての注意文を固定表示している（`overlayDisclaimer`、確認日は元データ
 * `kanjo5_1_approx_construction_area.json`のmetadata.verifiedAtをそのまま使用）。
 */

type PointId = "takada" | "zoshigaya" | "minami";

const POINTS: {
  id: PointId;
  displayLabel: string;
  badgeLabel: string;
  kicker: string;
  title: string;
  body: string;
  coordinateNote: string;
  hasMapMarker: boolean;
}[] = [
  {
    id: "takada",
    displayLabel: "環状第5の1号線｜学習院下交差点側",
    badgeLabel: "高田三丁目側",
    kicker: "高田三丁目側（学習院下交差点付近）",
    title: "地下道路へ入る側",
    body: "事業区間の南側です。ここから南池袋方面へ、明治通りを迂回する地下道路をつなぐ計画です。正確な出入口形状と供用時期は最新事業図で確認します。",
    coordinateNote: "地図上のマーカーは東京都交通局公式サイトの埋め込み地図から読み取った座標（確からしさ：推定）です。代表地点であり、事業区間の正確な起終点ではありません。",
    hasMapMarker: true,
  },
  {
    id: "zoshigaya",
    displayLabel: "雑司が谷駅／鬼子母神前停留場",
    badgeLabel: "雑司が谷・都電付近",
    kicker: "雑司が谷・都電付近",
    title: "三つの交通が上下に重なる",
    body: "地上付近に都電荒川線、地下に建設中の道路、その下に東京メトロ副都心線が近接します。鉄道を運行しながら施工するため、施設の保全や作業時間に制約があり、工事が難しい区間です。",
    coordinateNote: "地図上のマーカーは既存データ（国土数値情報N02由来、確からしさ：official）をそのまま使用しています。代表地点であり、事業区間の正確な起終点ではありません。",
    hasMapMarker: true,
  },
  {
    id: "minami",
    displayLabel: "環状第5の1号線｜グリーン大通り側",
    badgeLabel: "南池袋二丁目側",
    kicker: "南池袋二丁目側（グリーン大通り付近）",
    title: "池袋の道路網へつなぐ",
    body: "事業区間の北側です。南池袋の再開発や補助第81号線とも関係するため、環状第5の1号線だけで街の変化を説明せず、関連事業への入口も並べます。",
    coordinateNote: "国土地理院・国土数値情報・東京都の事業資料のいずれからも、この地点の座標を確認できていません。架空の数値は使わず、地図上にはマーカーを表示していません。",
    hasMapMarker: false,
  },
];

export default function ConstructionDetailPanel({ initialPointId = "zoshigaya" }: { initialPointId?: PointId }) {
  const [view, setView] = useState<"plan" | "section">("plan");
  const [pointId, setPointId] = useState<PointId>(initialPointId);
  const point = POINTS.find((p) => p.id === pointId)!;

  return (
    <div className={styles.panel}>
      <div className={styles.introRow}>
        <span className={styles.badge}>東京都建設局・道路</span>
        <strong>環状第5の1号線〈雑司が谷〉</strong>
        <span className={styles.introMeta}>豊島区高田三丁目―南池袋二丁目／約1.4km</span>
      </div>

      <p className={styles.why}>
        <strong>この工事は何のため？</strong>{" "}
        明治通りの迂回路をつくり、池袋周辺の混雑を緩和する。あわせて無電柱化、街路樹、歩行空間、避難路などを整え、地域の安全性と防災性を高める計画です。
      </p>

      <div className={styles.overlayDisclaimer} role="note">
        <p className={styles.overlayDisclaimerText}>
          手動確認した代表点を囲んだ概略表示です。
          <br />
          正確な施工境界、通行規制、歩行可能範囲を示すものではありません。
        </p>
        <p className={styles.overlayDisclaimerMeta}>確認日：{kanjo51ConstructionArea.metadata.verifiedAt}</p>
      </div>

      <div className={styles.viewControls} role="group" aria-label="表示を切り替える">
        <button
          type="button"
          className={`${styles.viewButton} ${view === "plan" ? styles.viewButtonActive : ""} tap-target`}
          aria-pressed={view === "plan"}
          onClick={() => setView("plan")}
        >
          地上から覗く
        </button>
        <button
          type="button"
          className={`${styles.viewButton} ${view === "section" ? styles.viewButtonActive : ""} tap-target`}
          aria-pressed={view === "section"}
          onClick={() => setView("section")}
        >
          地下を覗く
        </button>
      </div>

      {view === "plan" ? (
        <div className={styles.planPanel}>
          <div
            className={styles.planRoute}
            role="img"
            aria-label="高田三丁目から南池袋二丁目までの事業区間を、目白通り、都電、東通りを目印に示した概念図"
          >
            <div className={`${styles.roadLabel} ${styles.meiji}`}>明治通り</div>
            <div className={`${styles.crossRoad} ${styles.mejiro}`}>目白通り・千登世橋</div>
            <div className={`${styles.crossRoad} ${styles.higashi}`}>東通り</div>
            <div className={styles.tramLine}>
              <span>都電荒川線</span>
            </div>
            <div className={styles.projectLine} />
            {POINTS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`${styles.place} ${styles[p.id]} ${p.id === pointId ? styles.placeActive : ""}`}
                aria-pressed={p.id === pointId}
                onClick={() => setPointId(p.id)}
              >
                <span>{p.badgeLabel}</span>
                <small>{p.id === "minami" ? "座標確認中" : p.id === "takada" ? "地下道路の入口側" : "都電・副都心線と近接"}</small>
              </button>
            ))}
          </div>
          <p className={styles.planNote}>
            位置関係を理解するための概念図です。正確な道路線形・施工位置は東京都の事業図で確認します。
          </p>
        </div>
      ) : (
        <div className={styles.sectionPanel}>
          <svg className={styles.sectionSvg} viewBox="0 0 720 330" role="img" aria-labelledby="section-title section-desc">
            <title id="section-title">雑司が谷付近の地上と地下の関係</title>
            <desc id="section-desc">
              地上に道路と建物、浅い位置に都電荒川線、その下に環状第5の1号線の地下道路、さらに下に東京メトロ副都心線がある関係を示す概念断面図です。
            </desc>
            <rect className={styles.air} x={0} y={0} width={720} height={94} />
            <path className={styles.surface} d="M0 92 H720" />
            <g className={styles.buildings}>
              <rect x={38} y={32} width={76} height={60} />
              <rect x={604} y={19} width={76} height={73} />
            </g>
            <path className={styles.surfaceRoad} d="M130 88 H590" />
            <g className={styles.toden}>
              <path d="M218 104 H502" />
              <rect x={309} y={87} width={102} height={30} rx={6} />
              <circle cx={332} cy={120} r={7} />
              <circle cx={388} cy={120} r={7} />
            </g>
            <g className={styles.newRoad}>
              <rect x={145} y={154} width={430} height={56} rx={28} />
              <path d="M190 182 H530" />
              <path d="M500 173 L530 182 L500 191" />
            </g>
            <g className={styles.metro}>
              <ellipse cx={360} cy={276} rx={132} ry={36} />
              <rect x={278} y={254} width={164} height={42} rx={12} />
            </g>
            <text className={styles.sectionLabel} x={360} y={22} textAnchor="middle">地上道路・歩行空間・無電柱化</text>
            <text className={styles.sectionLabel} x={360} y={139} textAnchor="middle">都電荒川線</text>
            <text className={styles.sectionLabel} x={360} y={187} textAnchor="middle">環状第5の1号線 地下道路</text>
            <text className={styles.sectionLabel} x={360} y={281} textAnchor="middle">東京メトロ副都心線</text>
          </svg>
          <p className={styles.planNote}>上下関係を説明する概念断面です。深度・離隔・断面寸法を示す実測図ではありません。</p>
        </div>
      )}

      <section className={styles.detailCard} aria-live="polite">
        <div className={styles.detailHeadRow}>
          <span className={styles.detailKicker}>{point.displayLabel}</span>
          {!point.hasMapMarker && <StatusBadge status="checking" />}
        </div>
        <p className={styles.detailNote}>この地点は工事区間全体の正確な起終点を示すものではなく、工事を覗くための代表地点です。</p>
        <h5 className={styles.detailTitle}>{point.title}</h5>
        <p className={styles.detailBody}>{point.body}</p>
        <p className={styles.coordinateNote}>{point.coordinateNote}</p>

        <dl className={styles.facts}>
          <div>
            <dt>状態</dt>
            <dd>事業中</dd>
          </div>
          <div>
            <dt>事業期間</dt>
            <dd>最新の期間は東京都の事業告示一覧で確認</dd>
          </div>
          <div>
            <dt>現在の個別工事</dt>
            <dd>公開ページだけでは最新の施工地点・規制まで特定できないため、地図には未表示</dd>
          </div>
        </dl>

        <div className={styles.links}>
          <a
            href="https://www.kensetsu.metro.tokyo.lg.jp/jimusho/yonken/koji1"
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.linkPrimary} tap-target`}
          >
            東京都の事業資料を見る
          </a>
          <a
            href="https://www.kensetsu.metro.tokyo.lg.jp/documents/d/kensetsu/000049610"
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.linkSecondary} tap-target`}
          >
            目的と進捗の資料
          </a>
        </div>
      </section>
    </div>
  );
}
