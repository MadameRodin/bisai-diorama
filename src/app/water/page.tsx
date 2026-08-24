"use client";

import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import type { LngLatBoundsLike } from "maplibre-gl";
import RouteMap from "@/components/RouteMap";
import { NEUTRAL_MAP_LAYER_STATE, type MapLayerState, type HazardLayerState } from "@/components/MapLayerToggle";
import HazardMapToggle from "@/components/HazardMapToggle";
import RiverInfoPanel from "@/components/RiverInfoPanel";
import UndergroundDiversionPanel from "@/components/UndergroundDiversionPanel";
import { MoshiCardShell, MoshiCardBody, MoshiCardCheckList, MoshiCardDisclaimer } from "@/components/MoshiCard";
import moshiStyles from "@/components/MoshiCard.module.css";
import SiteFooter from "@/components/SiteFooter";
import { floodControlFacilities, hiddenWaterways, tokyoRiversMvp, waterFacilitiesMvp } from "@/data";
import styles from "./page.module.css";

/**
 * 「水を学ぶ」ページ（トップダウン方針§7）。
 *
 * 神田川・面影橋周辺を起点にしたサンプルを、地図とカードで見せる。既存の河川・池レイヤー
 * （OpenStreetMap由来）をそのまま土台にする。
 *
 * 【2026-08-21・水覗き窓サンプル反映】水覗き窓サンプル（water-kanda-river-sample.html）を移植。
 * 地図上に神田川のピン（RouteMap.tsxのriverEntry）を追加した。ピンの座標は架空の値ではなく、
 * 既存の実データ（hydrologyWards.rivers、OSM由来の神田川の実測線、way/98854969）上の1点
 * （面影橋に最も近い頂点）をそのまま使用している。
 *
 * 【2026-08-21・全面刷新】すみれさんが用意した実装引継ぎ（mizuフォルダ／claude_water_page_handoff.md）
 * に沿い、ページ構成を全面的に作り直した。
 * - 画面A（川を選ぶ前）：地図には河川レイヤーだけを重ねる。鉄道・徒歩ルート・工事・ハザード・標高色は
 *   表示しない。`MapLayerToggle`（レイヤー選択UI）自体をこのページから外し、`mapLayers`は
 *   `NEUTRAL_MAP_LAYER_STATE`に`hydrology: true`だけを足した固定値にした。`route`は`null`にし、
 *   徒歩ルートの線・現在地マーカーを出さない（対象ルート「目白通り坂上→面影橋」は「坂を聴く」
 *   ページのための実測データであり、この地図の背景として使うのは目的が違うため）。
 * - 画面A下部に、選択後に分かる3項目（流れ／守る／変化）の予告タイルを追加した。
 * - 画面B（川を選んだ後）：`MapPeepholeOverlay`（全画面モーダル）をやめ、`WaterLearningPanel`を
 *   ページ本文内（地図の下）にそのまま表示する構成にした。見出しに選択中の川名を出し、
 *   「川を選び直す」ボタンを並べる。
 * - 「ほかの河川は薄く退かせる」は、RouteMap.tsx側の河川強調表示ロジックを拡張して対応した
 *   （神田川以外の川・池はriverEntrySelected中だけ不透明度を下げる）。
 * - すみれさんの回答により、地図の対象は神田川のみ（妙正寺川は追加しない）。「下見の問いを見る」
 *   ボタンは今回保留し、「公式地図で確認する」のみ表示する。
 *
 * 【判断メモ・要確認】引継ぎ文書に明記のなかった以下1点は、既存の確認済みデータをそのまま活かす
 * 方向で判断した。ご要望があれば削除・変更する。
 * 1. 末尾の「神田川流域の治水施設」（floodControlFacilities、東京都建設局公式資料に基づく実データ）は
 *    そのまま残した。川を選ぶ前後どちらでも内容が変わらない参考情報のため、ページ末尾に維持している。
 *
 * 【2026-08-22追記（31回目改修）】すみれさんから坂・駅・工事・水の4ページを比較したフィードバックが
 * あり、このページは「地図前の順序は問題ない」が「『概念表現』のラベルが操作ボタンのように見える」
 * 「選んだ川の名前が地図の直後に見えない」と指摘された。対応：
 * - 見出し（サンプルタイトル）の横にあった`StatusBadge status="conceptual"`は、地図の直下の注記
 *   （`.mapAnnotation`）へ移し、「地図の川の位置は実測データですが、選択後に表示する仕組みの図解
 *   （概念図）は体験用の模式表現です」という説明を添えた。
 * - 川を選んだあと、地図の直下に「選んだ川：神田川・面影橋周辺」の一行を追加した。
 * - ページ末尾の`QuestionList`（地震で水道が止まったら等、水害以外の備えの問いを含む4問）は、
 *   共通の「もし、ここで」カード（MoshiCard、すみれさんの指定タイトル「もし、この川の水が増えたら」）
 *   に畳み込んだ。問いの文言は既存の4問を再構成したもので、新規にでっち上げてはいない。
 *   `WaterLearningPanel`内のトピックごとの「もしもを考える」導線（9トピック個別の問い）とは
 *   扱う粒度が異なるため、そのまま残している（重複ではなく補完）。
 * - 導入文をすみれさんの指定文面に差し替えた。
 *
 * 【2026-08-22追記（33回目改修）】すみれさんから「ハザードマップを追加で表示できるようにしたい。
 * 画面上には表示/非表示だけを置き、『詳しく』を押すと細かい設定変更や説明を見られるようにしてほしい」
 * というご依頼があり、地図の直後に`HazardMapToggle`（新規）を追加した。これまで`WATER_MAP_LAYERS`は
 * `hydrology: true`だけを足した完全な固定値だったが、ハザード部分だけ`useState`で管理する値に変更した
 * （地形・河川は引き続き固定のまま。このページで変えたいのはハザードマップだけという依頼のため）。
 * あわせて、31回目改修より前から残っていた別件の不具合（`showRailLines={false}`を渡しているのに
 * 都電荒川線・副都心線・JR山手線の路線と駅の丸印マーカーが常に表示されてしまう）を`RouteMap.tsx`側で
 * 修正した（詳細は本ログ§2026-08-22（32回目・つづき）参照）。この修正は「工事を覗く」ページにも
 * 影響する共通コンポーネント側の修正のため、水を学ぶページ固有の変更ではない。
 *
 * 【2026-08-22追記（34回目改修）】すみれさんから「水を学ぶに新たな視点と体験を追加したい」というご依頼と、
 * 詳細な実装指示書（`claudecode_water_routes_page_spec_v2.md`）をいただいた。中心テーマは「見えている川
 * だけが水の道ではなく、地下にも街を守る水の道（高田馬場分水路）がある」という発見体験。地図の上に
 * 「地上の水の道」「地下の水の道も覗く」の切替（`waterMode`）を新設し、地下を選ぶと`UndergroundDiversionPanel`
 * （新規）を表示するようにした。神田川選択時（画面B）にも同じ切替に切り替わる「地下の水の道も覗く」
 * ボタンを追加している。
 *
 * 指示書は地下の水の道を地図上に破線で描くことを前提としているが、今回の調査では高田馬場分水路の
 * 正確な経路データ（GeoJSON等）を確認できる公式ソースが見つからなかった（文京区の一部公式ページ・
 * 国土地理院とOSMの住所/経路検索APIが、いずれも今回のセッション環境からは応答を得られなかった）。
 * 指示書4.2の方針（正確な中心線を取得できない場合は架空の座標を作らない）に沿い、今回は地図上に
 * 分水路の線を描かず、`UndergroundDiversionPanel`内の詳細パネル（東京都建設局の公式資料で確認できた
 * 事実のみ）として実装した。経路データまたは新堀橋・高戸橋の座標をいただければ、地図上の概略線表示を
 * 追加する。神田川本川側の地図表現（既存のピン・強調表示）は変更していない。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`9章の指示に沿い、次を変更した。
 * - 導入文（pageLead）を指示書9.1の文面に差し替えた。
 * - 川選択前の見出し・案内文を、指示書9.2が指定する「気になる川を選ぶ」「地図上の青い川を
 *   押してください。」に統一した。
 * - 地上/地下の切替ボタンの表記を、指示書9.2が明示した「地上の川を見る」「地下の水の道を見る」に
 *   変更した（従来は「地上の水の道」「地下の水の道も覗く」だった）。
 * - 地図直下の技術的な注記（旧`StatusBadge status="conceptual"`＋長い模式表現の説明）を、
 *   指示書9.4が指定する短い注記「川の位置は公開された地図データを使用しています。地下施設は、
 *   正確な位置を確認できたものと、仕組みを伝える概念表示を分けて示します。」に置き換えた。
 *   地下モード時の追加説明も「正確な経路データを今回確認できなかったため」という開発者向けの
 *   言い回しから、利用者向けの言い方に差し替えた。
 *
 * 【2026-08-23追記（39回目改修）】すみれさんご提供のローカル実データ3ファイル
 * （`tokyo_rivers_mvp.geojson`／`water_facilities_mvp.geojson`／`river_information.json`）に
 * 差し替えた。外部API（OpenStreetMap Overpass等）から実行時に取得する仕組みはこれまでも今回も持たない。
 * - 旧`riverEntry`（神田川のピン1つが入口、押すとhydrologyWards側のOSM線を強調表示）を廃止し、
 *   `RouteMap.tsx`の新しい`riverLines`／`selectedRiverId`／`onRiverLineSelect`に置き換えた。
 *   神田川（kanda）・妙正寺川（myoshoji）を`river_id`で区別し、地図上の青い線・河川名ピンの
 *   どちらを押しても、その川だけを選べる。
 * - `mapLayers.hydrology`は`false`に戻した（旧OSM由来の河川・池レイヤーは、この3ファイルに
 *   置き換えるため、水を学ぶページではもう表示しない）。
 * - `WaterLearningPanel`（3モード×9トピックの手組みコンテンツ）はこのページでは使わなくなり、
 *   `RiverInfoPanel`（新規、`river_information.json`＋`water_facilities_mvp.json`を表示）に
 *   差し替えた。`WaterLearningPanel.tsx`自体は削除していない。
 * - `water_facilities_mvp.geojson`の4施設のうち、`geometry`がnullの3施設（高田馬場分水路・
 *   江戸川橋分水路・神田川環状七号線地下調節池）は地図上に一切表示せず、`RiverInfoPanel`の
 *   「守る」セクションの説明カードとしてのみ表示する。`geometry`がある施設（飯田橋水位観測所）
 *   だけを`pointFeatures`で地図点として表示し、押すと東京都建設局河川部の公式ページを開く。
 * - `UndergroundDiversionPanel`（地下モード、高田馬場分水路の既存の手作りFACTS）は今回の指示
 *   （河川表示について）の対象外のため変更していない。内容は`water_facilities_mvp.json`の
 *   `takadanobaba_diversion`（延長1460m・昭和57年度完成・豊島区高田三丁目～新宿区下落合一丁目）と
 *   矛盾なく一致することを確認済み。
 */

/**
 * tokyo_rivers_mvp.jsonのFeature群を、river_idごとにまとめて地図表示用の形にする
 * （2026-08-23、39回目改修で新規追加）。ラベルピンの位置（labelAnchor）は新たな座標を作らず、
 * その川の実データ（セグメントの頂点）の中から、面影橋周辺（FOCUS_REFERENCE_POINT）に
 * もっとも近い頂点をそのまま選んで使う。
 */
const FOCUS_REFERENCE_POINT: [number, number] = [139.7146481, 35.7131077];

function buildRiverLineGroups() {
  const byRiver = new Map<string, { name: string; segments: [number, number][][] }>();
  for (const feature of tokyoRiversMvp.features) {
    const { river_id, name } = feature.properties;
    const entry = byRiver.get(river_id) ?? { name, segments: [] };
    entry.segments.push(feature.geometry.coordinates);
    byRiver.set(river_id, entry);
  }
  return Array.from(byRiver.entries()).map(([riverId, { name, segments }]) => {
    let labelAnchor: [number, number] = segments[0][0];
    let bestDistSq = Infinity;
    for (const seg of segments) {
      for (const c of seg) {
        const dLng = c[0] - FOCUS_REFERENCE_POINT[0];
        const dLat = c[1] - FOCUS_REFERENCE_POINT[1];
        const distSq = dLng * dLng + dLat * dLat;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          labelAnchor = c;
        }
      }
    }
    return { riverId, name, segments, labelAnchor };
  });
}

const RIVER_LINE_GROUPS = buildRiverLineGroups();

/**
 * hidden_waterways_3wards_mvp.jsonの各Featureを、RouteMap.tsxの`hiddenWaterways`プロップの形に
 * 変換する（2026-08-23、42回目改修で新規追加）。すみれさんのご指示どおり、高田馬場分水路は
 * このデータセット自体に含まれていないため（metadata.separate_facilities参照）、除外の作業は不要。
 * すみれさんの回答（2026-08-23）により、既存の河川線（tokyo_rivers_mvp。国土数値情報W05由来）と
 * 経路が近い「妙正寺川」区間（osm_way_193336473）も、除外せずそのまま表示する。
 */
const HIDDEN_WATERWAY_FEATURES = hiddenWaterways.features.map((f) => ({
  id: f.properties.hidden_waterway_id,
  name: f.properties.name,
  waterwayType: f.properties.waterway,
  hiddenReasons: f.properties.hidden_reasons,
  confidence: f.properties.confidence,
  source: f.properties.source,
  sourceUrl: f.properties.source_feature,
  warning: f.properties.warning,
  coords: f.geometry.coordinates,
}));

/** waterwayタグ値の日本語表示名（OSMのwaterway値。データにない値は素直にそのまま表示する）。 */
const WATERWAY_TYPE_LABEL: Record<string, string> = {
  river: "河川",
  stream: "小川",
  ditch: "水路",
  drain: "排水路",
  canal: "運河",
};

/** hidden_reasons（隠れている根拠）の日本語表示名。 */
const HIDDEN_REASON_LABEL: Record<string, string> = {
  culvert: "暗渠（地下に通した水路）",
  tunnel: "トンネル区間",
  covered: "蓋をされた区間",
};

/**
 * 地図の表示範囲（focusBounds、現状維持ですみれさんが確認済み）に、hidden_waterways全27区間の
 * うち何区間が（少なくとも一部）入っているかを数える。「本当にこの体験版でどれだけ見えるか」を
 * チェックボックスの近くで正直に開示するために使う（でっち上げの範囲表示や自動ズームはしない、
 * というすみれさんのご判断に対応）。
 */
function countHiddenWaterwaysInBounds(
  bounds: LngLatBoundsLike,
  features: { coords: [number, number][] }[]
): number {
  const [[minLng, minLat], [maxLng, maxLat]] = bounds as [[number, number], [number, number]];
  return features.filter((f) =>
    f.coords.some((c) => c[0] >= minLng && c[0] <= maxLng && c[1] >= minLat && c[1] <= maxLat)
  ).length;
}

/**
 * 飯田橋水位観測所（water_facilities_mvp.jsonの中で唯一geometryを持つ施設）の地図点
 * （2026-08-23、39回目改修で新規追加）。押すと東京都建設局河川部の公式ページを直接開く。
 */
const WATER_LEVEL_STATION_FEATURE = waterFacilitiesMvp.features.find(
  (f) => f.id === "iidabashi_water_level_station"
);
const FACILITY_POINT_FEATURES =
  WATER_LEVEL_STATION_FEATURE && WATER_LEVEL_STATION_FEATURE.geometry
    ? [
        {
          id: WATER_LEVEL_STATION_FEATURE.id,
          longitude: WATER_LEVEL_STATION_FEATURE.geometry.coordinates[0],
          latitude: WATER_LEVEL_STATION_FEATURE.geometry.coordinates[1],
          label: WATER_LEVEL_STATION_FEATURE.properties.name,
          variant: "confirmed" as const,
        },
      ]
    : [];

/**
 * 画面A・画面B共通の地図レイヤー設定のうち、ハザードマップ以外の固定部分。
 * 【2026-08-23追記（39回目改修）】旧OSM由来の河川・池レイヤー（hydrology）は、
 * この3ファイル（riverLines等）に置き換えるためfalseに戻した。
 */
const WATER_MAP_LAYERS_BASE = {
  ...NEUTRAL_MAP_LAYER_STATE,
  hydrology: false,
};

const CONFIDENCE_LABEL: Record<string, string> = {
  official: "公開資料に基づく",
  estimated: "公開資料から推定",
  schematic: "体験用の模式表現",
  unverified: "要データ確認",
};

const PREVIEW_TILES = [
  { key: "flow", icon: "↝", title: "流れ", body: "どこから来て、どこへ流れる？" },
  { key: "protect", icon: "▰", title: "守る", body: "大雨をどこで受け止める？" },
  { key: "change", icon: "⌁", title: "変化", body: "水位・雨量・過去の水害" },
] as const;

/**
 * 「もし、この川の水が増えたら」カードの外部リンク（34回目改修で追加、指示書§7）。
 * いずれも各運営元の公式サイトで実在を確認したURL。
 */
const MOSHI_LINKS = [
  { label: "東京都の河川情報を確認する", url: "https://www.kasen-suibo.metro.tokyo.lg.jp/" },
  { label: "文京区のハザードマップを確認する", url: "https://www.city.bunkyo.lg.jp/b009/p000028.html" },
  { label: "気象庁キキクルを確認する", url: "https://www.jma.go.jp/bosai/risk/" },
] as const;

/** 地上/地下の切替状態（34回目改修で追加） */
type WaterMode = "surface" | "underground";

/** 「もし、この川の水が増えたら」カード（MoshiCardShell）のスクロール先id（44回目改修で新規追加） */
const WATER_MOSHI_CARD_ID = "water-moshi-card";

export default function WaterPage() {
  const [selectedRiverId, setSelectedRiverId] = useState<string | null>(null);
  const [waterMode, setWaterMode] = useState<WaterMode>("surface");
  const [moshiExpanded, setMoshiExpanded] = useState(false);
  // 隠れている水の道（hiddenWaterways）レイヤーの表示状態（2026-08-23、42回目改修で新規追加）。
  // すみれさんのご指示「□ 隠れている水の道を重ねる」チェックボックスそのものの状態。
  const [showHiddenWaterways, setShowHiddenWaterways] = useState(false);
  const [selectedHiddenWaterwayId, setSelectedHiddenWaterwayId] = useState<string | null>(null);
  // ハザードマップの表示状態（33回目改修で追加）。地形・河川は引き続き固定値のまま、
  // ハザードだけをこのページ内の状態として持ち、HazardMapToggleで切り替える。
  const [hazard, setHazard] = useState<HazardLayerState>(NEUTRAL_MAP_LAYER_STATE.hazard);
  const mapLayers: MapLayerState = { ...WATER_MAP_LAYERS_BASE, hazard };

  const selectedRiverName = RIVER_LINE_GROUPS.find((r) => r.riverId === selectedRiverId)?.name ?? null;

  // 河川周辺の初期表示範囲（route=nullのため、focusBoundsで手動指定する。14回目改修の
  // construction/page.tsxと同じ考え方）。神田川のラベル位置（面影橋周辺）を中心に、
  // 神田川・妙正寺川双方の流れが十分見える範囲を確保する（39回目改修で座標そのものは変更なし）。
  const focusBounds: LngLatBoundsLike = useMemo(() => {
    const center = RIVER_LINE_GROUPS.find((r) => r.riverId === "kanda")?.labelAnchor ?? FOCUS_REFERENCE_POINT;
    const padLat = 0.012;
    const padLng = 0.014;
    return [
      [center[0] - padLng, center[1] - padLat],
      [center[0] + padLng, center[1] + padLat],
    ];
  }, []);

  const handleFacilityPointSelect = (id: string) => {
    const facility = waterFacilitiesMvp.features.find((f) => f.id === id);
    if (facility?.properties.source_url && typeof window !== "undefined") {
      window.open(facility.properties.source_url, "_blank", "noopener,noreferrer");
    }
  };

  // チェックを外したときは選択中の詳細カードも閉じる（表示されていないはずの区間の詳細が
  // カードに残り続けるのを防ぐ）。
  const handleHiddenWaterwaysToggle = (checked: boolean) => {
    setShowHiddenWaterways(checked);
    if (!checked) setSelectedHiddenWaterwayId(null);
  };

  const hiddenWaterwaysVisibleCount = useMemo(
    () => countHiddenWaterwaysInBounds(focusBounds, HIDDEN_WATERWAY_FEATURES),
    [focusBounds]
  );

  const selectedHiddenWaterway = selectedHiddenWaterwayId
    ? HIDDEN_WATERWAY_FEATURES.find((f) => f.id === selectedHiddenWaterwayId)
    : null;

  /**
   * タイトル脇の「もし、この川の」リンクのクリックハンドラ（44回目改修で新規追加、slopeページと
   * 同じ考え方）。このページの「もし、この川の水が増えたら」カードは、`MoshiCard`コンポーネントでは
   * なく`MoshiCardShell`を直接組み合わせて作っており、開閉状態（moshiExpanded）はすでにこの
   * コンポーネント側のReact stateとして持っている。そのため、slope/construction両ページのような
   * DOM経由のボタンクリックではなく、直接setMoshiExpanded(true)で開ける。
   */
  const handleJumpToMoshi = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setMoshiExpanded(true);
    // 展開によるカードの高さの変化がレイアウトに反映されるのを待ってからスクロールする
    // （理由はslope/page.tsxのhandleJumpToMoshiのコメントと同じ）。
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById(WATER_MOSHI_CARD_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  };

  return (
    <div className={styles.page}>
      <main>
        <header className={styles.intro}>
          <div className={styles.titleRow}>
            <h1 className={styles.pageTitle}>水を学ぶ</h1>
            {/*
              【2026-08-24追記（44回目改修）】タイトルと同じ高さに、下の「もし、この川の水が増えたら」
              カードへのショートカットリンクを新設した（すみれさんのご依頼）。
            */}
            <a href={`#${WATER_MOSHI_CARD_ID}`} className={styles.moshiJumpLink} onClick={handleJumpToMoshi}>
              もし、この川があふれたら
            </a>
          </div>
          <p className={styles.pageLead}>
            川の水は、どこから来て、どこへ流れる？
            <br />
            大雨で増えた水を、ためる、分ける、測る。街を水から守る仕組みを地図から覗いてみます。
          </p>
        </header>

        <section className={styles.sampleBlock} aria-label="気になる水の道を選ぶ">
          <div className={styles.sampleHeading}>
            {waterMode === "underground" ? (
              <h2 className={styles.sampleTitle}>地下の水の道を覗く</h2>
            ) : selectedRiverName ? (
              <h2 className={styles.sampleTitle}>{selectedRiverName}を覗く</h2>
            ) : (
              <h2 className={styles.sampleTitle}>気になる川を選ぶ</h2>
            )}
          </div>

          {/*
            【2026-08-23追記（42回目改修・追加対応）】すみれさんのご指示「画面上部の『地上の川を見る』
            『地下の水の道を見る』のボタンは不要にします　削除してください」に対応し、地図直上にあった
            この切替ボタン列自体は削除した。ただし`waterMode`の状態・`UndergroundDiversionPanel`
            （地下モード）は今回のご指示に含まれていないため残しており、神田川選択時に表示される
            「地下の水の道も覗く↓」ボタン（下記）からは引き続き地下モードへ入れる。そのままだと
            地下モードに入ったあと画面上部の切替ボタンなしでは地上に戻る手段が無くなってしまうため、
            地下モードの内容の直後に「地上の川に戻る」ボタンを新設した（すみれさんからの明示的な
            ご依頼ではなく、ボタン削除に伴う導線切れを防ぐためのこちらの判断）。
          */}

          {waterMode === "surface" &&
            (selectedRiverId ? (
              <div className={styles.selectionControls}>
                <button
                  type="button"
                  className={`${styles.resetButton} tap-target`}
                  onClick={() => setSelectedRiverId(null)}
                >
                  <span aria-hidden="true">⇄</span> 川を選び直す
                </button>
              </div>
            ) : (
              <p className={styles.pageLead}>地図上の青い川を押してください。</p>
            ))}

          <section className={styles.mapSection} aria-label="平面図">
            <RouteMap
              route={null}
              currentPosition={null}
              bearingDeg={0}
              focusBounds={focusBounds}
              mapTitle="神田川・妙正寺川周辺の地図。青い線が河川"
              highlightLine="all"
              mapLayers={mapLayers}
              showRailLines={false}
              stationBadgeFilter="none"
              riverLines={RIVER_LINE_GROUPS}
              selectedRiverId={selectedRiverId}
              onRiverLineSelect={setSelectedRiverId}
              pointFeatures={FACILITY_POINT_FEATURES}
              onPointFeatureSelect={handleFacilityPointSelect}
              hiddenWaterways={HIDDEN_WATERWAY_FEATURES}
              showHiddenWaterways={showHiddenWaterways}
              selectedHiddenWaterwayId={selectedHiddenWaterwayId}
              onHiddenWaterwaySelect={setSelectedHiddenWaterwayId}
            />
          </section>

          {/*
            【2026-08-23追記（42回目改修）】すみれさんのご指示「地図の近くに『□ 隠れている水の道を
            重ねる』を配置」に対応。河川全体（青い線）は常時表示のまま変更せず、このチェックボックスは
            OpenStreetMap由来の暗渠・覆蓋・トンネル区間（confidence: estimated）だけを重ねる/外す
            スイッチにした。地図の表示範囲（focusBounds）はすみれさんのご指示で変更していないため、
            27区間のうち地図に入りきらない区間があることを、チェックボックスのすぐ下で開示している。
          */}
          <div className={styles.hiddenWaterwayToggle}>
            <div>
              <label className={styles.hiddenWaterwayCheckboxRow}>
                <input
                  type="checkbox"
                  checked={showHiddenWaterways}
                  onChange={(e) => handleHiddenWaterwaysToggle(e.target.checked)}
                />
                隠れている水の道を重ねる
              </label>
              <p className={styles.hiddenWaterwayCoverageNote}>
                地図データ上で確認できる暗渠・覆われた水路など全{HIDDEN_WATERWAY_FEATURES.length}
                区間のうち、今の地図の表示範囲に入っているのは{hiddenWaterwaysVisibleCount}区間です
                （地図を動かしても範囲は変わりません）。名称のある区間の多くは範囲外にあります。
                出典：OpenStreetMap contributors（confidence: estimated。実地調査ではなく地図データに
                基づく推定表示）。
              </p>
            </div>
          </div>

          {showHiddenWaterways && selectedHiddenWaterway && (
            <div className={styles.hiddenWaterwayCard} role="region" aria-label="隠れている水の道の詳細">
              <p className={styles.hiddenWaterwayCardKind}>隠れている水の道</p>
              <h3 className={styles.hiddenWaterwayCardTitle}>
                {selectedHiddenWaterway.name ?? "名称未登録の暗渠・覆われた水路"}
              </h3>
              <p className={styles.hiddenWaterwayCardMeta}>
                種類：{WATERWAY_TYPE_LABEL[selectedHiddenWaterway.waterwayType] ?? selectedHiddenWaterway.waterwayType}
                　/　隠れている根拠：
                {selectedHiddenWaterway.hiddenReasons
                  .map((r) => HIDDEN_REASON_LABEL[r] ?? r)
                  .join("・")}
              </p>
              <p className={styles.hiddenWaterwayCardWarning}>
                confidence: {selectedHiddenWaterway.confidence}（公開資料の確認済みデータではなく推定）。
                出典：{selectedHiddenWaterway.source}。{selectedHiddenWaterway.warning}
              </p>
              <a
                className={styles.hiddenWaterwayCardSource}
                href={selectedHiddenWaterway.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                OpenStreetMapで確認する ↗
              </a>
              <button
                type="button"
                className={`${styles.resetButton} ${styles.hiddenWaterwayCardClose} tap-target`}
                onClick={() => setSelectedHiddenWaterwayId(null)}
              >
                閉じる
              </button>
            </div>
          )}

          {/*
            【2026-08-22追記（33回目改修）】すみれさんのご依頼「ハザードマップを追加で表示できるように
            したい。画面上には表示/非表示だけを置き、『詳しく』を押すと細かい設定変更や説明を見られる
            ようにしてほしい」に対応。地図のすぐ下に、ハザードマップの表示/非表示スイッチを1つだけ置いた。
          */}
          <HazardMapToggle value={hazard} onChange={setHazard} />

          {/*
            【2026-08-22追記（31回目改修）】すみれさんのご指示「『概念表現』のラベルを操作ボタンとして
            見せず、地図下の注記へ移してください」に対応。以前は見出し（サンプルタイトル）の横に
            バッジだけを置いていたが、地図の直下に説明文とあわせて移した。地図の川の位置そのものは
            実測データ（OpenStreetMap由来）であり、「概念表現」は選択後に表示する仕組みの図解
            （WaterLearningPanel内の概念図）を指すことを明記した。
          */}
          <div className={styles.mapAnnotation}>
            <p className={styles.mapAnnotationText}>
              地図の青い線は神田川と妙正寺川で、川ごとに分けて表示しています（合流地点を1本の川の
              分岐と見間違えないための工夫です）。地下施設は、正確な位置を確認できたものと、
              確認できていないものを分けて示します。
              {waterMode === "underground" &&
                "「地下の水の道」（高田馬場分水路）は、確認できた施設から少しずつ紹介しています。地図にはまだ経路を表示していません（下の詳細を参照）。"}
            </p>
          </div>

          {waterMode === "surface" && selectedRiverName && (
            <p className={styles.selectedRiverLine}>選んだ川：{selectedRiverName}</p>
          )}

          {waterMode === "underground" ? (
            <>
              <UndergroundDiversionPanel />
              <div className={styles.selectionControls}>
                <button
                  type="button"
                  className={`${styles.resetButton} tap-target`}
                  onClick={() => setWaterMode("surface")}
                >
                  <span aria-hidden="true">⇄</span> 地上の川に戻る
                </button>
              </div>
            </>
          ) : selectedRiverId ? (
            <>
              <RiverInfoPanel riverId={selectedRiverId} />
              {/*
                【2026-08-22追記（34回目改修）】指示書§3.2「地下の水の道も覗く」ボタン
                （神田川選択時、地下モードへの導線）。
              */}
              <div className={styles.selectionControls}>
                <button
                  type="button"
                  className={`${styles.resetButton} tap-target`}
                  onClick={() => setWaterMode("underground")}
                >
                  地下の水の道も覗く ↓
                </button>
              </div>
            </>
          ) : (
            <section className={styles.previewSection} aria-label="川を選ぶと分かること">
              <h3 className={styles.previewHeading}>川を選ぶと分かること</h3>
              <div className={styles.previewGrid}>
                {PREVIEW_TILES.map((t) => (
                  <div key={t.key} className={styles.previewTile}>
                    <span className={styles.previewIcon} aria-hidden="true">
                      {t.icon}
                    </span>
                    <p className={styles.previewTitle}>{t.title}</p>
                    <p className={styles.previewBody}>{t.body}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </section>

        <section className={styles.facilitySection} aria-label="治水施設">
          <h2 className={styles.blockHeading}>神田川流域の治水施設</h2>
          <p className={styles.sectionLead}>
            川の水を安全に流すための施設も、水の道の一部です。対象ルート周辺・比較参考として確認できたものを紹介します。
          </p>
          <ul className={styles.facilityList}>
            {floodControlFacilities.facilities.map((f) => (
              <li key={f.id} className={styles.facilityItem}>
                <p className={styles.facilityName}>
                  {f.name}（{f.facilityType}・{f.operator}）
                </p>
                <p className={styles.facilityNote}>
                  {f.location}
                  {f.nearRoute ? "" : "（対象ルートとは別区間。深さの参考値として掲載）"}
                </p>
                <p className={styles.facilityNote}>{f.purposeNote}</p>
                <p className={styles.facilityConfidence}>
                  確からしさ：{CONFIDENCE_LABEL[f.confidence] ?? f.confidence}
                  {f.depthNote ? `／${f.depthNote}` : "／埋設深度は未確認"}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/*
          【2026-08-22追記（34回目改修）】指示書§7に沿い、「地下には街を守る水の道があります」という
          気づきと、外部リンク3件（東京都の河川情報／ハザードマップ／気象庁キキクル）を追加した。
          見た目は共通の「もし、ここで」カード（MoshiCard）と同じにしたいが、リンク行を追加するため、
          既定のMoshiCardコンポーネントではなく内部の部品（MoshiCardShell等）を組み合わせて構成した
          （駅を観るページのStationMoshiCardと同じやり方）。
        */}
        <div className={styles.moshiWrapper}>
          <MoshiCardShell title="もし、この川の水が増えたら" id={WATER_MOSHI_CARD_ID}>
            <MoshiCardBody>この川の水位が上がったら、周りの土地や自分の生活はどうなる？</MoshiCardBody>
            <MoshiCardBody>
              地下には街を守る水の道があります。ただし、施設があることは安全の保証ではありません。
            </MoshiCardBody>
            <button
              type="button"
              className={`${moshiStyles.button} tap-target`}
              onClick={() => setMoshiExpanded((v) => !v)}
              aria-expanded={moshiExpanded}
            >
              {moshiExpanded ? "閉じる" : "確認することを見る"}
            </button>
            {moshiExpanded && (
              <div className={moshiStyles.expanded}>
                <MoshiCardCheckList
                  items={[
                    "想定を超える雨が降ったときの浸水想定区域",
                    "下水道から水が逆流する可能性",
                    "地震で水道や下水道が止まったときの備え",
                    "マンションのトイレを流してよいかの管理者・自治体の案内",
                    "最寄りの水位観測地点",
                  ]}
                />
                <MoshiCardBody>雨の少ない日に、ハザードマップと公式情報を確認しておこう。</MoshiCardBody>
                <div className={styles.moshiLinks}>
                  {MOSHI_LINKS.map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className={styles.moshiLink}>
                      {l.label}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  ))}
                </div>
                <MoshiCardDisclaimer>このページは避難行動や安全性を断定するものではありません。</MoshiCardDisclaimer>
              </div>
            )}
          </MoshiCardShell>
        </div>

        <SiteFooter />
      </main>
    </div>
  );
}
