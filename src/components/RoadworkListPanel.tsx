"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { roadworkConstructions } from "@/data";
import type { RawRoadworkRecord } from "@/data/rawTypes";
import styles from "./RoadworkListPanel.module.css";

/**
 * 「工事を覗く｜文京区で見渡す」モードのメイン一覧（2026-08-23、38回目改修で新規追加）。
 *
 * 経緯：すみれさんから、東京都建設局「23区内 都道の路上工事情報」の公式CSV
 * （`tokyo_road_construction_2026_06_07_official.csv`。ローカルファイルとしてご提供いただいた実データ、
 * 全753件）を「工事を覗く」のメインデータとして使うよう、11項目の実装条件つきでご指示があった。
 * データ変換は`scripts/transform_roadwork_csv.py`（1回限りのビルドスクリプト）で行い、起点・終点住所に
 * 文京区／新宿区／豊島区のいずれかを含む120件（複数区にまたがる工事は関係する各区でカウント）を
 * `src/data/road_construction_2026_06_07.json`として保持している。
 *
 * 【重要・実装条件7〜9】このCSVには緯度経度・線形（Geometry）が一切含まれていない。工事名や住所から
 * AIが座標を推測して架空の地図マーカーを作ることは明確に禁じられているため、この一覧自体は地図とは
 * 直接連動させない（地図上に丸印マーカーとしてこの一覧の工事を描くことはしない）。
 *
 * 【2026-08-23追記（40回目改修）】すみれさんご提供の`tokyo_3wards_chome_polygons.geojson`
 * （新宿区・豊島区・文京区、合計304町丁目）を「工事を覗く」の町丁目選択レイヤーとして追加したことに
 * 伴い、この一覧を町丁目単位（area_code）で地図と連動させられるようにした。マーカー座標そのものは
 * 相変わらず作らないが、`relatedAreaCodes`（`scripts/transform_roadwork_csv.py`が起点・終点住所を
 * 町丁目名と機械的に照合して求めた0〜2件のarea_code）を介して「地図で町丁目を選ぶ→この一覧が
 * 絞り込まれる（`focusAreaCode`）」「一覧で工事を選ぶ→関係する町丁目を地図上で強調する
 * （`onRecordAreaHighlight`）」の双方向連動を実現している。この改修に伴い、旧`BunkyoConstructionPanel`
 * （文京区9件の固定データ、地図の丸印と連動する一覧）は「工事を覗く」ページでの使用を廃止した
 * （すみれさんのご判断：「新方式に統合し、丸印は廃止」）。
 *
 * 【2026-08-23追記（41回目改修）】すみれさんの以下のご依頼に対応した。
 * - 「区で絞り込む」は、地図の区フィルター（construction/page.tsxの新しい`wardFilter`）と
 *   二重管理・表記ゆれにならないよう、この一覧内のチェックボックスは廃止し、ページ側から渡される
 *   単一選択の`wardFilter`prop（すべて／新宿区／豊島区／文京区）で絞り込むようにした。
 * - 「工事内容でしぼりこみ　事業者で絞り込みを畳み込む（別画面）」に対応し、この2つの絞り込みを
 *   `<details>`（開閉式）にまとめた。別ページ・別モーダルにはせず、同一画面内の開閉式にとどめている
 *   （実装コストと一覧との連続性を優先した解釈。異なる形が良ければ教えてください）。
 * - 「仕掛中　計画中　出の絞り込み」に対応し、状態フィルター（工事中／計画中／終了）を追加した。
 *   新しい分類データを作るのではなく、各レコードが実際に持つ`period`（開始・終了の年月）と
 *   現在日時を比較して機械的に求める（`deriveConstructionStatus`）。
 * - 一覧の各項目（常時見えている行）に、工事期間（開始～終了）を追加した。目的（purpose）は
 *   元データにある場合のみ表示する（無い工事も多いため、無いときは省く）。
 * - このCSVには工事1件ごとの個別URLが無いため、代わりに出典（東京都建設局のデータカタログページ）
 *   への実在するリンクを各項目に付けている。個別記事へのリンクではない点は出典欄にも明記している。
 */

const STATUS_OPTIONS = ["工事中", "計画中", "終了"] as const;
type ConstructionStatus = (typeof STATUS_OPTIONS)[number] | "不明";

/**
 * 工事の実施状況（工事中／計画中／終了）を、レコードが実際に持つ`period`（開始・終了の年月）と
 * 現在日時を比較して求める（41回目改修で新規追加）。新しい分類データを作るのではなく、既存の
 * period情報から導出するだけ。開始・終了どちらの年も分からない場合は「不明」とする
 * （架空の既定値〈すべて工事中とみなす、等〉にしない）。
 */
function deriveConstructionStatus(period: RawRoadworkRecord["period"], now: Date): ConstructionStatus {
  const nowComparable = now.getFullYear() * 12 + (now.getMonth() + 1);
  const startComparable = period.startYear ? period.startYear * 12 + (period.startMonth || 1) : null;
  const endComparable = period.endYear ? period.endYear * 12 + (period.endMonth || 12) : null;
  if (startComparable !== null && startComparable > nowComparable) return "計画中";
  if (endComparable !== null && endComparable < nowComparable) return "終了";
  if (startComparable !== null || endComparable !== null) return "工事中";
  return "不明";
}

const CATEGORY_LABELS: Record<RawRoadworkRecord["category"], string> = {
  road: "道路",
  sewer: "下水道",
  water: "水道",
  electric: "電気",
  telecom: "電話",
  gas: "ガス",
  rail: "鉄道",
  expressway: "高速道路",
  other: "その他",
};

function formatPeriod(p: RawRoadworkRecord["period"]): string {
  const start =
    p.startYear && p.startMonth ? `${p.startYear}年${p.startMonth}月` : p.startYear ? `${p.startYear}年` : "不明";
  const end =
    p.endYear && p.endMonth ? `${p.endYear}年${p.endMonth}月` : p.endYear ? `${p.endYear}年` : "不明";
  return `${start}～${end}`;
}

function formatWorkTimes(times: RawRoadworkRecord["workTimes"]): string {
  if (times.length === 0) return "記載なし";
  return times.map((t) => `${t.start || "?"}～${t.end || "?"}`).join("／");
}

interface Props {
  /**
   * 地図で選ばれている町丁目のarea_code（40回目改修で追加）。設定されている間、一覧はこの
   * area_codeを`relatedAreaCodes`に含む工事だけに絞り込まれる（区・工事内容・事業者の各フィルターとは
   * AND条件）。nullのときは町丁目による絞り込みを行わない。
   */
  focusAreaCode?: string | null;
  /** focusAreaCodeで絞り込み中のときに表示する町丁目名（例：「四谷二丁目」）。表示用のラベルのみ */
  focusAreaName?: string | null;
  /** 絞り込み中の見出しにある「絞り込みを解除」ボタンを押したときに呼ばれる */
  onClearAreaFocus?: () => void;
  /**
   * 一覧の工事項目を開閉したときに呼ばれる。開いたときはその工事の`relatedAreaCodes`
   * （0〜2件）を、閉じたとき・他の項目を開いたときは空配列を渡す。呼び出し側（construction/page.tsx）
   * はこれを使って、関係する町丁目の面を地図上でオレンジ色に強調する
   * （【操作】5・6：一覧の工事を選ぶと、関係するすべての町丁目の面を地図上で強調する）。
   */
  onRecordAreaHighlight?: (areaCodes: string[]) => void;
  /**
   * 区での絞り込み（41回目改修で追加）。地図直下の区フィルター（construction/page.tsxの
   * `wardFilter`）と同じ値をそのまま受け取る。"all"または未指定のときは絞り込みを行わない。
   * 従来この一覧が内部で持っていたチェックボックス式の区フィルターは廃止し、ページ側の単一選択に
   * 一本化した（地図と一覧で別々に区を選べてしまうと分かりにくいため）。
   */
  wardFilter?: string;
}

export default function RoadworkListPanel({
  focusAreaCode = null,
  focusAreaName = null,
  onClearAreaFocus,
  onRecordAreaHighlight,
  wardFilter = "all",
}: Props) {
  const allRecords = roadworkConstructions.records;
  const listWrapperRef = useRef<HTMLDivElement | null>(null);

  const workContentOptions = useMemo(() => {
    const set = new Set(allRecords.map((r) => r.workContent));
    return Array.from(set).sort();
  }, [allRecords]);

  const operatorOptions = useMemo(() => {
    const set = new Set(allRecords.map((r) => r.operator));
    return Array.from(set).sort();
  }, [allRecords]);

  const [workContentFilter, setWorkContentFilter] = useState<Set<string>>(new Set(workContentOptions));
  const [operatorFilter, setOperatorFilter] = useState<Set<string>>(new Set(operatorOptions));
  // 「不明」（開始・終了どちらの年も分からない工事）も既定では表示対象に含めておく。件数が0件の
  // 現在は影響しないが、将来データが更新されて該当件が出た場合に、絞り込みチップに気付かないまま
  // 一覧から静かに消えてしまう（サイレント欠落）のを避けるための保険。
  const [statusFilter, setStatusFilter] = useState<Set<string>>(new Set([...STATUS_OPTIONS, "不明"]));
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // 【2026-08-23追記（41回目改修）】現在日時は描画のたびに変わりうるが、この一覧の表示中に秒単位で
  // 状態が切り替わることはないため、レンダー毎に1回だけ求めて使い回す（毎レコードでnew Date()しない）。
  const now = useMemo(() => new Date(), []);
  const statusByRecordId = useMemo(() => {
    const map = new Map<string, ConstructionStatus>();
    allRecords.forEach((r) => map.set(r.id, deriveConstructionStatus(r.period, now)));
    return map;
  }, [allRecords, now]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    statusByRecordId.forEach((status) => (counts[status] = (counts[status] ?? 0) + 1));
    return counts;
  }, [statusByRecordId]);

  const workContentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allRecords.forEach((r) => (counts[r.workContent] = (counts[r.workContent] ?? 0) + 1));
    return counts;
  }, [allRecords]);

  const operatorCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allRecords.forEach((r) => (counts[r.operator] = (counts[r.operator] ?? 0) + 1));
    return counts;
  }, [allRecords]);

  const toggle = (set: Set<string>, setSet: (s: Set<string>) => void, key: string) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSet(next);
  };

  const filtered = allRecords.filter(
    (r) =>
      (wardFilter === "all" || r.relatedWards.includes(wardFilter)) &&
      workContentFilter.has(r.workContent) &&
      operatorFilter.has(r.operator) &&
      statusFilter.has(statusByRecordId.get(r.id) ?? "不明") &&
      (!focusAreaCode || r.relatedAreaCodes.includes(focusAreaCode))
  );

  /**
   * 【2026-08-23追記（40回目改修）】地図で町丁目を選ぶと（focusAreaCodeが変わると）、
   * この一覧が絞り込まれるが、一覧自体は地図の下にありスクロール位置によっては見えていないことが
   * あるため、絞り込み結果が見えるよう一覧の先頭へスクロールする。「一覧の工事を選ぶ→地図で確認する」
   * （focusPointId、BunkyoConstructionPanel由来のパターン）と対になる、逆方向の「地図で選ぶ→一覧で
   * 確認する」導線。
   */
  useEffect(() => {
    if (!focusAreaCode) return;
    listWrapperRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focusAreaCode]);

  return (
    <div className={styles.wrapper} ref={listWrapperRef}>
      {/* 実装条件10：画面上に固定で明記する見出し */}
      <h2 className={styles.pinnedHeading}>区部2026年6月～7月に公開された主な路上工事</h2>
      {focusAreaCode && (
        <div className={styles.areaFocusNotice}>
          <span>
            町丁目「{focusAreaName ?? "選択中の町丁目"}」を含む工事で絞り込み中（{filtered.length}件）
          </span>
          <button type="button" className={styles.areaFocusClearButton} onClick={() => onClearAreaFocus?.()}>
            絞り込みを解除
          </button>
        </div>
      )}
      <p className={styles.sourceNote}>
        出典：東京都建設局「23区内 都道の路上工事情報」（区部2026年6月～2026年7月公開分、公式CSV）。
        文京区・新宿区・豊島区のいずれかにまたがる工事{roadworkConstructions.matchedRowCount}件を掲載しています。
        このCSVには工事位置の緯度経度が含まれていないため、地図には表示していません。町丁目・道路名から、
        この一覧でお探しください。
      </p>

      <div className={styles.countRow}>
        全{allRecords.length}件中 表示中 {filtered.length}件
      </div>

      {/*
        【2026-08-23追記（41回目改修）】すみれさんのご依頼「地図下に　仕掛中　計画中　出の絞り込み」に
        対応。工事内容・事業者フィルターとは違い、常時見える形で地図のすぐ下に置く。
      */}
      <fieldset className={styles.filterGroup}>
        <legend className={styles.filterLegend}>状態で絞り込む</legend>
        <div className={styles.filterPills}>
          {[...STATUS_OPTIONS, ...(statusCounts["不明"] ? (["不明"] as const) : [])].map((s) => {
            const count = statusCounts[s] ?? 0;
            return (
              <label
                key={s}
                className={styles.filterPillLabel}
                data-checked={statusFilter.has(s)}
                aria-disabled={count === 0}
              >
                <input
                  type="checkbox"
                  checked={statusFilter.has(s)}
                  disabled={count === 0}
                  onChange={() => toggle(statusFilter, setStatusFilter, s)}
                />
                {s}（{count}）
              </label>
            );
          })}
        </div>
        <p className={styles.filterHintNote}>
          状態は、各工事の記載期間（開始・終了の年月）と本日の日付を比べて機械的に判定しています。
          {statusCounts["計画中"] === 0 && "現在、この一覧に「計画中」の工事は含まれていません。"}
        </p>
      </fieldset>

      {/*
        すみれさんのご依頼「工事内容でしぼりこみ　事業者で絞り込みを畳み込む（別画面）」に対応し、
        この2つの絞り込みを開閉式（details）にまとめた。別ページ・別モーダルにはせず、同一画面内の
        開閉式にとどめている（すぐ下の一覧との連続性を優先した解釈）。
      */}
      <details className={styles.moreFiltersDetails}>
        <summary className={styles.moreFiltersSummary}>工事内容・事業者でさらに絞り込む</summary>
        <fieldset className={styles.filterGroup}>
          <legend className={styles.filterLegend}>工事内容で絞り込む</legend>
          <div className={styles.filterPills}>
            {workContentOptions.map((c) => (
              <label key={c} className={styles.filterPillLabel} data-checked={workContentFilter.has(c)}>
                <input
                  type="checkbox"
                  checked={workContentFilter.has(c)}
                  onChange={() => toggle(workContentFilter, setWorkContentFilter, c)}
                />
                {c.replace("\n", "")}（{workContentCounts[c] ?? 0}）
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className={styles.filterGroup}>
          <legend className={styles.filterLegend}>事業者で絞り込む</legend>
          <div className={styles.filterPills}>
            {operatorOptions.map((op) => (
              <label key={op} className={styles.filterPillLabel} data-checked={operatorFilter.has(op)}>
                <input
                  type="checkbox"
                  checked={operatorFilter.has(op)}
                  onChange={() => toggle(operatorFilter, setOperatorFilter, op)}
                />
                {op}（{operatorCounts[op] ?? 0}）
              </label>
            ))}
          </div>
        </fieldset>
      </details>

      <h3 className={styles.listHeading}>工事一覧</h3>
      <ul className={styles.list} aria-label="路上工事一覧">
        {filtered.length === 0 ? (
          <li className={styles.emptyListItem}>絞り込み条件に一致する工事がありません。</li>
        ) : (
          filtered.map((r) => {
            const expanded = expandedId === r.id;
            return (
              <li key={r.id} className={styles.listItem}>
                <button
                  type="button"
                  className={styles.listItemHeader}
                  onClick={() => {
                    const next = expanded ? null : r.id;
                    setExpandedId(next);
                    onRecordAreaHighlight?.(next ? r.relatedAreaCodes : []);
                  }}
                  aria-expanded={expanded}
                >
                  <span className={styles.listItemTitle}>{r.roadName || "（道路名不明）"}</span>
                  <span className={styles.listItemBadge}>{CATEGORY_LABELS[r.category]}</span>
                  <span className={styles.listItemStatusBadge} data-status={statusByRecordId.get(r.id)}>
                    {statusByRecordId.get(r.id)}
                  </span>
                </button>
                <p className={styles.listItemMeta}>
                  {r.workContent.replace("\n", "")}・{r.operator}・{r.relatedWards.join("／")}
                </p>
                <p className={styles.listItemMeta}>
                  {r.startAddress}
                  {r.endAddress ? `～${r.endAddress}` : ""}
                </p>
                {/*
                  【2026-08-23追記（41回目改修）】すみれさんのご依頼「工事の一覧に　工事期間
                  （始まり-終わり）目的や詳細のリンク」に対応し、常時見える行に期間・目的（記載がある
                  場合のみ）・出典リンクを追加した。このCSVには工事1件ごとの個別URLが無いため、
                  リンク先は東京都建設局のデータカタログページ（出典そのもの）で全件共通になる
                  （個別記事へのリンクではないことをラベルで明示している）。
                */}
                <p className={styles.listItemMeta}>
                  期間：{formatPeriod(r.period)}
                  {r.purpose && `／目的：${r.purpose}`}
                </p>
                <a
                  href={roadworkConstructions.sourceDatasetPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.listItemSourceLink}
                >
                  出典データを見る（東京都建設局・個別工事のページではありません）
                  <span aria-hidden="true"> ↗</span>
                </a>
                {expanded && (
                  <div className={styles.listItemDetail}>
                    <dl className={styles.detailMeta}>
                      <div>
                        <dt>道路名</dt>
                        <dd>{r.roadName || "記載なし"}</dd>
                      </div>
                      {r.direction && (
                        <div>
                          <dt>方向</dt>
                          <dd>{r.direction}</dd>
                        </div>
                      )}
                      {r.purpose && (
                        <div>
                          <dt>工事目的</dt>
                          <dd>{r.purpose}</dd>
                        </div>
                      )}
                      <div>
                        <dt>期間</dt>
                        <dd>{formatPeriod(r.period)}</dd>
                      </div>
                      <div>
                        <dt>作業予定時間</dt>
                        <dd>{formatWorkTimes(r.workTimes)}</dd>
                      </div>
                      {r.laneRestriction && (
                        <div>
                          <dt>車線制限</dt>
                          <dd>{r.laneRestriction}（制限車線数／現車線数）</dd>
                        </div>
                      )}
                      <div>
                        <dt>事業者</dt>
                        <dd>{r.operator}</dd>
                      </div>
                    </dl>
                  </div>
                )}
              </li>
            );
          })
        )}
      </ul>
      <p className={styles.moreNote}>
        工事の正確な施工位置は、事業者が現地に掲示する情報や公式の図面もあわせてご確認ください。
      </p>
    </div>
  );
}
