"use client";

import { useEffect, useMemo, useState } from "react";
import { bunkyoConstructions } from "@/data";
import type { RawBunkyoConstructionRecord } from "@/data/rawTypes";
import styles from "./BunkyoConstructionPanel.module.css";

/**
 * 「文京区で見渡す」モードの中身（2026-08-22、34回目改修で新規追加）。
 *
 * 経緯：すみれさんから、文京区の工事一覧を実際に地図へ描画してほしいという指示書
 * （`claudecode_construction_bunkyo_map_resend.md`）をいただいた。指示書に従い、文京区の公式サイト
 * （道路工事情報・年間道路工事等予定一覧表）から工事データを取得しようとしたが、今回のセッション
 * 環境からは対象ページがいずれも403エラーで取得できなかった。代わりに、同じ内容を扱う公式の別サイト
 * （都道の道路工事情報＝公益財団法人東京都道路整備保全公社、下水道工事情報＝東京都下水道局事業概要）
 * から、文京区（および文京区にまたがる区間）の工事9件を実際に取得できた。
 *
 * 一方、指示書が前提とする「工事ごとのGeometry（座標）」は、公式GISソース・国土地理院/OSMの住所検索API
 * のいずれからも今回の環境では取得できなかった（詳細は`data/bunkyo_constructions.json`のコメント参照）。
 * 指示書2.2「位置を確認できない工事は`unmappable`へ分け、地図には置かない」「8.1 Geometryが1件もない
 * 場合は黙って空の地図を出さず、理由を明記する」という設計に沿い、9件すべてを`unmappable`として扱い、
 * 地図には表示せず、この一覧パネルで実データを見せる構成にした。
 *
 * 状態（施工中／準備中／完了）は、下水道局側のページの期間表記（例：「工期：5月12月～8月12月」）が
 * 年度の読み取れない表記だったため、7件は指示書3「不明な状態を勝手に施工中へ入れない」に沿って
 * `status: null`（状態不明）にしている。道路工事情報側の2件は期間がYYYY年MM月の明確な形式だったため、
 * 現在日（2026-08-22）が期間内かどうかで施工中と判定した。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`8.3・8.5の指示に沿い、画面本文にあった
 * 「403エラー」「GeoJSON」「今回の環境からは応答しなかった」等の開発者向けの言葉を削除し、
 * 利用者向けの言い方に差し替えた（このファイルの経緯コメント自体は開発資料として残している）。
 * 件数表示（countRow）の「位置未公開」も「地図には未表示」に変更した。
 *
 * 【2026-08-22追記（36回目改修）】すみれさんから「地図にピンが出ていない」というご指摘を受け、
 * `claudecode_construction_page_open_data_v2.md`の位置精度taxonomy（§5.1）に沿って、9件すべてに
 * 町丁目代表点（`areaPoint`。デジタル庁アドレス・ベース・レジストリ由来、`geolonia/japanese-addresses`
 * 経由で取得。工事名からAIが座標を推測したものではない）を追加し、`mappable`へ移した。地図上には
 * 半透明の小さな丸（RouteMap.tsxのpointFeatures variant="area"）として表示し、確定・概算のピンとは
 * 見た目を変えて「工事そのものの位置ではなく、関係する町丁目の目安」であることを常に区別する。
 * `focusId`propは、地図の丸印を選んだときに対応する一覧項目を展開・スクロールするために追加した。
 *
 * 【2026-08-22追記（37回目改修）】すみれさんから「区分を文京区・新宿区・豊島区に変えてほしい」
 * 「表示形式を地図と一覧に、一覧で選んで地図で確認できるようにしてほしい」というご要望を受けた。
 * (1) 各工事の住所（`relatedWards`。JSONデータ側に追加）をもとに「区で絞り込む」フィルターを新設した
 *     （元指示書§6.3が定める「区：文京区／新宿区／豊島区」に相当）。すべての工事が文京区に紐づくため
 *     全チップ既定ON。台東区にまたがる工事もあるが、フィルターの対象は指示書どおり3区のみとした。
 * (2) 一覧の項目を選ぶと（展開の開閉とは別に）`onSelect`で呼び出し側へ通知し、地図側をその地点へ
 *     寄せる（`RouteMap.tsx`の`focusPointId`）ようにした。従来の「地図の丸印→一覧」（`focusId`）と
 *     あわせて、「一覧→地図」の両方向の対応ができる。
 */

const STATUS_OPTIONS: { key: "active" | "preparation" | "completed" | "unknown"; label: string }[] = [
  { key: "active", label: "施工中" },
  { key: "preparation", label: "準備中" },
  { key: "completed", label: "完了" },
  { key: "unknown", label: "状態不明（期間表記が読み取れなかったもの）" },
];

/** 区で絞り込むチップ（37回目改修で追加。元指示書§6.3に沿い、対象3区のみ） */
const WARD_OPTIONS = ["文京区", "新宿区", "豊島区"] as const;

const CATEGORY_OPTIONS: { key: RawBunkyoConstructionRecord["category"]; label: string }[] = [
  { key: "road", label: "道路" },
  { key: "sidewalk", label: "歩道" },
  { key: "barrier_free", label: "歩道・バリアフリー" },
  { key: "utility_pole", label: "無電柱化" },
  { key: "sewer", label: "下水道" },
  { key: "other", label: "その他" },
];

const BUNKYO_KOJI_PAGE_URL = "https://www.city.bunkyo.lg.jp/b035/p004779/index.html";

function statusKeyOf(status: RawBunkyoConstructionRecord["status"]): "active" | "preparation" | "completed" | "unknown" {
  return status ?? "unknown";
}

/** 地図の丸印の色（種類ごと。RouteMap.tsxのpointFeatures.colorと対応させる。36回目改修で追加） */
export const CATEGORY_MAP_COLORS: Partial<Record<RawBunkyoConstructionRecord["category"], string>> = {
  road: "#a6440c",
  sidewalk: "#a6440c",
  barrier_free: "#a6440c",
  sewer: "#6a3fa0",
  utility_pole: "#c97b16",
  other: "#2f8fb0",
};

export default function BunkyoConstructionPanel({
  focusId,
  onSelect,
}: {
  /** 地図で選んだ工事のid（36回目改修で追加）。変わるたびに一覧の対応項目を展開・スクロールする */
  focusId?: string | null;
  /** 【2026-08-22追記（37回目改修）】一覧の項目を選んだときに呼び出し側へ通知する（地図側の
   * 強調表示・寄せ表示に使う）。「一覧で選んで地図で確認する」導線のために追加した。 */
  onSelect?: (id: string) => void;
} = {}) {
  const allRecords = useMemo(
    () => [...bunkyoConstructions.mappable, ...bunkyoConstructions.unmappable],
    []
  );
  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<RawBunkyoConstructionRecord["category"], number>> = {};
    allRecords.forEach((r) => {
      counts[r.category] = (counts[r.category] ?? 0) + 1;
    });
    return counts;
  }, [allRecords]);
  const wardCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allRecords.forEach((r) => {
      r.relatedWards.forEach((w) => {
        counts[w] = (counts[w] ?? 0) + 1;
      });
    });
    return counts;
  }, [allRecords]);

  // 初期状態：施工中＋準備中（指示書6.1）。状態不明は指示書3の方針どおり初期は対象外だが、
  // 隠したままにはせず、明示的にONにすれば見られるようにする。
  const [statusFilter, setStatusFilter] = useState<Set<string>>(new Set(["active", "preparation"]));
  const [categoryFilter, setCategoryFilter] = useState<Set<string>>(
    new Set(CATEGORY_OPTIONS.map((c) => c.key))
  );
  // 【2026-08-22追記（37回目改修）】区の絞り込み。現時点ではすべての工事が文京区に紐づくため、
  // 既定は3区すべてON（全件表示）。
  const [wardFilter, setWardFilter] = useState<Set<string>>(new Set(WARD_OPTIONS));
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // 【2026-08-22追記（36回目改修）】地図の丸印を選ぶと、対応する一覧項目を自動的に展開する。
  // useEffect内でのsetState（cascading render警告）を避けるため、Reactが推奨する「レンダー中に
  // propの変化を検知してstateを更新する」パターン（前回のfocusIdをstateとして持ち、変化を比較）を使う。
  // スクロール自体（DOM操作、副作用）は下のuseEffectで行う。
  const [prevFocusId, setPrevFocusId] = useState(focusId ?? null);
  if ((focusId ?? null) !== prevFocusId) {
    setPrevFocusId(focusId ?? null);
    if (focusId) setExpandedId(focusId);
  }

  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(`bunkyo-item-${focusId}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusId]);

  const toggleStatus = (key: string) => {
    setStatusFilter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleCategory = (key: string) => {
    setCategoryFilter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleWard = (key: string) => {
    setWardFilter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const filtered = allRecords.filter(
    (r) =>
      statusFilter.has(statusKeyOf(r.status)) &&
      categoryFilter.has(r.category) &&
      r.relatedWards.some((w) => wardFilter.has(w))
  );

  const mappableCount = bunkyoConstructions.mappable.length;
  const unmappableCount = bunkyoConstructions.unmappable.length;

  return (
    <div className={styles.wrapper}>
      <div className={styles.countRow}>
        地図の目安の丸印 {mappableCount}件／一覧 {allRecords.length}件（うち表示中 {filtered.length}件）
        {unmappableCount > 0 ? `／地図には未表示 ${unmappableCount}件` : ""}
      </div>

      {mappableCount > 0 && (
        <p className={styles.mapLegendNote}>
          地図の半透明の丸印は、工事の住所に含まれる町丁目の代表点です。工事そのものの正確な位置を
          示すものではありません。選ぶと、下の一覧の該当する工事が開きます。
        </p>
      )}

      {mappableCount === 0 && (
        <div className={styles.emptyMapNotice}>
          <p className={styles.emptyMapText}>
            文京区の工事情報は一覧でご確認いただけますが、地図に示せる位置はまだ確認できていません。
            工事の予定箇所を示す公式の図面で、あわせてご確認ください。
          </p>
          <a
            href={BUNKYO_KOJI_PAGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.emptyMapLink} tap-target`}
          >
            公式の工事予定箇所図を確認する
            <span aria-hidden="true"> ↗</span>
          </a>
        </div>
      )}

      <fieldset className={styles.filterGroup}>
        <legend className={styles.filterLegend}>区で絞り込む</legend>
        <div className={styles.filterPills}>
          {WARD_OPTIONS.map((w) => {
            const count = wardCounts[w] ?? 0;
            return (
              <label
                key={w}
                className={styles.filterPillLabel}
                data-checked={wardFilter.has(w)}
                aria-disabled={count === 0}
              >
                <input
                  type="checkbox"
                  checked={wardFilter.has(w)}
                  disabled={count === 0}
                  onChange={() => toggleWard(w)}
                />
                {w}（{count}）
              </label>
            );
          })}
        </div>
        <p className={styles.filterHintNote}>
          複数の区にまたがる工事は、関係するすべての区に表示されます。
        </p>
      </fieldset>

      <fieldset className={styles.filterGroup}>
        <legend className={styles.filterLegend}>状態で絞り込む</legend>
        <div className={styles.filterPills}>
          {STATUS_OPTIONS.map((s) => (
            <label key={s.key} className={styles.filterPillLabel} data-checked={statusFilter.has(s.key)}>
              <input
                type="checkbox"
                checked={statusFilter.has(s.key)}
                onChange={() => toggleStatus(s.key)}
              />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className={styles.filterGroup}>
        <legend className={styles.filterLegend}>種類で絞り込む</legend>
        <div className={styles.filterPills}>
          {CATEGORY_OPTIONS.map((c) => {
            const count = categoryCounts[c.key] ?? 0;
            return (
              <label
                key={c.key}
                className={styles.filterPillLabel}
                data-checked={categoryFilter.has(c.key)}
                aria-disabled={count === 0}
              >
                <input
                  type="checkbox"
                  checked={categoryFilter.has(c.key)}
                  disabled={count === 0}
                  onChange={() => toggleCategory(c.key)}
                />
                {c.label}（{count}）
              </label>
            );
          })}
        </div>
      </fieldset>

      <ul className={styles.list} aria-label="文京区の工事一覧">
        {filtered.length === 0 ? (
          <li className={styles.emptyListItem}>絞り込み条件に一致する工事がありません。</li>
        ) : (
          filtered.map((r) => {
            const focused = focusId === r.id;
            const expanded = expandedId === r.id || focused;
            return (
              <li
                key={r.id}
                id={`bunkyo-item-${r.id}`}
                className={styles.listItem}
                data-focused={focused}
              >
                <button
                  type="button"
                  className={styles.listItemHeader}
                  onClick={() => {
                    setExpandedId(expanded ? null : r.id);
                    // 【2026-08-22追記（37回目改修）】展開のON/OFFに関わらず、選んだ工事の場所を
                    // 常に地図側へ伝える（「一覧で選んで地図で確認する」導線）。
                    onSelect?.(r.id);
                  }}
                  aria-expanded={expanded}
                >
                  <span className={styles.listItemTitle}>{r.title}</span>
                  <span className={styles.listItemStatus} data-status={statusKeyOf(r.status)}>
                    {r.statusLabel ?? "状態不明"}
                  </span>
                </button>
                <p className={styles.listItemMeta}>
                  {r.categoryLabel}・{r.operatorLabel}・{r.relatedWards.join("／")}
                </p>
                <p className={styles.listItemMeta}>{r.locationText}</p>
                {expanded && (
                  <div className={styles.listItemDetail}>
                    <dl className={styles.detailMeta}>
                      <div>
                        <dt>期間</dt>
                        <dd>{r.rawStatus}</dd>
                      </div>
                      {r.purpose && (
                        <div>
                          <dt>工事内容</dt>
                          <dd>{r.purpose}</dd>
                        </div>
                      )}
                      <div>
                        <dt>位置精度</dt>
                        <dd>{r.geometryNote}</dd>
                      </div>
                      <div>
                        <dt>出典</dt>
                        <dd>{r.sourceTitle}（確認日：{r.verifiedAt}）</dd>
                      </div>
                    </dl>
                    <a
                      href={r.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${styles.sourceLink} tap-target`}
                    >
                      公式情報を確認する
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  </div>
                )}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
