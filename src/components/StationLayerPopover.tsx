"use client";

import { useState } from "react";
import type {
  RawStationLayerStation,
  StationLayerItem,
  StationLayerLevel,
  StationLayerOperatorKey,
} from "@/data/rawTypes";
import StationOperatorExplorer from "./StationOperatorExplorer";
import styles from "./StationLayerPopover.module.css";

/**
 * 「駅の階層図」吹き出し（StationLayerPopover）。
 *
 * すみれさんのご依頼（2026-08-20）：地図上で駅を選択したときに、その駅の地上・高架・地下の
 * 構造を簡略図として見せる吹き出しを、既存の断面図（CrossSectionDiorama）・地下概念図
 * （UndergroundDepthConcept）とは別の入口として新設する。
 *
 * 表現ルール（すみれさんの指定、そのまま実装に反映）：
 * - 地上・高架・地下を縦方向に並べる／同じ階に複数路線がある場合は横に分けて表示する
 *   → 階層（StationLayerLevel）を縦のリストにし、各階の中の要素（StationLayerItem）は
 *      横並びのチップとして表示する（複数路線が「同じ縦線上」にあるように見せない）
 * - 事業者別の色分け → operatorColors
 * - 吹き出し内は簡略図とし、正確な乗換案内にはしない → 出入口の番号・乗換動線の詳細は載せない
 * - 公式資料で確認できた階数だけを表示する／深さを推測しない
 *   → データ側（station_layer_structure.json）で、階数が公式に確認できない要素は
 *      levelId: "unconfirmed"（地下・階数未確認）にまとめている。このコンポーネントは
 *      その区分をそのまま表示するだけで、階数の推測・補完は行わない
 * - 駅改良工事中の場合は確認日と「変更される場合があります」を表示する → ConstructionNotice
 * - 詳細な構内配置・移動経路は各事業者の公式構内図へ誘導する → officialLinks
 *
 * 表示方法（12回目改修で変更）：当初はMapLibreのPopupへcreateRoot()でマウントしていたが、
 * すみれさんの実機確認で「地図に重ねているSVGオーバーレイ（鉄道路線・徒歩ルート）がPopupより
 * 手前に描画され、吹き出しの文字が路線の線で隠れて読みにくい」「地図の枠内に収まりきらず
 * 見切れる」という2つの指摘があった。原因は、RouteMap.tsxのSVGオーバーレイがMapLibreの地図
 * コンテナ（Popupを含む）より後にDOMへ追加されるため常に手前に描画されること、また地図の
 * コンテナ自体が`overflow: hidden`で高さも限られているため、Popupがその中に収まる前提の
 * MapLibre標準の挙動では画面の端で見切れてしまうこと、の2点だった。
 * この2つの問題は「地図の内部（Popup・レイヤーの重なり）に依存する限り解決しない」ため、
 * このコンポーネントを地図のレイヤーの外に出し、RouteMap.tsx側でReactのstate
 * （選択中の駅ID）に応じて、ビューポート全体を基準にしたposition: fixedのオーバーレイ
 * （背景の半透明の幕＋下から迫り出すパネル）として描画する方式に変更した。マーカー
 * （駅バッジ）自体は引き続き地図上に置くが、クリック時に開くのはMapLibreのPopupではなく、
 * この独立したオーバーレイになる。
 *
 * 池袋駅など複数事業者が乗り入れる駅の表示方式について（15回目改修で変更）：
 * すみれさんから「池袋駅を一つの施設として扱わず、複数の事業者によって構成されていることが
 * 一目で分かる表示にする。アプリ独自の統合階層図は作らない」というご指示を受け、
 * `station.operatorExplorer`が設定されている駅では、この階層図（levels）の代わりに
 * StationOperatorExplorer（「電車の顔」から事業者を選び、各社公式サイトへ誘導する画面）を
 * 表示する。levelsのデータ自体は削除していない（調査済みの内容を保持するため）が、
 * この駅では表示に使わない。
 */

const OPERATOR_COLORS: Record<StationLayerOperatorKey, string> = {
  "jr-east": "#2e7d32",
  "tokyo-metro": "#93613a",
  toei: "#1f6fa8",
  tobu: "#c1440e",
  seibu: "#7a4fa0",
  odakyu: "#1f9e7a",
  keio: "#b8860b",
  toden: "#546e7a",
};

const CONFIDENCE_LABEL: Record<string, string> = {
  official: "公開資料に基づく",
  estimated: "公開資料から推定",
  schematic: "体験用の模式表現",
  unverified: "要データ確認",
};

function ItemChip({ item }: { item: StationLayerItem }) {
  const color = OPERATOR_COLORS[item.operatorKey] ?? "#666666";
  return (
    <span className={styles.chip} style={{ borderColor: color }}>
      <span className={styles.chipDot} style={{ background: color }} aria-hidden="true" />
      <span className={styles.chipText}>
        {item.operatorLabel}
        {item.line ? `・${item.line}` : ""}　{item.label}
      </span>
    </span>
  );
}

function LevelRow({ level, expanded }: { level: StationLayerLevel; expanded: boolean }) {
  return (
    <div className={styles.levelRow}>
      <div className={styles.levelLabel}>{level.levelLabel}</div>
      <div className={styles.levelItems}>
        {level.items.map((item, i) => (
          <div key={i} className={styles.levelItemWrap}>
            <ItemChip item={item} />
            {expanded && item.note && <p className={styles.itemNote}>{item.note}</p>}
            {expanded && (
              <p className={styles.itemConfidence}>
                確からしさ：{CONFIDENCE_LABEL[item.confidence] ?? item.confidence}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function StationLayerPopoverContent({ station }: { station: RawStationLayerStation }) {
  const [expanded, setExpanded] = useState(false);

  // 池袋駅など複数事業者が乗り入れる駅は、統合階層図の代わりに事業者選択画面を表示する
  if (station.operatorExplorer) {
    return <StationOperatorExplorer station={station} />;
  }

  // 表示順：地上・高架を上に、B1〜B6を上から下へ、階数未確認はいちばん下にまとめる
  const orderKey = (levelId: string) => {
    if (levelId === "elevated" || levelId === "surface") return -1;
    if (levelId === "unconfirmed") return 99;
    const m = /^B(\d+)$/.exec(levelId);
    return m ? Number(m[1]) : 50;
  };
  const sortedLevels = [...station.levels].sort((a, b) => orderKey(a.levelId) - orderKey(b.levelId));

  return (
    <div className={styles.popover}>
      <h4 className={styles.title}>{station.displayName}</h4>
      <p className={styles.subtitle}>駅の上下を覗く</p>

      {station.constructionNotes && station.constructionNotes.length > 0 && (
        <div className={styles.constructionNotice}>
          {station.constructionNotes.map((c, i) => (
            <p key={i}>
              ⚠ {c.note}（確認日：{c.confirmedAt}。変更される場合があります）
            </p>
          ))}
        </div>
      )}

      <div className={styles.diagram}>
        {sortedLevels.map((level) => (
          <LevelRow key={level.levelId} level={level} expanded={expanded} />
        ))}
      </div>

      {/*
        「もし、この駅で」（2026-08-21追加）。operatorExplorerを持つ駅（現状は池袋駅のみ）は
        StationOperatorExplorer内に実データを表示するため、ここでは表示しない。それ以外の9駅は
        まだ内容を用意できていないため、駅ごとに「確認中」の固定表示にとどめる（すみれさんのQ1
        回答：「吹き出し内に一本化」。ページ側の汎用一覧〔MOSHI_CASES〕は廃止した）。
      */}
      <div className={styles.ifHerePlaceholder}>
        <p className={styles.ifHerePlaceholderTitle}>もし、この駅で</p>
        <p className={styles.ifHerePlaceholderNote}>確認中：この駅の「もし、ここで」情報は準備中です。</p>
      </div>

      {station.relatedFeatures && station.relatedFeatures.length > 0 && (
        <div className={styles.relatedFeatures}>
          {station.relatedFeatures.map((f, i) => (
            <span key={i} className={styles.featureTag}>
              {f.featureType === "river" ? "🌊" : f.featureType === "expressway" ? "🛣" : "・"} {f.name}
              {expanded && f.note ? `：${f.note}` : ""}
            </span>
          ))}
        </div>
      )}

      {expanded && (
        <div className={styles.expandedDetail}>
          <p className={styles.highlightNote}>この駅の見どころ：{station.highlightNote}</p>
          {station.dataQualityNote && <p className={styles.dataQualityNote}>{station.dataQualityNote}</p>}
          <p className={styles.coordinateNote}>
            地図上の位置について：確からしさ「{CONFIDENCE_LABEL[station.coordinateConfidence] ?? station.coordinateConfidence}」
            {station.coordinateNote ? `。${station.coordinateNote}` : ""}
          </p>
          <p className={styles.disclaimer}>
            この図は簡略化した模式図で、正確な乗換案内・出口案内ではありません。ホームの位置関係は縦の並び順の目安であり、
            実際に一直線上にあることを示すものではありません。詳細な構内配置・移動経路は、各事業者の公式構内図でご確認ください。
          </p>
          {station.officialLinksNote && <p className={styles.dataQualityNote}>{station.officialLinksNote}</p>}
          <div className={styles.officialLinks}>
            <p className={styles.officialLinksHeading}>公式構内図を確認</p>
            {station.officialLinks.map((link, i) => (
              <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className={styles.officialLinkItem}>
                {link.operatorLabel} ↗
              </a>
            ))}
          </div>
        </div>
      )}

      <button type="button" className={`${styles.expandButton} tap-target`} onClick={() => setExpanded((v) => !v)}>
        {expanded ? "簡易表示に戻す" : "詳しく覗く"}
      </button>
    </div>
  );
}

export default StationLayerPopoverContent;
