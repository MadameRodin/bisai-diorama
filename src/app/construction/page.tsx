"use client";

import { useMemo, useState } from "react";
import type { LngLatBoundsLike } from "maplibre-gl";
import RouteMap from "@/components/RouteMap";
import MapPeepholeOverlay from "@/components/MapPeepholeOverlay";
import ConstructionDetailPanel from "@/components/ConstructionDetailPanel";
import BunkyoConstructionPanel from "@/components/BunkyoConstructionPanel";
import MoshiCard from "@/components/MoshiCard";
import StatusBadge, { type InfoStatus } from "@/components/StatusBadge";
import SiteFooter from "@/components/SiteFooter";
import { stationLayerStructure, findKanjo51ConstructionAreaPolygon } from "@/data";
import { NEUTRAL_MAP_LAYER_STATE } from "@/components/MapLayerToggle";
import styles from "./page.module.css";

/**
 * 「工事を覗く」ページ（トップダウン方針§6）。
 *
 * 指示書が求める「現在施工中／発注済み・着工予定／計画段階を色・線種・ラベルで区別する地図」は、
 * この時点では元データ（工事の種類・事業者・状態・期間を個別に持つ構造化データ）を持っていないため、
 * 架空の図形・期間を作らずに「未実装」と明示する。現時点で確認できているのは、既存の
 * 「駅の階層図」データに記録済みの4駅分の工事情報と、環状第5の1号線・雑司が谷周辺サンプルのみ。
 * 絞り込みカテゴリはUIの受け皿のみ用意し、実際の分類・地図表示は元データが揃ってから接続する。
 *
 * （中略：11〜27回目改修の経緯は`/notes`・開発ログ参照）
 *
 * 【2026-08-22追記（31回目改修）】すみれさんから坂・駅・工事・水の4ページを比較したフィードバックが
 * あり、このページは「地図前の説明が長すぎる／絞り込みの直後に地図が来ない」と指摘された。
 * 共通レイアウト方針（タイトル→短い導入→選択操作→地図→選択対象の概要→ページ固有体験→
 * 「もし、ここで」→出典）に沿って構成を組み替えた。
 * - 導入文をすみれさんの指定文面に差し替え、絞り込みの直後（説明を挟まず）に地図を表示するようにした。
 * - 絞り込みは、すみれさんのご指定どおり「状態（工事中／計画中）」と「種類（道路／水道／下水道／交通）」
 *   の2段に整理した。分類のもとになるデータはまだ無く、選んでも絞り込みが機能しない点は変わらない
 *   （架空の絞り込み結果を見せないため、従来どおりaria-disabled＋注記のままにしている）。旧
 *   FILTER_CATEGORIESにあった「都電・鉄道」「河川・治水」「その他公共施設」は、すみれさんが
 *   指定した4種類（道路／水道／下水道／交通）に含まれないため、今回いったん外した
 *   （データが整い次第、必要であれば再検討）。
 * - 地図の直下に「地図で選んだ工事」の概要カードを新設した。地図でマーカー・範囲を選ぶと、
 *   工事名・事業主体・状態・期間・情報取得元（ConstructionDetailPanelが持つ実データを要約したもの。
 *   新しい事実は作っていない）が並び、「詳しく覗く」から従来どおりの覗き窓（ConstructionDetailPanel）を
 *   開ける。この概要は、覗き窓を閉じたあとも選択状態が残るようにした（従来はselectedPointIdを
 *   覗き窓の開閉と共有していたため、閉じると概要も消えていた。今回、地図の選択状態を覗き窓の開閉
 *   〔selectedPointId〕と概要表示〔summaryPointId〕の2つに分け、後者は選び直すまで保持する）。
 * - 従来「今、確認できている工事情報」の見出し直後にあった長い説明文は、地図の直後の概要カードの
 *   下（ページ固有体験のセクション）へ移した。文章の内容自体は変更していない。
 * - ページ末尾のQuestionList（5つの問い）は、共通の「もし、ここで」カード（MoshiCard、すみれさんの
 *   指定タイトル「もし、いつもの通路が工事中だったら」）に畳み込んだ。問いの文言は既存の5問を
 *   再構成したもので、新規にでっち上げてはいない。
 *
 * 【2026-08-22追記（34回目改修）】すみれさんから、次の3件のご依頼があった。
 * (1) 「地下鉄や駅の出入り口が残っているから消して」→ 駅の階層図バッジを非表示にした
 *     （`stationBadgeFilter="none"`。詳細は本ログ§2026-08-22（34回目）参照）。
 * (2) 「文京区の工事の地図を追加したい」→ 詳細な実装指示書（`claudecode_construction_bunkyo_map_resend.md`）
 *     に沿い、「文京区で見渡す｜知りたかった工事」のサンプル切替（`constructionMode`）を新設した。
 *     文京区の工事データは公式サイトから9件取得できたが、位置（Geometry）を確認できる公式GISソースは
 *     今回の環境からは取得できなかったため、地図には表示せず、`BunkyoConstructionPanel`（新規）の
 *     一覧・絞り込みとして実装した。詳細は`src/data/bunkyo_constructions.json`のコメントと
 *     本ログ§2026-08-22（34回目）を参照。
 * 既存の環状第5の1号線モード（今回「知りたかった工事」に改称）の構成・データは変更していない。
 */

const STATUS_FILTERS = ["工事中", "計画中"];
const CATEGORY_FILTERS = ["道路", "水道", "下水道", "交通"];

/** 環状第5の1号線・雑司が谷周辺の地図マーカー（代表地点。2026-08-21追加）。
 * 座標が公式データから確定できた2点のみを掲載し、「グリーン大通り側」は掲載しない。 */
const CONSTRUCTION_POINT_FEATURES: {
  id: string;
  longitude: number;
  latitude: number;
  label: string;
  variant: "confirmed" | "estimated";
}[] = [
  {
    id: "takada",
    longitude: 139.709906,
    latitude: 35.715894,
    label: "環状第5の1号線｜学習院下交差点側",
    variant: "estimated",
  },
  {
    id: "zoshigaya",
    longitude: 139.71296,
    latitude: 35.72057,
    label: "雑司が谷駅／鬼子母神前停留場",
    variant: "confirmed",
  },
];

// 【2026-08-22追記（34回目改修）】以前はここで工事情報つきの駅を抽出し、地図上に駅の階層図バッジとして
// 表示していたが、すみれさんのご指摘により駅バッジ自体を非表示にしたため未使用。文京区モードの実データが
// 揃ったため、駅バッジ経由の簡易な工事情報提示は今回で終了した。

/**
 * 環状第5の1号線・雑司が谷の工事中概略範囲（2026-08-21、27回目改修で追加）。
 * すみれさんが提供したGeoJSON（`kanjo5_1_approx_construction_area.json`）のPolygon Featureを
 * `RouteMap`の`constructionAreas`prop用に変換する。MultiPoint（作成用の手動確認点）はここでは
 * 使用しない（ご指示どおり通常画面では表示しない）。
 */
const kanjo51Polygon = findKanjo51ConstructionAreaPolygon();
const CONSTRUCTION_AREA_FEATURES = kanjo51Polygon
  ? [
      {
        id: kanjo51Polygon.id,
        displayLabel: kanjo51Polygon.properties.displayLabel,
        ring: kanjo51Polygon.geometry.coordinates[0],
        fillColor: kanjo51Polygon.properties.fillColor,
        fillOpacity: kanjo51Polygon.properties.fillOpacity,
        lineColor: kanjo51Polygon.properties.lineColor,
      },
    ]
  : [];
if (!kanjo51Polygon) {
  // データの読み込み自体に失敗した場合のみ通る想定の防御コード（架空の範囲を表示しないための保険）
  console.error("[ConstructionPage] 環状第5の1号線の工事中概略範囲ポリゴンが見つかりません");
}

/**
 * 地図直下の「地図で選んだ工事」概要カード用データ（31回目改修で新規追加）。
 * ConstructionDetailPanel.tsxがすでに持っている実データ（環状第5の1号線〈雑司が谷〉、東京都建設局・
 * 道路、事業中、東京都の事業資料リンク）をそのまま要約したもので、新しい事実は作っていない。
 * 対象は現状この1事業のみのため、選ばれた地点に関わらず内容は共通（見出しだけ地点ラベルに変わる）。
 */
const KANJO51_SUMMARY = {
  projectName: "環状第5の1号線〈雑司が谷〉",
  operator: "東京都建設局・道路",
  status: "事業中",
  period: "最新の期間は東京都の事業告示一覧で確認",
  sourceLabel: "東京都の事業資料を見る",
  sourceUrl: "https://www.kensetsu.metro.tokyo.lg.jp/jimusho/yonken/koji1",
};

const DETAIL_FIELDS: { label: string; status: InfoStatus }[] = [
  { label: "工事・事業名", status: "checking" },
  { label: "何のための工事か", status: "checking" },
  { label: "事業主体", status: "checking" },
  { label: "現在の状態（施工中／着工予定／計画段階）", status: "not_yet" },
  { label: "工事または計画の期間", status: "checking" },
  { label: "街や防災にどのような役割があるか", status: "not_yet" },
  { label: "出典", status: "confirmed" },
  { label: "公式サイトへのリンク", status: "not_yet" },
  { label: "情報確認日", status: "confirmed" },
];

/** サンプル切替（34回目改修で追加）。初期選択は指示書どおり「文京区で見渡す」 */
type ConstructionMode = "bunkyo" | "kanjo51";

export default function ConstructionPage() {
  const [constructionMode, setConstructionMode] = useState<ConstructionMode>("bunkyo");
  // selectedPointId：覗き窓（モーダル）の開閉そのものを管理する状態。
  // summaryPointId：地図直下の「地図で選んだ工事」概要カードの表示を管理する状態。
  // 【2026-08-22変更（31回目改修）】以前はこの2つを1つの状態（selectedPointId）で兼用していたため、
  // 覗き窓を閉じると地図直下の情報も一緒に消え、すみれさんのご指摘「地図だけでページが終わらない
  // ようにする」を満たせなかった。選ぶたびに両方を更新し、覗き窓を閉じるときはselectedPointIdだけ
  // nullに戻すことで、概要カードは選び直すまで残るようにした。
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [summaryPointId, setSummaryPointId] = useState<string | null>(null);
  const selectedFeature = CONSTRUCTION_POINT_FEATURES.find((p) => p.id === selectedPointId);
  const summaryFeature = CONSTRUCTION_POINT_FEATURES.find((p) => p.id === summaryPointId);

  const handleSelectFeature = (id: string) => {
    setSelectedPointId(id);
    setSummaryPointId(id);
  };

  const focusBounds: LngLatBoundsLike = useMemo(() => {
    const lats: number[] = [];
    const lngs: number[] = [];
    for (const s of stationLayerStructure.stations) {
      if (s.latitude !== null && s.longitude !== null) {
        lats.push(s.latitude);
        lngs.push(s.longitude);
      }
    }
    // 環状第5の1号線の代表地点（学習院下交差点側／雑司が谷）も表示範囲に含める
    for (const p of CONSTRUCTION_POINT_FEATURES) {
      lats.push(p.latitude);
      lngs.push(p.longitude);
    }
    // 工事中概略範囲のポリゴンの頂点も表示範囲に含める（27回目改修で追加）
    for (const area of CONSTRUCTION_AREA_FEATURES) {
      for (const [lng, lat] of area.ring) {
        lats.push(lat);
        lngs.push(lng);
      }
    }
    if (lats.length === 0) {
      return [
        [139.68, 35.68],
        [139.76, 35.74],
      ];
    }
    const padLat = 0.01;
    const padLng = 0.01;
    return [
      [Math.min(...lngs) - padLng, Math.min(...lats) - padLat],
      [Math.max(...lngs) + padLng, Math.max(...lats) + padLat],
    ];
  }, []);

  return (
    <div className={styles.page}>
      <main>
        <header className={styles.intro}>
          <h1 className={styles.pageTitle}>工事を覗く</h1>
          <p className={styles.pageLead}>
            東京で今行われている工事と、これからの計画を地図で覗きます。工事の期間だけでなく、
            街の何を守る工事なのかを確かめます。
          </p>
        </header>

        {/*
          【2026-08-22追記（34回目改修）】サンプル切替（指示書§4.2）。地上/地下の切替（水を学ぶページ、
          同じ34回目改修）と同じ「選択中＝濃い緑背景＋白文字、未選択＝白背景＋薄い枠」を踏襲。
        */}
        <div className={styles.modeToggle} role="group" aria-label="表示するサンプルを切り替える">
          <button
            type="button"
            className={styles.modeButton}
            aria-pressed={constructionMode === "bunkyo"}
            onClick={() => setConstructionMode("bunkyo")}
          >
            文京区で見渡す
          </button>
          <button
            type="button"
            className={styles.modeButton}
            aria-pressed={constructionMode === "kanjo51"}
            onClick={() => setConstructionMode("kanjo51")}
          >
            知りたかった工事
          </button>
        </div>

        {constructionMode === "kanjo51" && (
          <section className={styles.filterSection} aria-label="絞り込み">
            <h2 className={styles.blockHeading}>絞り込み</h2>
            <div className={styles.filterGroup}>
              <p className={styles.filterGroupLabel}>状態で絞り込む</p>
              <div className={styles.filterPills}>
                {STATUS_FILTERS.map((c) => (
                  <span key={c} className={styles.filterPill} aria-disabled="true">
                    {c}
                  </span>
                ))}
              </div>
            </div>
            <div className={styles.filterGroup}>
              <p className={styles.filterGroupLabel}>種類で絞り込む</p>
              <div className={styles.filterChips}>
                {CATEGORY_FILTERS.map((c) => (
                  <span key={c} className={styles.filterChip} aria-disabled="true">
                    {c}
                  </span>
                ))}
              </div>
            </div>
            <p className={styles.sectionLead}>
              分類のもとになるデータがまだ整っていないため、現時点では絞り込みは機能しません（受け皿のみ）。
            </p>
          </section>
        )}

        <section
          className={styles.mapSection}
          aria-label={constructionMode === "bunkyo" ? "文京区の工事地図" : "工事情報が確認できている地図"}
        >
          <p className={styles.mapCaption}>
            {constructionMode === "bunkyo"
              ? "文京区の工事情報は下の一覧で確認できます（地図表示は準備中です）。"
              : "橙色のバッジ・丸いピン・オレンジの範囲を選ぶと、下に工事の概要が開きます。"}
          </p>
          <RouteMap
            route={null}
            currentPosition={null}
            bearingDeg={0}
            focusBounds={focusBounds}
            mapTitle={
              constructionMode === "bunkyo"
                ? "文京区周辺の地図（工事の位置データは未取得のためマーカーなし）"
                : "工事情報が確認できている駅と、環状第5の1号線の代表地点・概略範囲"
            }
            highlightLine="all"
            mapLayers={NEUTRAL_MAP_LAYER_STATE}
            showRailLines={false}
            // 【2026-08-22追記（34回目改修）】すみれさんのご指摘「地下鉄や駅の出入り口が残っているから
            // 消して」に対応し、駅の階層図バッジ（工事情報つきの4駅にオレンジ角丸四角バッジを出す仕組み）
            // を非表示にした。もともと文京区の実データが揃うまでの仮の導線だったため、今回の文京区モード
            // 実装（§2026-08-22（34回目）参照）で正式な工事マーカーに置き換わった。
            stationBadgeFilter="none"
            pointFeatures={constructionMode === "kanjo51" ? CONSTRUCTION_POINT_FEATURES : []}
            onPointFeatureSelect={constructionMode === "kanjo51" ? handleSelectFeature : undefined}
            constructionAreas={constructionMode === "kanjo51" ? CONSTRUCTION_AREA_FEATURES : []}
            onConstructionAreaSelect={constructionMode === "kanjo51" ? handleSelectFeature : undefined}
          />
        </section>

        {constructionMode === "bunkyo" && <BunkyoConstructionPanel />}

        {constructionMode === "kanjo51" && (
          <section className={styles.summarySection} aria-label="地図で選んだ工事">
            <h2 className={styles.blockHeading}>地図で選んだ工事</h2>
            {!summaryPointId ? (
              <p className={styles.summaryEmpty}>
                地図の橙色バッジ・丸いピン・オレンジの範囲を選ぶと、ここに工事の概要が表示されます。
              </p>
            ) : (
              <div className={styles.summaryCard}>
                <h3 className={styles.summaryName}>
                  {summaryFeature?.label ?? KANJO51_SUMMARY.projectName}
                </h3>
                <dl className={styles.summaryFacts}>
                  <div>
                    <dt>何の工事か</dt>
                    <dd>
                      {KANJO51_SUMMARY.projectName}（{KANJO51_SUMMARY.operator}）
                    </dd>
                  </div>
                  <div>
                    <dt>現在の状態</dt>
                    <dd>{KANJO51_SUMMARY.status}</dd>
                  </div>
                  <div>
                    <dt>期間</dt>
                    <dd>{KANJO51_SUMMARY.period}</dd>
                  </div>
                  <div>
                    <dt>情報取得元</dt>
                    <dd>
                      <a
                        href={KANJO51_SUMMARY.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.summaryLink}
                      >
                        {KANJO51_SUMMARY.sourceLabel}
                        <span aria-hidden="true"> ↗</span>
                      </a>
                    </dd>
                  </div>
                </dl>
                <button
                  type="button"
                  className={`${styles.summaryOpenButton} tap-target`}
                  onClick={() => setSelectedPointId(summaryPointId)}
                >
                  詳しく覗く
                </button>
              </div>
            )}
          </section>
        )}

        {selectedPointId && (
          <MapPeepholeOverlay
            label={selectedFeature?.label ?? "環状第5の1号線"}
            onClose={() => setSelectedPointId(null)}
          >
            <ConstructionDetailPanel initialPointId={selectedPointId === "takada" ? "takada" : "zoshigaya"} />
          </MapPeepholeOverlay>
        )}

        {constructionMode === "kanjo51" && (
          <section className={styles.experienceSection} aria-label="今、確認できている工事情報">
            <div className={styles.sampleHeading}>
              <h2 className={styles.blockHeading}>今、確認できている工事情報</h2>
              <StatusBadge status="confirmed" />
            </div>
            <p className={styles.sectionLead}>
              丸いピンは、環状第5の1号線・雑司が谷周辺サンプルの代表地点（学習院下交差点側／雑司が谷駅）です。
              選ぶと事業の概要を覗き窓で確認できます。この2点は事業区間全体の正確な起終点を示すものでは
              なく、工事を覗くための代表地点です。南池袋二丁目側（グリーン大通り付近）は、国土地理院地図・
              国土数値情報・東京都の事業資料のいずれからも座標を確認できなかったため、地図上にはマーカーを
              表示せず、覗き窓の中で「座標確認中」として案内しています。オレンジの破線で囲んだ範囲（ラベル
              「工事中・概略範囲」）は、すみれさんが手動確認した代表点を囲んだ環状第5の1号線の概略範囲です。
              選ぶと同じ覗き窓が開きます。ハザードマップ・鉄道路線は表示していません。
            </p>
          </section>
        )}

        {constructionMode === "kanjo51" && (
          <section className={styles.detailSection} aria-label="詳細表示の受け皿（他の工事用）">
            <h2 className={styles.blockHeading}>詳細表示に必要な項目（受け皿・他の工事用）</h2>
            <p className={styles.sectionLead}>
              環状第5の1号線・雑司が谷周辺サンプルは上記の覗き窓で実装済みです。以下は、今後ほかの工事を
              追加するときに必要になる項目の一覧です。
            </p>
            <ul className={styles.featureList}>
              {DETAIL_FIELDS.map((f) => (
                <li key={f.label} className={styles.featureItem}>
                  <span className={styles.featureLabel}>{f.label}</span>
                  <StatusBadge status={f.status} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className={styles.moshiWrapper}>
          <MoshiCard
            title="もし、いつもの通路が工事中だったら"
            question="いつもの歩道や交差点が急に工事中になっていたら、あなたはどう動く？"
            checkItems={[
              "工事の期間と迂回路の有無",
              "雪の日に迂回路を歩けるか",
              "大雨のとき仮設通路や低い場所を通ってよいか",
              "この工事が、どんな災害や課題への対策なのか",
              "完成すると街の何が変わるのか",
            ]}
            closingNote="工事現場の状況は日々変わります。実際に歩いて、掲示や公式情報も確認しておこう。"
            disclaimer="このページは工事の安全性や通行可否を断定するものではありません。"
          />
        </div>

        <SiteFooter />
      </main>
    </div>
  );
}
