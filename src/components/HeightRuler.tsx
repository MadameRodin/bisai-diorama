"use client";

import styles from "./HeightRuler.module.css";

/**
 * 「高さの比較」（トップダウン方針§4 坂道を聴くページ）。
 *
 * 一覧はすみれさんの指示書に記載された9項目をそのまま使用（Claude側で数値を作っていない）。
 * 車両・プールなど横長のものも「縦向きに描く」という指示のとおり、すべて縦棒として表示する。
 *
 * 【2026-08-21追記】トップページ・坂を聴く引き継ぎ資料（claude-code-handoff-top-slope）の
 * 「高低図の左に、約20mの山手線車両1両を縦向きの物差しとして表示する」という新レイアウト案を
 * 反映し、`compareMeters`（そのルートの実際の高低差）を渡すと、断面図の隣に置く想定の
 * コンパクトな縦向き比較をデフォルト表示にした。
 *
 * 【2026-08-21さらに追記（22回目改修）】すみれさんのフィードバック「すべて比べる←→閉じる　この
 * 機能いらない　詳細いらない／それよりも　山手線車両１両目がとても分かりにくい　都バスを縦に
 * 数台並べてみる？」に対応し、コンパクト表示から「すべて比べる」の展開トグル（FullListへの
 * 導線）を削除した。あわせて、「山手線車両1両分（約20m）」という1本の抽象的な参照バーを、
 * COMPARISONS一覧に既にある「都バスの高さ（約3m）」を単位として、その高さ差が都バス何台分に
 * 相当するかを、実際に台数分の小さな棒を積み上げて見せる表現に変更した（「1両」という単位より、
 * 積み上げて数えられる単位のほうが直感的、というご指摘の反映）。数値は既存データ（都バスの高さ
 * 3m）をそのまま使っており、新規のでっち上げはしていない。
 */
const COMPARISONS: { label: string; meters: number; note?: string }[] = [
  { label: "大人ひとりの身長", meters: 1.7 },
  { label: "都バスの高さ", meters: 3 },
  { label: "電柱1本", meters: 10 },
  { label: "都電車両1両の長さ", meters: 13, note: "横長のため縦向きに表示" },
  { label: "山手線車両1両の長さ", meters: 20, note: "横長のため縦向きに表示" },
  { label: "学校の25mプール", meters: 25, note: "横長のため縦向きに表示" },
  { label: "東京都庁第一本庁舎", meters: 243 },
  { label: "東京タワー", meters: 333 },
  { label: "東京スカイツリー", meters: 634 },
];

const BUS_HEIGHT_M = COMPARISONS.find((c) => c.label === "都バスの高さ")!.meters;
/** 積み上げて表示する都バスの最大台数（極端に高低差が大きいルートでも表示が破綻しないための上限） */
const MAX_BUS_UNITS = 20;

// 1.7m〜634mを1本の線形スケールにすると小さい項目がほぼ見えなくなるため、
// 見た目のバーの長さは平方根スケールで表現する（実寸表現ではないことを明記する）。
const maxSqrt = Math.sqrt(COMPARISONS[COMPARISONS.length - 1].meters);

function FullList() {
  return (
    <ul className={styles.list}>
      {COMPARISONS.map((c) => {
        const widthPct = Math.max(4, (Math.sqrt(c.meters) / maxSqrt) * 100);
        return (
          <li key={c.label} className={styles.item}>
            <span className={styles.barTrack} aria-hidden="true">
              <span className={styles.bar} style={{ width: `${widthPct}%` }} />
            </span>
            <span className={styles.itemText}>
              <span className={styles.meters}>約{c.meters}m</span>
              <span className={styles.label}>
                {c.label}
                {c.note ? `（${c.note}）` : ""}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default function HeightRuler({ compareMeters }: { compareMeters?: number }) {
  if (compareMeters === undefined) {
    return (
      <section className={styles.wrapper} aria-label="高さの比較">
        <h3 className={styles.heading}>高さの比較（物差し）</h3>
        <p className={styles.lead}>
          メートルの数字だけだと実感しにくいので、身近なものの高さと比べてみましょう。
          バーの長さは見やすさのための表現で、実際の縮尺どおりではありません。
        </p>
        <FullList />
      </section>
    );
  }

  // 高低差（compareMeters）を、都バスの高さ（約3m）を単位とした台数に換算する。
  // 「約1両分」という1本の抽象的な参照バーではなく、実際に積み上がる台数分だけ
  // 小さな棒を並べることで、数えられる形で高さの感覚をつかめるようにする。
  const busCount = Math.max(1, Math.round(compareMeters / BUS_HEIGHT_M));
  const renderedBusCount = Math.min(busCount, MAX_BUS_UNITS);
  const busStackMeters = busCount * BUS_HEIGHT_M;
  const maxCompactM = Math.max(compareMeters, busStackMeters);
  const routeHeightPct = Math.max(6, (compareMeters / maxCompactM) * 100);
  const busUnitPct = (BUS_HEIGHT_M / maxCompactM) * 100;

  return (
    <aside className={styles.compactWrapper} aria-label="高低差を都バスの高さで比較">
      <p className={styles.compactTop}>約{compareMeters.toFixed(1)}m</p>
      <div className={styles.compactBars} aria-hidden="true">
        <span className={styles.compactBarTrack}>
          <span className={styles.compactBarRoute} style={{ height: `${routeHeightPct}%` }} />
        </span>
        <span className={`${styles.compactBarTrack} ${styles.busStack}`}>
          {Array.from({ length: renderedBusCount }).map((_, i) => (
            <span key={i} className={styles.busUnit} style={{ height: `${busUnitPct}%` }} />
          ))}
        </span>
      </div>
      <p className={styles.compactCaption}>
        都バス（高さ約{BUS_HEIGHT_M}m）
        <br />
        約{busCount}台分
      </p>
    </aside>
  );
}
