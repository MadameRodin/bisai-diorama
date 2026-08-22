"use client";

import { useMemo, useState } from "react";
import type { LngLatBoundsLike } from "maplibre-gl";
import RouteMap from "@/components/RouteMap";
import { NEUTRAL_MAP_LAYER_STATE, type MapLayerState, type HazardLayerState } from "@/components/MapLayerToggle";
import HazardMapToggle from "@/components/HazardMapToggle";
import WaterLearningPanel from "@/components/WaterLearningPanel";
import UndergroundDiversionPanel from "@/components/UndergroundDiversionPanel";
import { MoshiCardShell, MoshiCardBody, MoshiCardCheckList, MoshiCardDisclaimer } from "@/components/MoshiCard";
import moshiStyles from "@/components/MoshiCard.module.css";
import StatusBadge from "@/components/StatusBadge";
import SiteFooter from "@/components/SiteFooter";
import { floodControlFacilities } from "@/data";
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
 */

/** 神田川ピンの座標。hydrologyWards.rivers（way/98854969、実測データ）上の1点で、面影橋に最も近い頂点 */
const KANDAGAWA_ENTRY_POINT = { longitude: 139.7146481, latitude: 35.7131077 };

/**
 * 画面A・画面B共通の地図レイヤー設定のうち、ハザードマップ以外の固定部分。
 * 河川・池だけを常時表示し、参考等高線・標高の色分けは非表示にする（33回目改修まではこの内容が
 * そのまま`mapLayers`だったが、ハザード部分だけページ内の状態〔`hazard`〕に差し替え可能にした）。
 */
const WATER_MAP_LAYERS_BASE = {
  ...NEUTRAL_MAP_LAYER_STATE,
  hydrology: true,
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

/** 面影橋周辺の呼び名（「選んだ川：〇〇」の一行、地図直下の注記に使用。31回目改修で新規追加） */
const KANDAGAWA_AREA_LABEL = "神田川・面影橋周辺";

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

export default function WaterPage() {
  const [riverSelected, setRiverSelected] = useState(false);
  const [waterMode, setWaterMode] = useState<WaterMode>("surface");
  const [moshiExpanded, setMoshiExpanded] = useState(false);
  // ハザードマップの表示状態（33回目改修で追加）。地形・河川は引き続き固定値のまま、
  // ハザードだけをこのページ内の状態として持ち、HazardMapToggleで切り替える。
  const [hazard, setHazard] = useState<HazardLayerState>(NEUTRAL_MAP_LAYER_STATE.hazard);
  const mapLayers: MapLayerState = { ...WATER_MAP_LAYERS_BASE, hazard };

  // 神田川ピン周辺の初期表示範囲（route=nullのため、focusBoundsで手動指定する。14回目改修の
  // construction/page.tsxと同じ考え方）。ピンを中心に、面影橋付近の神田川の流れが十分見える範囲を確保する。
  const focusBounds: LngLatBoundsLike = useMemo(() => {
    const padLat = 0.012;
    const padLng = 0.014;
    return [
      [KANDAGAWA_ENTRY_POINT.longitude - padLng, KANDAGAWA_ENTRY_POINT.latitude - padLat],
      [KANDAGAWA_ENTRY_POINT.longitude + padLng, KANDAGAWA_ENTRY_POINT.latitude + padLat],
    ];
  }, []);

  return (
    <div className={styles.page}>
      <main>
        <header className={styles.intro}>
          <h1 className={styles.pageTitle}>水を学ぶ</h1>
          <p className={styles.pageLead}>
            川がどこから来て、どこへ流れ、街が水とどう付き合ってきたのかを覗きます。
            守るしくみと水の変化を学びます。
          </p>
        </header>

        <section className={styles.sampleBlock} aria-label="気になる水の道を選ぶ">
          <div className={styles.sampleHeading}>
            {waterMode === "underground" ? (
              <h2 className={styles.sampleTitle}>地下の水の道を覗く</h2>
            ) : riverSelected ? (
              <h2 className={styles.sampleTitle}>神田川を覗く</h2>
            ) : (
              <h2 className={styles.sampleTitle}>気になる水の道を選ぶ</h2>
            )}
          </div>

          {/*
            【2026-08-22追記（34回目改修）】地上/地下の切替（すみれさんのご依頼書§3.1）。
            初期選択は「地上の水の道」。選択中＝濃い緑背景＋白文字、未選択＝白背景＋薄い枠という、
            サイト共通の選択UIグラマー（LineModeToggle等と同じ）を踏襲した。
          */}
          <div className={styles.modeToggle} role="group" aria-label="地上/地下を切り替える">
            <button
              type="button"
              className={styles.modeButton}
              aria-pressed={waterMode === "surface"}
              onClick={() => setWaterMode("surface")}
            >
              地上の水の道
            </button>
            <button
              type="button"
              className={styles.modeButton}
              aria-pressed={waterMode === "underground"}
              onClick={() => setWaterMode("underground")}
            >
              地下の水の道も覗く
            </button>
          </div>

          {waterMode === "surface" &&
            (riverSelected ? (
              <div className={styles.selectionControls}>
                <button type="button" className={`${styles.resetButton} tap-target`} onClick={() => setRiverSelected(false)}>
                  <span aria-hidden="true">⇄</span> 川を選び直す
                </button>
              </div>
            ) : (
              <p className={styles.pageLead}>地図上の青い神田川を押してください。</p>
            ))}

          <section className={styles.mapSection} aria-label="平面図">
            <RouteMap
              route={null}
              currentPosition={null}
              bearingDeg={0}
              focusBounds={focusBounds}
              mapTitle="神田川周辺の地図。青い線が神田川"
              highlightLine="all"
              mapLayers={mapLayers}
              showRailLines={false}
              stationBadgeFilter="none"
              riverEntry={{
                id: "kandagawa",
                matchNames: ["神田川"],
                longitude: KANDAGAWA_ENTRY_POINT.longitude,
                latitude: KANDAGAWA_ENTRY_POINT.latitude,
                label: "神田川",
              }}
              riverEntrySelected={riverSelected}
              onRiverEntrySelect={() => setRiverSelected(true)}
            />
          </section>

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
            <StatusBadge status="conceptual" />
            <p className={styles.mapAnnotationText}>
              地図の川の位置は実測データ（OpenStreetMap由来）ですが、選んだあとに表示する仕組みの
              図解は、理解のための体験用の模式表現です。実際の設備位置・管路を示す測量図ではありません。
              {waterMode === "underground" &&
                "「地下の水の道」（高田馬場分水路）は、正確な経路データを今回確認できなかったため、地図には表示していません（下の詳細参照）。"}
            </p>
          </div>

          {waterMode === "surface" && riverSelected && (
            <p className={styles.selectedRiverLine}>選んだ川：{KANDAGAWA_AREA_LABEL}</p>
          )}

          {waterMode === "underground" ? (
            <UndergroundDiversionPanel />
          ) : riverSelected ? (
            <>
              <WaterLearningPanel />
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
          <MoshiCardShell title="もし、この川の水が増えたら">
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
