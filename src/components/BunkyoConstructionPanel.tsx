"use client";

import { useMemo, useState } from "react";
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
 */

const STATUS_OPTIONS: { key: "active" | "preparation" | "completed" | "unknown"; label: string }[] = [
  { key: "active", label: "施工中" },
  { key: "preparation", label: "準備中" },
  { key: "completed", label: "完了" },
  { key: "unknown", label: "状態不明（期間表記が読み取れなかったもの）" },
];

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

export default function BunkyoConstructionPanel() {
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

  // 初期状態：施工中＋準備中（指示書6.1）。状態不明は指示書3の方針どおり初期は対象外だが、
  // 隠したままにはせず、明示的にONにすれば見られるようにする。
  const [statusFilter, setStatusFilter] = useState<Set<string>>(new Set(["active", "preparation"]));
  const [categoryFilter, setCategoryFilter] = useState<Set<string>>(
    new Set(CATEGORY_OPTIONS.map((c) => c.key))
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  const filtered = allRecords.filter(
    (r) => statusFilter.has(statusKeyOf(r.status)) && categoryFilter.has(r.category)
  );

  const mappableCount = bunkyoConstructions.mappable.length;
  const unmappableCount = bunkyoConstructions.unmappable.length;

  return (
    <div className={styles.wrapper}>
      <div className={styles.countRow}>
        地図表示 {mappableCount}件／一覧 {allRecords.length}件（うち表示中 {filtered.length}件）／位置未公開 {unmappableCount}件
      </div>

      {mappableCount === 0 && (
        <div className={styles.emptyMapNotice}>
          <p className={styles.emptyMapText}>
            文京区の工事情報は取得できていますが、地図表示に必要な位置データはまだ確認できていません。
            公式サイトの取得制限（403エラー）と、位置検索に使える公式GISソースが今回の環境からは
            応答しなかったことが理由です。位置データ（GeoJSON等）や工事予定箇所図をいただければ、
            地図表示を追加します。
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
            const expanded = expandedId === r.id;
            return (
              <li key={r.id} className={styles.listItem}>
                <button
                  type="button"
                  className={styles.listItemHeader}
                  onClick={() => setExpandedId(expanded ? null : r.id)}
                  aria-expanded={expanded}
                >
                  <span className={styles.listItemTitle}>{r.title}</span>
                  <span className={styles.listItemStatus} data-status={statusKeyOf(r.status)}>
                    {r.statusLabel ?? "状態不明"}
                  </span>
                </button>
                <p className={styles.listItemMeta}>
                  {r.categoryLabel}・{r.operatorLabel}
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
