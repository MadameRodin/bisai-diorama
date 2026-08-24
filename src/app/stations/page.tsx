"use client";

import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import type { LngLatBoundsLike } from "maplibre-gl";
import RouteMap from "@/components/RouteMap";
import SiteFooter from "@/components/SiteFooter";
import StationLayerPopoverContent from "@/components/StationLayerPopover";
import { stationLayerStructure } from "@/data";
import { NEUTRAL_MAP_LAYER_STATE } from "@/components/MapLayerToggle";
import styles from "./page.module.css";

/**
 * 「駅を観る」ページ（トップダウン方針§5、旧称「駅で調べる」）。
 *
 * 鉄道事業者ごとの公式情報への入口を一か所に集め、「この駅は誰がつくり、誰が守っているのか」を
 * 見せるページ。駅構造を独自に再現することは主目的にしない、という指示に沿い、既存の
 * 「駅の階層図」バッジ・「電車の顔から事業者を選ぶ」画面（池袋駅）をそのまま土台として使う。
 *
 * （中略：21回目改修までの経緯は`/notes`・開発ログ参照）
 *
 * 【2026-08-22追記（31回目改修）】すみれさんから坂・駅・工事・水の4ページを比較したフィードバックが
 * あり、このページは「地図だけでページが終わり、何もない・未完成に見える」と最も強く指摘された。
 * 共通レイアウト方針（タイトル→短い導入→選択操作→地図→選択対象の概要→ページ固有体験→
 * 「もし、ここで」→出典）に沿って、地図の直前に「地図から駅を選ぶ」の短い案内文を追加し、
 * `RouteMap`に新設した`onStationSelect`コールバックで地図上のバッジ選択状態（駅ID）をこのページ
 * 側でも追跡できるようにした。導入文もすみれさんの指定文面に差し替えた。駅名の検索ボックスは
 * 実装していない（すみれさんのご指示どおり、検索機能がない場合は置かない）。
 *
 * 【2026-08-22追記（32回目改修）】すみれさんから「駅を選ぶとでるカードは、地図の下に表示して
 * ほしい」「もし、この駅で　も　『もし、ここで』と同じ見た目でそろえてほしい」というご指摘が
 * あった。31回目改修時点では、駅バッジを選ぶと`RouteMap`内部が背景を暗くしたモーダル（覗き窓）で
 * 「電車の顔から事業者を選ぶ」画面（StationOperatorExplorer）を開き、このページ側には別途、
 * 駅名・事業者チップだけの簡易な「選んだ駅の概要」と、最初のシナリオだけを要約表示する専用の
 * 「もし、この駅で電車が止まったら」カードを並べていた。これはモーダルの中身（実際の事業者選択・
 * 全シナリオ）が地図の下からは見えないための代替措置だった。
 * 今回、`RouteMap`に新しいプロップ`stationOverlayDisplay="none"`を渡し、モーダル表示そのものを
 * 止めた（駅バッジのクリック・`onStationSelect`通知自体はこれまでどおり動作する）。代わりに、
 * 地図の直後にこのページ自身が「選んだ駅の詳細」として`StationLayerPopoverContent`
 * （モーダルの中身と同じコンポーネント。全10駅がoperatorExplorerを持つため、実質的には
 * `StationOperatorExplorer`がそのまま表示される）をそのまま埋め込むようにした。これにより、
 * 事業者選択・「もし、この駅で」の実際のシナリオ選択（4ケース）まで含めて、地図の下にそのまま
 * 表示されるようになったため、旧「選んだ駅の概要」（簡易版）と、旧「もし、この駅で電車が
 * 止まったら」カード（最初のシナリオだけの要約）はいずれも重複になり削除した。「もし、この駅で」
 * セクション自体の見た目（StationOperatorExplorer.module.cssの`.ifHereSection`）は、共通の
 * 「もし、ここで」カード（MoshiCard）と同じオレンジ系の枠・背景・タイトル書体に変更した
 * （中のシナリオ選択ボタン自体はこのページ固有の操作のため、そのまま残している）。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`7章の指示に沿い、次を変更した。
 * - 導入文（pageLead）を指示書7.1の文面に差し替えた。
 * - 地図前の案内文（sectionLead）を指示書7.2の短い一文「オレンジの駅マークを押してください。」に
 *   変更した（従来ここにあった「駅を選ぶと、その駅をつくり、守っている事業者への入口が開きます。」
 *   は、指示書7.2の指示どおり、下の「未選択時のプレースホルダー文」側へ移した）。
 * - 未選択時のプレースホルダー文（detailEmpty）を、指示書7.2が明示した置き換え文
 *   「駅を選ぶと、その駅をつくり、守る事業者と、公式情報への入口が開きます。」に差し替えた。
 *
 * 【2026-08-24追記（44回目改修）】すみれさんから4件のご依頼があった。
 * - 「地図から駅を選ぶ」直下の案内文「オレンジの駅マークを押してください。」に、実際の地図上の
 *   駅バッジ（RouteMap.tsx、22px・白背景・オレンジ2.5px枠・横棒3本）を縮小して再現したミニアイコン
 *   （`StationMarkIcon`）を文中に埋め込んだ。
 * - タイトル「駅を観る」と同じ高さに、オレンジ色・下線付き・太字のリンク「もし、駅で、電車で」を
 *   新設した。押すと、選択中の駅の「もし、この駅で」セクション（`StationOperatorExplorer.tsx`の
 *   id="station-ifhere-section"）へスクロールする。このセクションは開閉トグルを持たず（駅を選ぶと
 *   常に表示されている）、slope・water・constructionページのような「開く」操作は不要なため行わない。
 *   まだ駅を選んでいないときはこのセクション自体が存在しないため、代わりに「選んだ駅の詳細」
 *   （id="station-detail-section"、駅を選ぶよう促すプレースホルダー文が表示されている）へ
 *   スクロールする（`handleJumpToMoshi`）。
 * - ページ最下部に、オレンジ色の案内文「利用する駅を観て、もしもを考えよう」を追加した。
 */

/** 「選んだ駅の詳細」セクションのid。駅未選択時はここへスクロールする（44回目改修で新規追加） */
const STATION_DETAIL_SECTION_ID = "station-detail-section";
/** 「もし、この駅で」セクションのid。StationOperatorExplorer.tsx側で付与している（44回目改修） */
const STATION_IFHERE_SECTION_ID = "station-ifhere-section";

/**
 * 地図上の実際の駅バッジ（RouteMap.tsx、22px・白背景・オレンジ2.5px枠・横棒3本）を、文中に
 * 埋め込めるミニサイズで再現したアイコン（44回目改修で新規追加）。新しい見た目を作るのではなく、
 * 既存のバッジの見た目（色・形）をそのまま縮小しているだけで、実際の地図上のバッジと矛盾しない。
 */
function StationMarkIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 22 22"
      aria-hidden="true"
      focusable="false"
      className={styles.stationMarkIcon}
    >
      <rect x="1.5" y="1.5" width="19" height="19" rx="5" fill="#ffffff" stroke="#e07b12" strokeWidth="2.2" />
      <rect x="5" y="8.2" width="12" height="1.8" rx="0.9" fill="#e07b12" />
      <rect x="5" y="11.1" width="12" height="1.8" rx="0.9" fill="#e07b12" />
      <rect x="5" y="14" width="12" height="1.8" rx="0.9" fill="#e07b12" />
    </svg>
  );
}

/**
 * タイトル脇の「もし、駅で、電車で」リンクのクリックハンドラ（44回目改修で新規追加）。
 * 「もし、この駅で」セクション（station-ifhere-section）は開閉トグルを持たない常時表示のため、
 * slope・water・constructionページと異なり「開く」操作は行わず、スクロールのみ行う。駅未選択で
 * このセクション自体が存在しない場合は、代わりに「選んだ駅の詳細」（station-detail-section、
 * 駅を選ぶよう促す文が表示されている）へスクロールする。
 */
function handleJumpToMoshi(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const target =
    document.getElementById(STATION_IFHERE_SECTION_ID) ?? document.getElementById(STATION_DETAIL_SECTION_ID);
  target?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export default function StationsPage() {
  // 【2026-08-22追記（31回目改修）】RouteMap側の駅バッジ選択状態を、このページでも追跡するための
  // state。RouteMapの`onStationSelect`コールバックで更新する。
  // 【2026-08-22追記（32回目改修）】32回目改修で`stationOverlayDisplay="none"`に変更したため、
  // RouteMap内部はもうモーダルを表示しない。選択された駅の実際の中身（事業者選択・「もし、この
  // 駅で」）は、このページ自身が地図の直後に`StationLayerPopoverContent`として描画する。
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  // RouteMap.onStationSelectは、駅を選んだときはID、選択が解除された（Escapeキー等）ときはnullを
  // 渡してくる。ここでnullを無視することで、地図の下の「選んだ駅の詳細」は選び直すまで残るように
  // している（すみれさんのご指摘「地図だけでページが終わらないようにする」への対応、31回目改修）。
  const handleStationSelect = (id: string | null) => {
    if (id) setSelectedStationId(id);
  };
  const selectedStation = selectedStationId
    ? (stationLayerStructure.stations.find((s) => s.id === selectedStationId) ?? null)
    : null;

  const focusBounds: LngLatBoundsLike = useMemo(() => {
    // 座標が未確定（緯度経度が地図サービス間で食い違い、null のまま保存されている）駅は
    // 表示範囲の計算からは除外する（バッジ自体はRouteMap側で別途扱う）。
    const lats: number[] = [];
    const lngs: number[] = [];
    for (const s of stationLayerStructure.stations) {
      if (s.latitude !== null && s.longitude !== null) {
        lats.push(s.latitude);
        lngs.push(s.longitude);
      }
    }
    if (lats.length === 0) {
      return [
        [139.68, 35.68],
        [139.76, 35.75],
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
          <div className={styles.titleRow}>
            <h1 className={styles.pageTitle}>駅を観る</h1>
            {/*
              【2026-08-24追記（44回目改修）】タイトルと同じ高さに、下の「もし、この駅で」への
              ショートカットリンクを新設した（すみれさんのご依頼）。
            */}
            <a href={`#${STATION_IFHERE_SECTION_ID}`} className={styles.moshiJumpLink} onClick={handleJumpToMoshi}>
              もし、駅で『もしも』が起きたら
            </a>
          </div>
          <p className={styles.pageLead}>
            一つの駅を、複数の鉄道会社がつくり、守っていることがあります。
            <br />
            駅を選び、各社の構内図や安全への取り組みを覗いてみます。
          </p>
        </header>

        <section className={styles.mapSection} aria-label="対象10駅の地図">
          <h2 className={styles.blockHeading}>地図から駅を選ぶ</h2>
          <p className={styles.sectionLead}>
            地図上の
            <StationMarkIcon />
            オレンジの駅マークを押してください。
          </p>
          <RouteMap
            route={null}
            currentPosition={null}
            bearingDeg={0}
            focusBounds={focusBounds}
            mapTitle="対象10駅の位置。駅バッジを選ぶと詳細が開く"
            highlightLine="all"
            mapLayers={NEUTRAL_MAP_LAYER_STATE}
            showRailLines
            stationBadgeFilter="all"
            onStationSelect={handleStationSelect}
            stationOverlayDisplay="none"
          />
        </section>

        {/*
          【2026-08-22追記（32回目改修）】「駅を選ぶとでるカードは、地図の下に表示してほしい」
          というご指摘に対応。旧「選んだ駅の概要」（簡易版）はここでは使わず、モーダルの中身と
          同じ`StationLayerPopoverContent`（全10駅がoperatorExplorerを持つため、実質的には
          StationOperatorExplorerが表示される）を地図の直後にそのまま埋め込む。
        */}
        <section className={styles.detailSection} id={STATION_DETAIL_SECTION_ID} aria-label="選んだ駅の詳細">
          {!selectedStation ? (
            <p className={styles.detailEmpty}>駅を選ぶと、その駅をつくり、守る事業者と、公式情報への入口が開きます。</p>
          ) : (
            <StationLayerPopoverContent station={selectedStation} />
          )}
        </section>

        {/*
          【2026-08-24追記（44回目改修）】ページ最下部のオレンジの案内文（すみれさんのご依頼）。
        */}
        <p className={styles.bottomCallout}>いつもの駅で、もしもを考える</p>

        <SiteFooter />
      </main>
    </div>
  );
}
