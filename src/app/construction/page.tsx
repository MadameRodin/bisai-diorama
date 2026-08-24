"use client";

import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import type { LngLatBoundsLike } from "maplibre-gl";
import RouteMap from "@/components/RouteMap";
import RoadworkListPanel from "@/components/RoadworkListPanel";
import KnownConstructionProjectCard from "@/components/KnownConstructionProjectCard";
import MoshiCard from "@/components/MoshiCard";
import SiteFooter from "@/components/SiteFooter";
import {
  chomePolygons,
  roadworkConstructions,
  wardBoundaries,
  kanjo51ProjectCrosswalk,
} from "@/data";
import type { ChomePolygonFeature } from "@/data/rawTypes";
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
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`8章の指示に沿い、次を変更した。
 * - 導入文（pageLead）を指示書8.1の文面に差し替えた（「工事の期間だけでなく、街の何を守る工事
 *   なのかを確かめます」という、データがリアルタイムでないのに現在進行形で語っていた旧文面をやめた）。
 * - 絞り込みが機能しない旨の注記から、開発者向けの言葉「受け皿のみ」「分類データが整っていない」を
 *   削除し、利用者向けの言い方に差し替えた。
 * - 文京区モードの地図の`mapTitle`（スクリーンリーダー等に読み上げられるアクセシビリティ名）から
 *   「未取得」という言葉を削除した。
 * - 「今、確認できている工事情報」の長い説明文を、指示書8.4が指定する短い開閉式ガイド
 *   「この地図で分かること」に置き換えた（内部の確からしさバッジ〔StatusBadge〕・南池袋二丁目側の
 *   座標調査経緯など、開発者向けの詳しい説明は本文からは外し、要点のみ残した）。
 * - 「詳細表示に必要な項目（受け皿・他の工事用）」セクション（確認済み／確認中／未取得を項目ごとに
 *   並べた開発チェック表そのもの）を主画面から削除した（指示書8.3が名指しで削除対象とした表）。
 *
 * 【2026-08-22追記（36回目改修）】文京区モードに、町丁目代表点（`areaPoint`）を使った地図の丸印を
 * 追加した（`BUNKYO_POINT_FEATURES`）。`focusBounds`も表示モードに応じて計算するよう変更した。
 * 詳細は`BunkyoConstructionPanel.tsx`のコメント・本ログ§2026-08-22（36回目）参照。
 *
 * 【2026-08-22追記（37回目改修）】すみれさんのご要望「区分を文京区・新宿区・豊島区に変える」
 * 「一覧で選んで地図で確認できるようにする」に対応。区での絞り込みは`BunkyoConstructionPanel`側に
 * 実装（このファイルでの変更はなし）。「一覧→地図」の連動は、`BunkyoConstructionPanel`の`onSelect`と
 * `RouteMap`の新しい`focusPointId`prop（地図をその地点へ寄せ、マーカーを強調表示する）を、既存の
 * `bunkyoFocusId`状態でつなぐ形で実装した（「地図→一覧」の`focusId`と同じ状態を使い回している）。
 *
 * 【2026-08-23追記（38回目改修）】すみれさんから、東京都建設局「23区内 都道の路上工事情報」の公式CSV
 * （ローカルファイルとしてご提供いただいた実データ、全753件）をメインデータとして使うようご指示が
 * あった。文京区・新宿区・豊島区にまたがる120件を`RoadworkListPanel`（新規）として追加し、文京区モードの
 * 地図直下・メイン一覧の位置に配置した。このCSVには緯度経度がないため地図には表示せず、一覧のみで
 * 提供する（実装条件7〜9）。従来の`BunkyoConstructionPanel`（文京区9件、地図の丸印と連動する一覧）は
 * 「メイン一覧」の位置づけから外し（実装条件11）、`RoadworkListPanel`の下に「地図に丸印がある工事」
 * として補助的に配置し直した。地図・`BUNKYO_POINT_FEATURES`・`bunkyoFocusId`の仕組み自体は変更していない。
 * 詳細は`RoadworkListPanel.tsx`のコメント・本ログ§2026-08-23（38回目）を参照。
 *
 * 【2026-08-23追記（40回目改修）】すみれさんご提供の`tokyo_3wards_chome_polygons.geojson`
 * （新宿区・豊島区・文京区、合計304町丁目）を、文京区モードの「町丁目選択レイヤー」として追加した。
 * 個別の代表マーカーではなく、町丁目ポリゴンをクリックして関連工事を絞り込む方式に変更している。
 * これに伴い、次の変更を行った。
 * - 旧`BUNKYO_POINT_FEATURES`（`bunkyoConstructions.mappable`の町丁目代表点の丸印）を廃止し、
 *   `CHO_POLYGON_FEATURES`（304町丁目のポリゴン）に置き換えた。
 * - 旧`bunkyoFocusId`（丸印↔`BunkyoConstructionPanel`一覧の連動）を廃止し、`mapAreaCode`
 *   （地図で選んだ町丁目のarea_code）・`listHighlightAreaCodes`（一覧で選んだ工事に関連する
 *   town area_code、地図側の強調に使う）の2つの状態に置き換えた。
 * - `BunkyoConstructionPanel`（文京区9件の固定データ、丸印と連動する一覧）は、すみれさんの
 *   ご判断（「新方式に統合し、丸印は廃止」）により、このページでの使用を終了した
 *   （コンポーネント自体・`bunkyo_constructions.json`は削除せず、他ページからも参照していないため
 *   単純に未使用のまま残している）。
 * - `RoadworkListPanel`は、地図で選んだ町丁目（`focusAreaCode`）による絞り込みと、一覧の工事を
 *   選んだときに関連する町丁目を地図上で強調する（`onRecordAreaHighlight`）双方向連動に対応した
 *   （詳細は`RoadworkListPanel.tsx`のコメント参照）。
 * - focusBoundsのbunkyoモードは、廃止した`BUNKYO_POINT_FEATURES`の代わりに、文京区の町丁目
 *   ポリゴン（`chomePolygons`のcity==="文京区"のもの）の全頂点から算出するよう変更した。
 * - すみれさんご指定の必須注記「色の付いた範囲は、公開住所に含まれる町丁目です。工事の正確な
 *   施工場所・施工範囲を示すものではありません。」と出典（CODH／e-Stat、CC BY 4.0）を、
 *   地図の直下に常時表示するようにした。
 *
 * 【2026-08-24追記（43回目改修）】すみれさんご提供の`construction_project_crosswalk_kanjo5_1.json`
 * （環状第5の1号線〈雑司ヶ谷Ⅱ期〉の公式事業資料と、路上工事CSVの該当2件〈明治通り・目白通り〉の照合結果）
 * を受け、次の変更を行った。
 * - 「文京区で見渡す｜知りたかった工事」のサンプル切替（`constructionMode`）を廃止した。旧
 *   「知りたかった工事」モードが持っていた地図マーカー2点・工事中概略範囲ポリゴン・覗き窓
 *   （`MapPeepholeOverlay`＋`ConstructionDetailPanel`）は、すみれさんのご確認（「新しいカードに置き換え、
 *   旧体験は削除してよい」）により削除した。`ConstructionDetailPanel.tsx`・
 *   `kanjo5_1_approx_construction_area.json`自体は削除せず、他から参照されない未使用ファイルとして残している
 *   （`bunkyo_constructions.json`等、既存の未使用データファイルと同じ扱い）。
 * - 代わりに、区フィルター（すべて／新宿区／豊島区／文京区）の右端に5番目の選択肢「知りたかった工事」
 *   （`wardFilter: "known"`）を追加した（すみれさんのご確認「単一選択のピルのまま」）。これを選ぶと、
 *   `RoadworkListPanel`（CSV一覧）の代わりに新設の`KnownConstructionProjectCard`を表示する。
 * - `KnownConstructionProjectCard`は、CSV中の該当2件を「同一契約工事と断定せず」個別に紹介し、
 *   「公式事業資料と照合」バッジ・「この事業を知る」（`project_hub`へのリンク）・「いま何をつくっている？」
 *   「なぜ、この工事をする？」・個別工区との正式な紐付けが未確認である旨の注記・出典の折りたたみを表示する。
 *   表示する文言・リンクはすべて`construction_project_crosswalk_kanjo5_1.json`の値をそのまま使い、
 *   新しい事実や工事位置は補完・推測していない（地図側のポリゴン強調も追加していない）。
 * - 地図（`RouteMap`）に渡す`wardFilter`は、`wardFilter === "known"`のときは`"all"`に読み替える
 *   （`routeMapWardFilter`）。「知りたかった工事」を選んでも、町丁目ポリゴンの表示自体は変えない
 *   （関連する町丁目を新たに強調表示する仕組みは、架空の位置補完にあたるため追加していない）。
 */

/**
 * 町丁目選択レイヤー（choPolygons。2026-08-23、40回目改修で新規追加）。すみれさんご提供の
 * `tokyo_3wards_chome_polygons.geojson`（`@/data`の`chomePolygons`、304町丁目）から、
 * `RouteMap`の`choPolygons`prop用データを組み立てる。1町丁目につき1エントリとし、
 * Polygon/MultiPolygonいずれもすべてのリングを`rings`にまとめる（新宿区山吹町のみMultiPolygon＝
 * 2つの離れた区域。他は単純なPolygon）。
 */
function ringsOfChomeFeature(feature: ChomePolygonFeature): [number, number][][] {
  return feature.geometry.type === "Polygon" ? feature.geometry.coordinates : feature.geometry.coordinates.flat();
}

/**
 * 【2026-08-23追記（41回目改修）】すみれさんのご依頼「工事が含まれる丁目ポリゴンはあらかじめ色を
 * つけてほしい」に対応するため、各町丁目に実際に関連工事（`relatedAreaCodes`にそのarea_codeを含む
 * `roadworkConstructions`のレコード）が1件以上あるかどうかを、既存データから機械的に求める
 * （新しい判定基準・架空の分類を作るのではなく、すでにあるrelatedAreaCodesを数えるだけ）。
 */
const AREA_CODES_WITH_CONSTRUCTION = new Set(
  roadworkConstructions.records.flatMap((r) => r.relatedAreaCodes)
);

const CHO_POLYGON_FEATURES = chomePolygons.features.map((f) => ({
  areaCode: f.properties.area_code,
  name: f.properties.town,
  city: f.properties.city,
  hasConstruction: AREA_CODES_WITH_CONSTRUCTION.has(f.properties.area_code),
  rings: ringsOfChomeFeature(f),
}));

/** area_code→町丁目のproperties（区名・町丁目名等）の対応表。選択中の町丁目名の表示に使う */
const CHO_POLYGON_BY_AREA_CODE = new Map(chomePolygons.features.map((f) => [f.properties.area_code, f.properties]));

/**
 * 区（新宿区・豊島区・文京区）の外枠線（41回目改修で新規追加）。`wardBoundaries`
 * （304町丁目ポリゴンをturf.dissolve()で区単位に結合したもの、`scripts/generate_ward_boundaries.mjs`
 * で生成）を、`RouteMap`の`wardOutlines`prop用データに変換する。
 */
const WARD_OUTLINE_FEATURES = wardBoundaries.wards.map((w) => ({
  city: w.city,
  rings: w.rings,
}));

/**
 * ページ上部の区フィルター（41回目改修で新規追加）。すみれさんのご依頼
 * 「文京でさがす　知りたかった工事　→　すべて　新宿区　豊島区　文京区　絞り込み」に対応。
 * 【2026-08-24追記（43回目改修）】5番目の選択肢「知りたかった工事」（`"known"`）を追加した。
 * すみれさんのご確認どおり、他の区フィルターと同じ単一選択のピル列の右端に置く。
 */
const WARD_FILTER_OPTIONS = ["all", "新宿区", "豊島区", "文京区", "known"] as const;
type WardFilterValue = (typeof WARD_FILTER_OPTIONS)[number];
const WARD_FILTER_LABELS: Record<WardFilterValue, string> = {
  all: "すべて",
  新宿区: "新宿区",
  豊島区: "豊島区",
  文京区: "文京区",
  known: "知りたかった工事",
};

/** 「もし、いつもの通路が工事中だったら」カード（MoshiCard）のスクロール先id（44回目改修で新規追加） */
const CONSTRUCTION_MOSHI_CARD_ID = "construction-moshi-card";

/**
 * タイトル脇の「もし、いつもの通路が」リンクのクリックハンドラ（44回目改修で新規追加、
 * slope/page.tsxのhandleJumpToMoshiと同じ考え方）。このページのMoshiCardは既定のコンポーネントを
 * そのまま使っており、開閉状態は内部のReact stateのため、外から強制的に開くために、カード内の
 * 開閉ボタン（DOM上は1つだけ）をDOM経由で見つけてクリックする。
 */
function handleJumpToMoshi(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const card = document.getElementById(CONSTRUCTION_MOSHI_CARD_ID);
  if (!card) return;
  const toggleButton = card.querySelector("button");
  if (toggleButton && toggleButton.getAttribute("aria-expanded") === "false") {
    toggleButton.click();
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      card.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

export default function ConstructionPage() {
  // 【2026-08-23追記（40回目改修）】地図で選んだ町丁目のarea_code（町丁目選択レイヤー）。
  // RoadworkListPanelの絞り込み（focusAreaCode）と、地図のオレンジ強調（highlightedAreaCodes）の
  // 両方の基準になる。旧bunkyoFocusId（丸印↔BunkyoConstructionPanel一覧の連動）を置き換えた。
  const [mapAreaCode, setMapAreaCode] = useState<string | null>(null);
  // 一覧側で工事を選んだとき、その工事に関連する町丁目のarea_code（0〜2件）。地図の強調表示に使う。
  // 空配列のときは、mapAreaCode（地図で選んだ町丁目そのもの）を代わりに強調する。
  const [listHighlightAreaCodes, setListHighlightAreaCodes] = useState<string[]>([]);
  // 【2026-08-23追記（41回目改修）】区フィルター（すべて／新宿区／豊島区／文京区／知りたかった工事）。
  // 地図の町丁目ポリゴンの表示・非表示（RouteMapのwardFilter）と、下の一覧の絞り込みの両方に、
  // 同じ値をそのまま渡す（別々に管理すると地図と一覧の絞り込みがずれるため）。
  const [wardFilter, setWardFilter] = useState<WardFilterValue>("all");

  // 区フィルターを変えたとき、選択中の町丁目がその区に含まれなくなる場合は選択を解除する
  // （地図から消えた町丁目の絞り込みが一覧側にだけ残ってしまうのを避けるため）。
  const handleWardFilterChange = (value: WardFilterValue) => {
    setWardFilter(value);
    if (value !== "all" && mapAreaCode) {
      const city = CHO_POLYGON_BY_AREA_CODE.get(mapAreaCode)?.city;
      if (city !== value) {
        setMapAreaCode(null);
        setListHighlightAreaCodes([]);
      }
    }
  };

  // 【操作】2「町丁目を押したらオレンジ色で強調する」。地図で新しい町丁目を選んだときは、
  // 一覧側の強調（listHighlightAreaCodes）が古い選択を引きずらないようリセットする。
  const handleChoPolygonSelect = (areaCode: string) => {
    setMapAreaCode(areaCode);
    setListHighlightAreaCodes([]);
  };

  const handleClearAreaFocus = () => {
    setMapAreaCode(null);
    setListHighlightAreaCodes([]);
  };

  // 【操作】5・6：一覧の工事を選ぶと、関係するすべての町丁目の面を地図上で強調する。
  // 一覧側の強調が指定されている間はそれを優先し、なければ地図で選んだ町丁目自身を強調する。
  const highlightedAreaCodes = listHighlightAreaCodes.length > 0 ? listHighlightAreaCodes : mapAreaCode ? [mapAreaCode] : [];
  const mapAreaName = mapAreaCode ? (CHO_POLYGON_BY_AREA_CODE.get(mapAreaCode)?.town ?? null) : null;
  const mapAreaConstructionCount = mapAreaCode
    ? roadworkConstructions.records.filter((r) => r.relatedAreaCodes.includes(mapAreaCode)).length
    : 0;
  // 【2026-08-24追記（43回目改修）】「知りたかった工事」ピルを選んでいる間も、地図の町丁目ポリゴンは
  // 通常どおり全件表示する（新しい強調・絞り込みを地図側に追加しない）。RouteMapのwardFilterには
  // "known"という値自体を渡さない（RouteMap側が知らない値のため）。
  const routeMapWardFilter = wardFilter === "known" ? "all" : wardFilter;

  const focusBounds: LngLatBoundsLike = useMemo(() => {
    const lats: number[] = [];
    const lngs: number[] = [];
    // 文京区の町丁目ポリゴンの全頂点から初期表示範囲を算出する（40回目改修）。新宿区・豊島区の
    // 町丁目もchomePolygonsには含まれるが、初期表示は従来どおり文京区中心のままにするため、
    // 文京区のポリゴンだけを対象にしている。
    for (const f of chomePolygons.features) {
      if (f.properties.city !== "文京区") continue;
      for (const ring of ringsOfChomeFeature(f)) {
        for (const [lng, lat] of ring) {
          lats.push(lat);
          lngs.push(lng);
        }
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
          <div className={styles.titleRow}>
            <h1 className={styles.pageTitle}>工事を覗く</h1>
            {/*
              【2026-08-24追記（44回目改修）】タイトルと同じ高さに、下の「もし、いつもの通路が
              工事中だったら」カードへのショートカットリンクを新設した（すみれさんのご依頼）。
            */}
            <a
              href={`#${CONSTRUCTION_MOSHI_CARD_ID}`}
              className={styles.moshiJumpLink}
              onClick={handleJumpToMoshi}
            >
              もし、いつもの道が通れなかったら
            </a>
          </div>
          <p className={styles.pageLead}>
            いつもの道で見かけた工事は、何のため？
            <br />
            道路、下水道、水道、電気、交通。街をつくり、守る工事を、公開情報から覗いてみます。
          </p>
        </header>

        {/*
          【2026-08-23追記（41回目改修）】区フィルター（すべて／新宿区／豊島区／文京区）。すみれさんの
          ご依頼「文京でさがす　知りたかった工事　→　すべて　新宿区　豊島区　文京区　絞り込み」に対応。
          地図の直上に置き、地図の町丁目ポリゴンの表示と、下の一覧の絞り込みを同時に切り替える。
          【2026-08-24追記（43回目改修）】旧「文京区で見渡す｜知りたかった工事」のサンプル切替
          （モードボタン）は廃止し、この区フィルターの右端に「知りたかった工事」を5番目の選択肢として
          統合した（単一選択のピル。すみれさんのご確認どおり）。
        */}
        <div className={styles.wardFilterRow} role="group" aria-label="区で絞り込む">
          {WARD_FILTER_OPTIONS.map((w) => (
            <button
              key={w}
              type="button"
              className={styles.wardFilterButton}
              aria-pressed={wardFilter === w}
              onClick={() => handleWardFilterChange(w)}
            >
              {WARD_FILTER_LABELS[w]}
            </button>
          ))}
        </div>

        <section className={styles.mapSection} aria-label="文京区の工事地図">
          <p className={styles.mapCaption}>
            町丁目を選ぶと、その住所を含む工事へ下の一覧が絞り込まれます。下の一覧で工事を選んでも、
            関係する町丁目が地図上で強調されます。
          </p>
          <RouteMap
            route={null}
            currentPosition={null}
            bearingDeg={0}
            focusBounds={focusBounds}
            mapTitle="新宿区・豊島区・文京区の町丁目（工事の住所に含まれる区画。工事そのものの場所ではありません）"
            highlightLine="all"
            mapLayers={NEUTRAL_MAP_LAYER_STATE}
            showRailLines={false}
            // 【2026-08-22追記（34回目改修）】すみれさんのご指摘「地下鉄や駅の出入り口が残っているから
            // 消して」に対応し、駅の階層図バッジ（工事情報つきの4駅にオレンジ角丸四角バッジを出す仕組み）
            // を非表示にした。もともと文京区の実データが揃うまでの仮の導線だったため、今回の文京区モード
            // 実装（§2026-08-22（34回目）参照）で正式な工事マーカーに置き換わった。
            stationBadgeFilter="none"
            choPolygons={CHO_POLYGON_FEATURES}
            onChoPolygonSelect={handleChoPolygonSelect}
            highlightedAreaCodes={highlightedAreaCodes}
            wardOutlines={WARD_OUTLINE_FEATURES}
            wardFilter={routeMapWardFilter}
          />
          {/*
            すみれさんご指示の必須注記・出典表示。地図の直下に常時表示する（【重要】欄・
            「地図直下に以下を表示してください」の指定どおり）。
          */}
          <div className={styles.choPolygonDisclosure}>
            <p className={styles.choPolygonCaption}>
              色の付いた範囲は、公開住所に含まれる町丁目です。
              工事の正確な施工場所・施工範囲を示すものではありません。
            </p>
            <p className={styles.choPolygonSource}>
              出典：『国勢調査町丁・字等別境界データセット』（CODH作成）
              「令和2年国勢調査町丁・字等別境界データ」（e-Stat）を加工、CC BY 4.0
            </p>
          </div>
          {/* 【操作】3：選択した町丁目名と関連工事件数を表示する */}
          {mapAreaCode ? (
            <div className={styles.choPolygonSummary}>
              <span>
                選んだ町丁目：{mapAreaName}（関連工事{mapAreaConstructionCount}件）
              </span>
              <button
                type="button"
                className={styles.choPolygonSummaryClearButton}
                onClick={handleClearAreaFocus}
              >
                選び直す
              </button>
            </div>
          ) : (
            <p className={styles.choPolygonSummaryEmpty}>
              地図の町丁目を選ぶと、ここに町丁目名と関連する工事の件数が表示されます。
            </p>
          )}
        </section>

        {/*
          【2026-08-23追記（40回目改修）】町丁目選択レイヤーの追加に伴い、RoadworkListPanel
          （CSV由来120件のメイン一覧）を地図の町丁目選択と双方向に連動させた
          （focusAreaCode：地図→一覧の絞り込み、onRecordAreaHighlight：一覧→地図の強調）。
          旧`BunkyoConstructionPanel`（文京区9件、丸印と連動する一覧）は、すみれさんのご判断
          （「新方式に統合し、丸印は廃止」）によりこのページでの使用をやめた。
          【2026-08-24追記（43回目改修）】区フィルターで「知りたかった工事」を選んでいるときは、
          CSV一覧の代わりに、環状第5の1号線（雑司ヶ谷Ⅱ期）の公式事業資料と照合した専用カード
          （KnownConstructionProjectCard）を表示する。
        */}
        {wardFilter === "known" ? (
          <KnownConstructionProjectCard crosswalk={kanjo51ProjectCrosswalk} />
        ) : (
          <RoadworkListPanel
            focusAreaCode={mapAreaCode}
            focusAreaName={mapAreaName}
            onClearAreaFocus={handleClearAreaFocus}
            onRecordAreaHighlight={setListHighlightAreaCodes}
            wardFilter={wardFilter}
          />
        )}

        <details className={styles.aboutDetails}>
          <summary className={styles.aboutSummary}>この地図で分かること</summary>
          <div className={styles.aboutBody}>
            <p>
              東京都などが公開した資料から、工事の目的、事業者、期間、記載された住所を紹介します。
              位置が正確に確認できない工事は、町丁目単位または一覧で示します。
            </p>
            <p>
              すべての工事、緊急工事、現在の通行規制を網羅するものではありません。現地の案内と
              事業者の最新情報を確認してください。
            </p>
          </div>
        </details>

        <div className={styles.moshiWrapper}>
          <MoshiCard
            id={CONSTRUCTION_MOSHI_CARD_ID}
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
