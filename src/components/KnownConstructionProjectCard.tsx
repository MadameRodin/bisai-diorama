import type { RawConstructionProjectCrosswalk } from "@/data/rawTypes";
import styles from "./KnownConstructionProjectCard.module.css";

/**
 * 「工事を覗く」の「知りたかった工事」（2026-08-23、43回目改修で新規追加）。
 *
 * 経緯：路上工事CSV（`roadworkConstructions`、120件）には事業名・事業ID・契約番号が無いため、
 * どの行が環状第5の1号線（雑司ヶ谷Ⅱ期）の工事なのか一覧からは分からなかった。すみれさんご提供の
 * `construction_project_crosswalk_kanjo5_1.json`は、CSV中の該当2件（明治通り・目白通り、いずれも
 * 豊島区高田周辺）を、事業者・所在地・工事目的・期間の一致から公式事業資料と照合した結果。
 *
 * すみれさんのご指示（8項目）に対応する実装方針：
 * 1. 2件を同一契約工事と断定しない → 「まとめて紹介する」という書き方にとどめ、2件を別々の
 *    項目として個別に表示する（1件の工事であるかのように結合しない）。
 * 2. 「環状第5の1号線（雑司ヶ谷Ⅱ期）に関連する工事」とまとめる → `ui.card_title`をそのまま見出しに使う。
 * 3. 「公式事業資料と照合」バッジを表示する → `ui.eyebrow`をカード上部のバッジとして表示する。
 * 4. CSVに事業名・事業ID・契約番号がないため、個別工区との正式な紐付けは未確認であることを
 *    小さく明記する → `cross_reference_note`をカード下部に小さい文字で表示する。
 * 5. メインボタンは「この事業を知る」とし、`project_hub`へリンクする → `ui.primary_button_link_id`
 *    で`project.official_links`から解決し、実際の東京都建設局のページへ新しいタブで開く。
 * 6. 「いま何をつくっている？」「なぜ、この工事をする？」も表示する → `ui.secondary_button_link_ids`
 *    （`project_overview`・`project_why`）を同様に解決し、セカンダリボタンとして表示する。
 * 7. 東京都オープンデータカタログと一般的な道路工事情報ページは、詳細ボタンには使用せず、
 *    「データの出典」の折りたたみ内に置く → `ui.source_links`（`do_not_use_as_primary_detail_link`と
 *    同じURL）を、開閉式（`<details>`）の中だけに置く。
 * 8. JSONに書かれていない事実や工事位置を補完・推測しない → 表示するテキストはすべて
 *    `construction_project_crosswalk_kanjo5_1.json`の値をそのまま使う（road_name・住所・工事目的・
 *    期間・作業時間・照合根拠は`csv_matches`の値そのもの）。地図上への新しい位置表示は行わない
 *    （このカードは一覧の代わりに表示するのみで、地図のマーカー・強調表示は追加していない）。
 */

function formatCrosswalkPeriod(period: { from: string; to: string }): string {
  const fmt = (ym: string) => {
    const m = /^(\d{4})-(\d{2})$/.exec(ym);
    if (!m) return ym;
    return `${m[1]}年${Number(m[2])}月`;
  };
  return `${fmt(period.from)}～${fmt(period.to)}`;
}

export default function KnownConstructionProjectCard({
  crosswalk,
}: {
  crosswalk: RawConstructionProjectCrosswalk;
}) {
  const linkById = new Map(crosswalk.project.official_links.map((l) => [l.id, l]));
  const primaryLink = linkById.get(crosswalk.ui.primary_button_link_id);
  const secondaryLinks = crosswalk.ui.secondary_button_link_ids
    .map((id) => linkById.get(id))
    .filter((l): l is NonNullable<typeof l> => !!l);

  return (
    <section className={styles.card} aria-label={crosswalk.ui.card_title}>
      <span className={styles.eyebrow}>{crosswalk.ui.eyebrow}</span>
      <h3 className={styles.title}>{crosswalk.ui.card_title}</h3>
      <p className={styles.lead}>{crosswalk.ui.lead}</p>

      <div className={styles.buttonRow}>
        {primaryLink && (
          <a
            className={`${styles.primaryButton} tap-target`}
            href={primaryLink.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {primaryLink.label}
            <span aria-hidden="true"> ↗</span>
          </a>
        )}
        {secondaryLinks.map((l) => (
          <a
            key={l.id}
            className={`${styles.secondaryButton} tap-target`}
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {l.label}
            <span aria-hidden="true"> ↗</span>
          </a>
        ))}
      </div>

      <ul className={styles.matchList}>
        {crosswalk.csv_matches.map((m) => (
          <li key={m.match_id} className={styles.matchItem}>
            <div className={styles.matchHeader}>
              <p className={styles.matchRoad}>
                {m.road_name}（{m.from_address}～{m.to_address}）
              </p>
              <span className={styles.matchBadge}>{m.display_badge}</span>
            </div>
            <p className={styles.matchMeta}>
              {m.work_type}
              {m.work_purpose ? `（${m.work_purpose}）` : ""}　期間：{formatCrosswalkPeriod(m.period)}
              　規制：{m.restriction}　作業時間：{m.working_hours}
            </p>
            <p className={styles.matchReasons}>照合の根拠：{m.match_reasons.join("／")}</p>
          </li>
        ))}
      </ul>

      <p className={styles.disclosure}>{crosswalk.cross_reference_note}</p>

      <details className={styles.sourceDetails}>
        <summary className={styles.sourceSummary}>{crosswalk.ui.show_csv_source_under}</summary>
        <ul className={styles.sourceList}>
          {crosswalk.ui.source_links.map((l) => (
            <li key={l.url}>
              <a className={styles.sourceLink} href={l.url} target="_blank" rel="noopener noreferrer">
                {l.label}
                <span aria-hidden="true"> ↗</span>
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
