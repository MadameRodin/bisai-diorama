"use client";

import { useState } from "react";
import { riverInformation, tokyoRiversMvp, waterFacilitiesMvp } from "@/data";
import type { WaterFacilityFeature } from "@/data/rawTypes";
import styles from "./RiverInfoPanel.module.css";

type SectionKey = "flow" | "protect" | "change";

const SECTION_LABELS: { key: SectionKey; label: string }[] = [
  { key: "flow", label: "流れ" },
  { key: "protect", label: "守る" },
  { key: "change", label: "変化" },
];

/**
 * 「水を学ぶ」ページで、選んだ川（selectedRiverId）の詳細を表示するパネル
 * （2026-08-23、39回目改修で新規追加）。river_information.jsonの「流れ／守る／変化」3項目と、
 * water_facilities_mvp.jsonの関連施設カードを表示する。旧WaterLearningPanel（3モード×9トピックの
 * 手組みコンテンツ）はこのページでは使わなくなったが、ファイル自体は削除していない。
 *
 * 表示しない情報：
 * - flow_direction_verifiedがtrueの区間でも、流向矢印はどの区間でも描かない（実装条件5・
 *   「座標順だけから推測しない」を最も安全に満たすため、矢印そのものを出さない設計にした）。
 * - geometryがnullの施設（water_facilities_mvp.json）の地図上の位置は、ここでも一切示さない。
 *   「地図には表示していません」という文言をこのパネル側でも明記する。
 */
export default function RiverInfoPanel({ riverId }: { riverId: string }) {
  const [activeSection, setActiveSection] = useState<SectionKey>("flow");

  const river = riverInformation.rivers.find((r) => r.river_id === riverId);
  if (!river) return null;

  // 地図の線（tokyo_rivers_mvp.json）側の出典・精度情報。同じriver_idの複数セグメントは
  // すべて同じsource_title/source_url/data_vintage/geometry_accuracyを持つため、最初の1件を代表として使う。
  const lineFeature = tokyoRiversMvp.features.find((f) => f.properties.river_id === riverId);
  const isConceptual = !!lineFeature && lineFeature.properties.geometry_accuracy.includes("概念");

  const facilitiesFor = (ids: string[] | undefined): WaterFacilityFeature[] =>
    (ids ?? [])
      .map((id) => waterFacilitiesMvp.features.find((f) => f.id === id))
      .filter((f): f is WaterFacilityFeature => !!f);

  return (
    <section className={styles.panel} aria-label={`${river.name}の詳細`}>
      <h2 className={styles.title}>{river.name}</h2>

      <div className={styles.tabControls} role="tablist" aria-label="表示する項目">
        {SECTION_LABELS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeSection === key}
            className={`${styles.tabButton} ${activeSection === key ? styles.tabButtonActive : ""}`}
            onClick={() => setActiveSection(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {activeSection === "flow" && (
        <div className={styles.sectionCard}>
          {isConceptual && <span className={styles.conceptBadge}>概念表示</span>}
          <p className={styles.sectionBody}>{river.flow.summary}</p>
          <dl className={styles.metaList}>
            {river.flow.upstream && (
              <div>
                <dt>水源</dt>
                <dd>{river.flow.upstream}</dd>
              </div>
            )}
            {river.flow.downstream && (
              <div>
                <dt>合流先</dt>
                <dd>{river.flow.downstream}</dd>
              </div>
            )}
            {river.flow.joins && river.flow.joins.length > 0 && (
              <div className={styles.metaSpan}>
                <dt>合流する川</dt>
                <dd>{river.flow.joins.join("・")}</dd>
              </div>
            )}
            {river.flow.branches && river.flow.branches.length > 0 && (
              <div className={styles.metaSpan}>
                <dt>分派する川</dt>
                <dd>{river.flow.branches.join("・")}</dd>
              </div>
            )}
          </dl>
          {river.flow.source_url && (
            <p className={styles.sourceLine}>
              出典：
              <a className={styles.sourceLink} href={river.flow.source_url} target="_blank" rel="noopener noreferrer">
                東京都建設局
              </a>
            </p>
          )}
          {lineFeature && (
            <p className={styles.sourceLine}>
              地図の線の出典：{lineFeature.properties.source_title}（{lineFeature.properties.data_vintage}年時点、
              {lineFeature.properties.geometry_accuracy}）｜
              <a
                className={styles.sourceLink}
                href={lineFeature.properties.source_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                データ配布ページ
              </a>
              。{lineFeature.properties.warning}
            </p>
          )}
          <p className={styles.usageNote}>{tokyoRiversMvp.metadata.usage_note}</p>
        </div>
      )}

      {activeSection === "protect" && (
        <div className={styles.sectionCard}>
          <p className={styles.sectionBody}>{river.protect.summary}</p>
          {river.protect.source_url && (
            <p className={styles.sourceLine}>
              出典：
              <a
                className={styles.sourceLink}
                href={river.protect.source_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                東京都建設局
              </a>
            </p>
          )}
          <div className={styles.facilityList}>
            {facilitiesFor(river.protect.related_facility_ids).map((facility) => (
              <FacilityCard key={facility.id} facility={facility} />
            ))}
          </div>
        </div>
      )}

      {activeSection === "change" && (
        <div className={styles.sectionCard}>
          {river.change.prompt && <p className={styles.promptQuestion}>{river.change.prompt}</p>}
          {river.change.answer && <p className={styles.sectionBody}>{river.change.answer}</p>}
          {river.change.note && <p className={styles.sourceLine}>{river.change.note}</p>}
        </div>
      )}

      <div className={styles.globalNotes}>
        {riverInformation.global_notes.map((note) => (
          <span key={note}>・{note}</span>
        ))}
      </div>
    </section>
  );
}

function FacilityCard({ facility }: { facility: WaterFacilityFeature }) {
  const vf = facility.properties.verified_facts;
  const onMap = facility.geometry !== null;
  return (
    <div className={styles.facilityCard}>
      <p className={styles.facilityName}>{facility.properties.name}</p>
      {vf && (
        <dl className={styles.facilityFacts}>
          {vf.location_text && (
            <div>
              <dt>位置</dt>
              <dd>{vf.location_text}</dd>
            </div>
          )}
          {vf.section_text && (
            <div>
              <dt>区間</dt>
              <dd>{vf.section_text}</dd>
            </div>
          )}
          {typeof vf.length_m === "number" && (
            <div>
              <dt>延長</dt>
              <dd>約{vf.length_m.toLocaleString()}m</dd>
            </div>
          )}
          {vf.completed_fiscal_year && (
            <div>
              <dt>完成</dt>
              <dd>{vf.completed_fiscal_year}</dd>
            </div>
          )}
          {typeof vf.storage_capacity_m3 === "number" && (
            <div>
              <dt>貯留容量</dt>
              <dd>約{vf.storage_capacity_m3.toLocaleString()}m³</dd>
            </div>
          )}
          {vf.function && (
            <div className={styles.metaSpan}>
              <dt>役割</dt>
              <dd>{vf.function}</dd>
            </div>
          )}
        </dl>
      )}
      <p className={`${styles.facilityMapStatus} ${onMap ? styles.facilityMapStatusOnMap : styles.facilityMapStatusNotOnMap}`}>
        {onMap
          ? "地図上に地点として表示しています。"
          : "地図には表示していません（正確な地下の経路・位置を示す公開資料が確認できていないため）。"}
      </p>
      <p className={styles.sourceLine}>
        出典：{facility.properties.source_authority}（確認日：{facility.properties.verified_at}）
      </p>
      <p className={styles.facilityWarning}>{facility.properties.warning}</p>
      <a className={styles.officialLink} href={facility.properties.source_url} target="_blank" rel="noopener noreferrer">
        公式資料を確認する ↗
      </a>
    </div>
  );
}
