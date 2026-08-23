"use client";

import { useEffect, useRef, useState } from "react";
import { Map as MaplibreMap, Marker, NavigationControl, Popup, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { RawWalkingRoute, ElevationBand } from "@/data/rawTypes";
import { contourWards, contourTokyo, railNetwork, tokyoBoundary, hydrologyWards, stationLayerStructure } from "@/data";
import StationLayerPopoverContent from "./StationLayerPopover";
import { elevationFillColor, COLOR_STOPS, OVERFLOW_COLOR } from "@/lib/elevationColor";
import { FLOOD_DEPTH_STOPS, hazardStopColor } from "@/lib/hazardLegend";
import type { LineModeKey } from "./LineModeToggle";
import type { MapLayerState, HazardLayerState } from "./MapLayerToggle";
import styles from "./RouteMap.module.css";

interface Props {
  /**
   * 徒歩ルート。null の場合、徒歩ルートの線・地点の丸印・現在地の矢印マーカーはいずれも
   * 描画しない（14回目改修で追加。都電コースのように、進み具合〔progress〕で辿る
   * 実測ルートデータを持たない「路線図だけを見る」コースで使う）。
   */
  route: RawWalkingRoute | null;
  /** route が null のときは、現在地マーカーも表示しないため未使用（null可） */
  currentPosition: { longitude: number; latitude: number } | null;
  /** 進行方向（真北0度、時計回り）。現在地マーカーをこの向きに回転させる */
  bearingDeg: number;
  /**
   * route が null のときの初期表示範囲（14回目改修で追加）。route がある場合は
   * ルートの範囲を自動計算するため無視される。
   */
  focusBounds?: LngLatBoundsLike;
  /** route が null のとき、地図の読み上げ用説明文の冒頭に使う代替タイトル（14回目改修で追加） */
  mapTitle?: string;
  /** 移動手段切替で選ばれている路線。"all"以外なら、その路線を強調しそれ以外を控えめにする */
  highlightLine: LineModeKey;
  /** 参考等高線・標高の色分け・ハザードマップ各レイヤーの表示/非表示 */
  mapLayers: MapLayerState;
  /**
   * 鉄道路線（色付きの線）を表示するか（13回目改修で追加）。
   * 「6テーマ」構成で、テーマ「交通の上下」が選ばれているときだけtrueになる。
   * falseのときも、各路線の駅の丸印マーカー自体は（基本の道案内として）常に表示する。
   */
  showRailLines: boolean;
  /**
   * 「駅の階層図」バッジ（StationLayerPopover）の出し方（13回目改修で追加）。
   * "all"：対象10駅すべて（テーマ「交通の上下」）／
   * "constructionOnly"：工事情報がある駅のみ（テーマ「今とこれからの工事」）／
   * "none"：非表示（それ以外のテーマ・テーマ未選択時）
   */
  stationBadgeFilter: "all" | "constructionOnly" | "none";
  /**
   * 汎用の地点マーカー（2026-08-21、水を学ぶ・工事を覗くページの覗き窓サンプル反映で追加）。
   * 「駅の階層図」バッジ（stationLayerStructure固定）とは別枠で、呼び出し側が任意の地点を渡せる。
   * 選択状態・覗き窓の中身の描画はRouteMap側では持たず、`onPointFeatureSelect`で呼び出し側に通知する
   * だけにとどめる（既存の駅バッジ〔RouteMap内で完結〕とは意図的に責務を分けている）。
   */
  pointFeatures?: {
    id: string;
    longitude: number;
    latitude: number;
    label: string;
    /**
     * confirmed=実測・公式に近い座標／estimated=概算地点（見た目を点線境界にして区別する）／
     * 【2026-08-22追記（36回目改修）】area=町丁目代表点など、工事そのものの位置ではなく
     * 住所が含まれる地域の目安点（小さく・半透明の丸で表示し、確定/概算のピンと明確に区別する）
     */
    variant: "confirmed" | "estimated" | "area";
    /** variant="area"のときの塗り色（種類ごとの色分け用）。省略時は既定の琥珀色 */
    color?: string;
  }[];
  onPointFeatureSelect?: (id: string) => void;
  /**
   * 【2026-08-22追記（37回目改修）】一覧側（呼び出し側）で選んだ地点のid。変わるたびに、
   * 地図をその地点へ寄せ（flyTo）、対応するマーカーを一時的に強調表示する。「地図の丸印を押して
   * 一覧を探す」だけでなく「一覧で選んで地図で確認する」という逆方向の操作にも対応するために追加した
   * （すみれさんのご要望：文京区の工事が多く、小さな丸印が近接して分かりにくいというフィードバック）。
   */
  focusPointId?: string | null;
  /**
   * 河川ごとの線データ（2026-08-23、39回目改修で新規追加。「水を学ぶ」ページ用）。
   * すみれさんご提供の`tokyo_rivers_mvp.geojson`（`@/data`の`tokyoRiversMvp`）から、
   * 呼び出し側が`river_id`ごとにセグメントをまとめて渡す。旧`riverEntry`（線を直接クリックできず
   * ピン1つが入口だった仕組み）を置き換え、線そのものを河川ごとに直接クリックできるようにする。
   * `labelAnchor`は、その河川の実座標（segmentsに含まれるいずれかの頂点）の中から選んだ点
   * （地図に常時出すラベルピンの位置。新たな座標を作らず、実データ上の点をそのまま使う）。
   */
  riverLines?: {
    riverId: string;
    name: string;
    segments: [number, number][][];
    labelAnchor: [number, number];
  }[];
  onRiverLineSelect?: (riverId: string) => void;
  /** 選択中の河川id（呼び出し側で管理）。nullなら未選択 */
  selectedRiverId?: string | null;
  /**
   * 工事中概略範囲のポリゴン（2026-08-21、27回目改修で追加。「工事を覗く」ページの
   * 環状第5の1号線・雑司が谷用）。すみれさんが手動確認した代表点を囲んだ概略表示であり、
   * 正確な施工境界・通行規制・歩行可能範囲を示すものではない。ポリゴン本体（オレンジ塗り・
   * 破線外周）に加えて、広域表示でも場所が分かるよう常時表示のラベルピンを重心付近に置く。
   */
  constructionAreas?: {
    id: string;
    /** ラベルピンに表示する短い文言（例：「工事中・概略範囲」） */
    displayLabel: string;
    /** 外周（GeoJSON Polygonのリング。閉じた最後の点は含めても含めなくてもよい） */
    ring: [number, number][];
    fillColor: string;
    fillOpacity: number;
    lineColor: string;
  }[];
  onConstructionAreaSelect?: (id: string) => void;
  /**
   * 町丁目選択レイヤー（choPolygons。2026-08-23、40回目改修で新規追加。「工事を覗く」文京区モード用）。
   * すみれさんご提供の`tokyo_3wards_chome_polygons.geojson`（`@/data`の`chomePolygons`）から、
   * 呼び出し側が1町丁目＝1エントリの形に変換して渡す（Polygon/MultiPolygonいずれも、内包する
   * すべてのリングを`rings`にまとめてある）。クリック（またはキー操作）でその町丁目のarea_codeを
   * `onChoPolygonSelect`へ通知する。ポリゴンは「公開住所に含まれる町丁目」であり工事の施工範囲では
   * ないため、constructionAreas（実際の工事概略範囲）とは見た目・意味の両方を明確に区別する
   * （constructionAreasのオレンジ破線・塗りとは別スタイル）。
   * `city`は41回目改修で追加（区の外枠線データとの対応付け・`wardFilter`による表示/非表示の判定に使う）。
   * `hasConstruction`も41回目改修で追加：この町丁目を住所に含む工事が1件以上あるかどうかを呼び出し側
   * があらかじめ計算して渡す（すみれさんのご依頼「工事が含まれる丁目ポリゴンはあらかじめ色をつけて
   * ほしい」に対応。ここでは架空の位置づけを作らず、実際に`roadworkConstructions`の`relatedAreaCodes`に
   * 含まれているかどうかだけを見て決める）。
   */
  choPolygons?: {
    areaCode: string;
    name: string;
    city: string;
    hasConstruction: boolean;
    rings: [number, number][][];
  }[];
  onChoPolygonSelect?: (areaCode: string) => void;
  /**
   * 強調表示する町丁目のarea_code一覧（40回目改修で新規追加）。地図で町丁目を選んだとき（1件）、
   * または一覧側で複数町丁目にまたがる工事を選んだとき（複数件）にオレンジ色で強調する。
   * 空配列・未指定のときはどの町丁目も強調しない（通常表示のまま）。
   */
  highlightedAreaCodes?: string[];
  /**
   * 区（新宿区・豊島区・文京区）の外枠線（41回目改修で新規追加）。`choPolygons`と違いクリック対象
   * ではなく、町丁目どうしの細い境界線より太い線で区の外枠だけを目立たせる参考表示。
   * `@/data`の`wardBoundaries`（`chomePolygons`を区単位で結合したもの）から組み立てて渡す。
   */
  wardOutlines?: { city: string; rings: [number, number][][] }[];
  /**
   * `choPolygons`のうち表示する区（41回目改修で新規追加）。"all"のときは全町丁目を表示し、
   * 区名（例："文京区"）が指定されたときはその区の町丁目だけを表示し、他の区の町丁目ポリゴンは
   * 非表示にする（DOM自体は保持したまま`display: none`を切り替えるだけで、作り直しはしない）。
   * すみれさんのご依頼「すべて／新宿区／豊島区／文京区で絞り込み」に対応。
   */
  wardFilter?: string;
  /**
   * 隠れている水の道（暗渠・covered・トンネル区間）のレイヤー（2026-08-23、42回目改修で新規追加。
   * 「水を学ぶ」ページ用）。すみれさんご提供の`hidden_waterways_3wards_mvp.geojson`
   * （`@/data`の`hiddenWaterways`、OpenStreetMap由来、confidence: estimated）から、呼び出し側が
   * 1区間＝1エントリの形に変換して渡す。`riverLines`と違い常時表示ではなく、`showHiddenWaterways`
   * （地図近くのチェックボックス）がtrueのときだけ表示する。既存の河川線（tokyo_rivers_mvp）とは
   * 別のデータ源・別の見た目（濃いグレーの太めの点線）にして混同を避ける。
   */
  hiddenWaterways?: {
    id: string;
    name: string | null;
    waterwayType: string;
    hiddenReasons: string[];
    confidence: string;
    source: string;
    sourceUrl: string;
    warning: string;
    coords: [number, number][];
  }[];
  /** `hiddenWaterways`レイヤーの表示・非表示（42回目改修で新規追加）。地図近くのチェックボックスの状態そのもの。 */
  showHiddenWaterways?: boolean;
  onHiddenWaterwaySelect?: (id: string | null) => void;
  /** 選択中の隠れた水の道のid（呼び出し側で管理）。nullなら未選択（42回目改修で新規追加） */
  selectedHiddenWaterwayId?: string | null;
  /**
   * 「駅の階層図」バッジの選択状態が変わるたびに呼び出し側へ通知する（2026-08-22、31回目改修で追加）。
   * すみれさんの4ページ比較フィードバック「駅を観るページには、地図直後の選択対象の概要領域を追加し、
   * 地図だけでページが終わらないようにしてください」に対応するため。選択中の駅ID（駅を選ぶとID、
   * オーバーレイを閉じる・Escapeで閉じる・背景クリックで閉じるといずれもnull）をそのまま渡す。
   * RouteMap内部のオーバーレイ表示自体（吹き出し）はこれまでどおりこのコンポーネント内で完結させ、
   * 呼び出し側（stations/page.tsx）はこの通知を、地図の下に置く「選んだ駅の概要」カードの
   * 表示だけに使う（選択のロジック自体を二重管理しない）。
   */
  onStationSelect?: (stationId: string | null) => void;
  /**
   * 「駅の階層図」オーバーレイの出し方（2026-08-22、32回目改修で追加）。
   * "modal"（既定）：これまでどおり、RouteMap内部でposition: fixedの覗き窓（背景の幕＋パネル）
   * として表示する。"none"：このオーバーレイ自体を描画しない。すみれさんのご指摘「駅を選ぶと
   * でるカードは、地図の下に表示してほしい」に対応するため、駅を観るページ（/stations）専用に
   * 追加した。"none"のときも駅バッジのクリック自体・`onStationSelect`通知は変わらず動作し、
   * 呼び出し側（stations/page.tsx）が地図の下に自前でカードを表示する。工事を覗くページ等、
   * この値を指定しない既存の呼び出し元は従来どおりモーダル表示のまま。
   */
  stationOverlayDisplay?: "modal" | "none";
}

/** 標高の色分け凡例用：COLOR_STOPSからCSSのlinear-gradient stop文字列を組み立てる */
const legendMinM = COLOR_STOPS[0].elevationM;
const legendMaxM = COLOR_STOPS[COLOR_STOPS.length - 1].elevationM;
const legendGradientStops = COLOR_STOPS.map((stop) => {
  const pct = ((stop.elevationM - legendMinM) / (legendMaxM - legendMinM)) * 100;
  const [r, g, b] = stop.rgb;
  return `rgb(${r},${g},${b}) ${pct.toFixed(1)}%`;
}).join(", ");

/**
 * データに「まとめ帯」（overflowFill、--bandMaxMより高い区域を1枚でまとめて塗った帯）が
 * 含まれているかどうか。含まれている場合のみ、凡例に青紫のスワッチを追加表示する
 * （9回目改修で追加。東京都全体データ（contourTokyo）にのみ現れる想定で、区スコープの
 * contourWardsにはない）。
 */
const hasOverflowBand = (contourTokyo.elevationBands ?? []).some((band) => band.overflowFill);
const overflowBandLowM = (contourTokyo.elevationBands ?? []).find((band) => band.overflowFill)?.elevationLowM;

/**
 * ハザードマップポータルサイト（国土交通省）のタイル定義。
 * 画素データはそのまま表示するだけで加工はしていない（公式データそのもの）。
 * 出典：国土交通省ハザードマップポータルサイト「重ねるハザードマップ」オープンデータ配信
 * （https://disaportal.gsi.go.jp/hazardmap/copyright/opendata.html）
 * ズームレベル2〜17で提供されているため、それに合わせてminzoom/maxzoomを指定している。
 */
const HAZARD_LAYERS: { key: keyof HazardLayerState; id: string; urlTemplate: string }[] = [
  {
    key: "flood",
    id: "hazard-flood",
    urlTemplate: "https://disaportaldata.gsi.go.jp/raster/01_flood_l2_shinsuishin_data/{z}/{x}/{y}.png",
  },
  {
    key: "naisui",
    id: "hazard-naisui",
    urlTemplate: "https://disaportaldata.gsi.go.jp/raster/02_naisui_data/{z}/{x}/{y}.png",
  },
  {
    key: "hightide",
    id: "hazard-hightide",
    urlTemplate: "https://disaportaldata.gsi.go.jp/raster/03_hightide_l2_shinsuishin_data/{z}/{x}/{y}.png",
  },
  {
    key: "tsunami",
    id: "hazard-tsunami",
    urlTemplate: "https://disaportaldata.gsi.go.jp/raster/04_tsunami_newlegend_data/{z}/{x}/{y}.png",
  },
  {
    key: "doseki",
    id: "hazard-doseki",
    urlTemplate: "https://disaportaldata.gsi.go.jp/raster/05_dosekiryukeikaikuiki/{z}/{x}/{y}.png",
  },
  {
    key: "kyukeisha",
    id: "hazard-kyukeisha",
    urlTemplate: "https://disaportaldata.gsi.go.jp/raster/05_kyukeishakeikaikuiki/{z}/{x}/{y}.png",
  },
];

/**
 * 河川・池沼レイヤー（OpenStreetMap由来、10回目改修で追加）の色。
 * 標高の色分けの青（COLOR_STOPSの45m・青、OVERFLOW_COLORの青紫）と混同しないよう、
 * はっきりと「実際の水面」だと分かる、やや濃いめの落ち着いた青にしている。
 */
const RIVER_COLOR = "#2f6f95";
const WATER_BODY_FILL = "#6fb0d4";
const WATER_BODY_STROKE = "#2f6f95";

/**
 * 町丁目選択レイヤー（choPolygons）の配色（41回目改修で新規追加）。
 * すみれさんのご依頼「工事が含まれる丁目ポリゴンはあらかじめ色をつけてほしい」「選択したら
 * 外枠が強調され」に対応するため、3段階に分けている。
 * - 工事なし（デフォルト）：ほぼ見えないごく薄いグレー（境界線だけがうっすら分かる程度）
 * - 工事あり（デフォルト）：淡い琥珀色の塗り。「この町丁目には関連工事がある」がひと目で分かる
 * - 選択中：淡い琥珀色の塗りは維持しつつ、外枠（stroke）をオレンジ・太めにして強調する
 *   （塗りを大きく変えるのではなく、外枠の強調を主にする、というすみれさんのご指定に沿った配色）
 */
const CHO_NO_DATA_FILL = "#8a8a8a";
const CHO_NO_DATA_FILL_OPACITY = "0.06";
const CHO_NO_DATA_STROKE = "#8a8a8a";
const CHO_NO_DATA_STROKE_OPACITY = "0.35";
const CHO_HAS_DATA_FILL = "#e0a458";
const CHO_HAS_DATA_FILL_OPACITY = "0.22";
const CHO_HAS_DATA_STROKE = "#b5793a";
const CHO_HAS_DATA_STROKE_OPACITY = "0.55";
const CHO_SELECTED_STROKE = "#c9600a";
const CHO_SELECTED_STROKE_WIDTH = "3.2";

/** 区（新宿区・豊島区・文京区）の外枠線の色（41回目改修で新規追加）。町丁目の細い境界線より
 * はっきり太く、はっきり濃くして「区の外枠」だと分かるようにする。塗りはしない（線のみ）。 */
const WARD_OUTLINE_COLOR = "#4a4a4a";

/**
 * 隠れている水の道（hiddenWaterways。暗渠・covered・トンネル区間）レイヤーの色
 * （2026-08-23、42回目改修で新規追加）。すみれさんのご指示「濃いグレーの太めの点線」に対応。
 * 常時表示の河川線（RIVER_COLOR、青系）とは全く異なる色にして、実際の水面（河川・池沼）と
 * 「地図データ上は推定でしかない、隠れた水路」を混同しないようにしている。
 */
const HIDDEN_WATERWAY_COLOR = "#454545";
/** 選択中の隠れている水の道の強調色。既存の選択強調色（河川：#1f6fa8、町丁目：CHO_SELECTED_STROKE）と
 * 重複しない、はっきり分かる色にした。 */
const HIDDEN_WATERWAY_SELECTED_COLOR = "#b5793a";

/** 標高を3段階に分け、淡い色を割り当てる（低地・中間・高台）。等高線の代わりの簡易な目安表示。 */
function elevationBandColor(elevationM: number): string {
  if (elevationM < 16) return "#cfe3ee"; // 低地：淡い水色
  if (elevationM < 23) return "#f3ecd9"; // 中間：アイボリー
  return "#f0dfa0"; // 高台：淡い山吹色
}

/**
 * 読みやすさを重視した大きな平面地図。背景タイルは国土地理院「地理院タイル」の淡色地図（pale）。
 *
 * 経緯：当初はOpenFreeMap（ベクタータイル）を試したが、この実行環境・利用者のネットワークからは
 * 一部の外部タイル配信元（tiles.openfreemap.org、overpass-api.de、nlftp.mlit.go.jp等）に
 * 到達できないことが判明した（ネットワーク許可リストの制限）。そのため、過去に実機で表示確認が
 * 取れている地理院タイル配信元（cyberjapandata.gsi.go.jp）をベースにしたまま、
 * 道路・建物の独自ベクターデータや等高線の追加取得は行わず、代わりに
 * 「既に確認済みの実測データ（route/rail_network_n02/station_ground_points）」を
 * ベクターレイヤーとして重ねる方針にした（すみれさんとの合意）。
 *
 * 表示レイヤー（下から順に）：GSI淡色地図（背景・ラスター）／ハザードマップ（国土交通省の公式タイル、
 * MapLayerToggleで選んだものだけ・初期状態はすべて非表示）／標高の色分け（面。国土地理院DEM10Bから
 * 生成。MapLayerToggleでON/OFF可能・初期状態はON）は2つのデータを重ねて描く：まず東京都本土全体の
 * 粗い参考データ（contourTokyo、8回目改修で追加）を描き、その上に対象ルート周辺（新宿区・豊島区・
 * 文京区）の解像度の細かいデータ（contourWards）を重ねる（9回目改修で追加。東京都全体データは
 * 処理コスト対策で粗く間引いているため、対象ルート周辺だけは従来どおりの細かい表示を保つ狙い）／
 * 参考等高線（線。新宿区・豊島区・文京区のみ・同じくDEM10Bから生成。MapLayerToggleでON/OFF可能・
 * 初期状態はOFF）／東京都本土の境界線（濃いグレーの参考の枠。離島は含まない。常時表示・ON/OFF切替
 * なし）／河川・水路・池沼（OpenStreetMap由来、新宿区・豊島区・文京区のみ。MapLayerToggleでON/OFF
 * 可能・初期状態はON。10回目改修で追加、確からしさ区分は一律「推定」）／都電荒川線・副都心線・
 * JR山手線（線種で地上・地下を区別）／各路線の駅・停留場／徒歩ルート／
 * 現在地／ルート地点（標高帯の色分けをした点。数値は断面図側で確認する）。
 * 鉄道路線・徒歩ルート・参考等高線・標高の色分け・東京都境界線・河川水路池沼は、地図の投影座標を
 * SVGのpath（塗りつぶしを含む）として重ねて描く方式にしている（MapLibreのvector「line」レイヤーが
 * 実機の一部環境で描画されない不具合を回避するため）。一方ハザードマップ・背景地図はMapLibreの標準的な
 * raster「raster」レイヤーで、これは背景地図と同様に実機で正常表示を確認済みの描画経路のため、
 * 通常のMapLibreレイヤーとして実装している。
 *
 * 初期表示は徒歩ルートが画面のおよそ8割を占めるように中央寄せでズームする
 * （鉄道路線・駅は重ねて表示されるが、初期ズームの基準にはしない）。この初期表示は8回目改修以降も
 * 変更していない（歩く体験そのものはルート中心のままにする方針）。
 * 「全体表示に戻す」ボタンは、8回目改修から東京都本土の境界線が画面のおよそ9割を占める表示に変更した
 * （すみれさんの指示：「東京都の枠が全部入って9割くらい以上は小さくしなくてもいい」）。
 *
 * 出典：地理院タイル（淡色地図）｜国土地理院／国土数値情報N02-22（鉄道）／
 * ハザードマップポータルサイト（国土交通省、重ねるハザードマップのオープンデータ配信）／
 * 東京都本土境界線：国土地理院「地球地図日本」（GitHub上の非公式変換データ経由、confidence: estimated。
 * 詳細はtokyo_boundary.json参照）／河川・水路・池沼：OpenStreetMap contributors（Overpass API経由、
 * confidence: estimated。詳細はhydrology_wards.json参照）
 * （地表標高の出典は国土地理院DEM1A。詳細はrail_network_n02.jsonおよび
 * claude/対象地域_一次情報リサーチメモ.mdを参照）
 */
export default function RouteMap({
  route,
  currentPosition,
  bearingDeg,
  focusBounds,
  mapTitle,
  highlightLine,
  mapLayers,
  showRailLines,
  stationBadgeFilter,
  pointFeatures,
  onPointFeatureSelect,
  riverLines,
  onRiverLineSelect,
  selectedRiverId,
  constructionAreas,
  onConstructionAreaSelect,
  choPolygons,
  onChoPolygonSelect,
  highlightedAreaCodes,
  wardOutlines,
  wardFilter = "all",
  hiddenWaterways,
  showHiddenWaterways = false,
  onHiddenWaterwaySelect,
  selectedHiddenWaterwayId,
  onStationSelect,
  stationOverlayDisplay = "modal",
  focusPointId,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  /** pointFeatures（汎用の地点マーカー）のDOM要素。id→要素。37回目改修：focusPointIdによる強調表示用 */
  const pointFeatureElsRef = useRef<Record<string, HTMLDivElement>>({});
  const currentMarkerRef = useRef<Marker | null>(null);
  const boundsRef = useRef<LngLatBoundsLike | null>(null);
  const overviewBoundsRef = useRef<LngLatBoundsLike | null>(null);
  const svgOverlayRef = useRef<SVGSVGElement | null>(null);
  const railPathRefs = useRef<Record<string, { casing: SVGPathElement; line: SVGPathElement }>>({});
  /**
   * 鉄道路線の「駅・停留場」小さな円マーカー（2026-08-22、32回目改修で追加）。
   * これまでは`showRailLines`に関わらず常時表示されており、工事を覗く・水を学ぶページ
   * （いずれも`showRailLines={false}`固定）でも路線の駅マーカーが消えないバグがあった。
   * `showRailLines`の切り替えに合わせて表示/非表示を制御できるよう、要素を保持しておく。
   */
  const railStationMarkerElsRef = useRef<HTMLDivElement[]>([]);
  const routePathRefs = useRef<{ casing: SVGPathElement; line: SVGPathElement } | null>(null);
  const contourPathRefs = useRef<Record<number, SVGPathElement>>({});
  const elevationBandPathRefs = useRef<Record<string, SVGPathElement>>({});
  /** 東京都全体（粗い参考データ、contourTokyo）の標高帯。elevationBandPathRefsとは別管理
   *（同じ標高帯の範囲でもcontourWards側とキーが衝突しないように） */
  const tokyoBandPathRefs = useRef<Record<string, SVGPathElement>>({});
  const tokyoBoundaryPathRef = useRef<SVGPathElement | null>(null);
  /** 河川・水路（線）と池・湖沼など（面）。10回目改修で追加、出典はOpenStreetMap（confidence: estimated） */
  const riverPathRefs = useRef<Record<string, SVGPathElement>>({});
  /** 河川のうっすらした「ハロー」（区間ごとの太さの急な変化を和らげるための下敷き線） */
  const riverHaloPathRefs = useRef<Record<string, SVGPathElement>>({});
  const waterBodyPathRefs = useRef<Record<string, SVGPathElement>>({});
  /** 工事中概略範囲のポリゴン（2026-08-21、27回目改修で追加） */
  const constructionAreaPathRefs = useRef<Record<string, SVGPathElement>>({});
  /** 町丁目選択レイヤー（choPolygons。2026-08-23、40回目改修で新規追加）。area_codeをキーに保持 */
  const choPolygonPathRefs = useRef<Record<string, SVGPathElement>>({});
  /** 各町丁目パスのcity（区名）。41回目改修：wardFilterによる表示/非表示の切替に使う */
  const choPolygonCityRef = useRef<Record<string, string>>({});
  /** 区（新宿区・豊島区・文京区）の外枠線（41回目改修で新規追加）。cityをキーに保持 */
  const wardOutlinePathRefs = useRef<Record<string, SVGPathElement>>({});
  /**
   * riverLines（河川ごとの選択可能な線。2026-08-23、39回目改修で追加）のSVG要素。
   * 1河川が複数セグメントを持つため配列で保持し、それぞれ「見える青線」と「当たり判定用の
   * 太い透明線」のペアを持つ。旧riverEntry用のriverPathRefs（hydrologyWards由来）とは別管理。
   */
  const riverLineSegmentRefs = useRef<
    { riverId: string; line: SVGPathElement; hitArea: SVGPathElement; coords: [number, number][] }[]
  >([]);
  /** riverLinesの常時表示ラベルピン（河川名）。riverIdをキーに、ピル本体と丸ドットを保持する */
  const riverLineLabelElsRef = useRef<Record<string, { pill: HTMLDivElement; dot: HTMLSpanElement }>>({});
  /**
   * hiddenWaterways（隠れている水の道。42回目改修で新規追加）のSVG要素。idをキーに、見える
   * 濃いグレーの点線（line）と、当たり判定用の太い透明線（hitArea）のペアを保持する。riverLineSegmentRefs
   * と同じ考え方だが、1区間＝1エントリ（riverLinesのような複数セグメントのグルーピングはしない）。
   */
  const hiddenWaterwayRefs = useRef<
    Record<string, { line: SVGPathElement; hitArea: SVGPathElement; coords: [number, number][] }>
  >({});
  /**
   * 「駅の階層図」吹き出し（StationLayerPopover）で選択中の駅ID。
   * 12回目改修：当初はMapLibreのPopupとして地図の内部に表示していたが、地図に重ねた
   * SVGオーバーレイ（鉄道路線・徒歩ルート）がPopupより手前に描画されて文字が隠れる問題と、
   * 地図コンテナのoverflow: hiddenで吹き出しが見切れる問題が実機で確認されたため、
   * 地図のレイヤーの外（ビューポート基準のposition: fixedオーバーレイ）に表示する方式に
   * 変更した。マーカー（駅バッジ）のクリックはこのstateを更新するだけにとどめ、
   * 実際の表示は下のreturn内のオーバーレイJSXが担う。
   */
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  /**
   * 「駅の階層図」バッジのDOM要素（駅IDをキーに保持）。13回目改修で追加。
   * stationBadgeFilterが変わるたびに、マーカー自体を作り直さずdisplay切替だけで
   * 出し分けるために保持する（他のレイヤーのdisplay切替と同じパターン）。
   */
  /**
   * 駅IDごとに複数のバッジ要素を持てるよう配列で保持する（27回目改修で変更）。
   * 通常は1駅1バッジだが、`station.entrancePoints`が設定されている駅（雑司が谷駅）は
   * 出入口の数だけバッジを作るため、配列にしている。
   */
  const stationBadgeElsRef = useRef<Record<string, HTMLDivElement[]>>({});

  // ---- ハザードマップ等、データが範囲外のタイル（404）読み込み失敗の扱いについて ----
  // MapLibre GL JS自体の既知の挙動として、タイル画像の読み込みに失敗すると
  // （node_modules/maplibre-gl/src/source/raster_tile_source.tsのloadTile内で）
  // 該当タイルは「エラー状態」として静かに描画をスキップする一方、例外そのものは再スロー（re-throw）
  // されるため、呼び出し元でcatchされないと「未処理のPromise拒否」としてブラウザに残る
  // （地図の表示・動作自体には影響しない）。ハザードマップ（洪水・土砂災害等）は、公式資料にも
  // 「一部地域のみ配信」と明記されている通りデータが存在しない地域・ズームが多く、範囲外タイルの
  // 404は正常な仕様上の動作。ここでは、MapLibreが投げるこの特定のメッセージ（"Could not load
  // image...SVGs are not supported"。実際はSVG特有の問題ではなく、画像読み込み失敗全般に使われる
  // MapLibre側の定型文）に一致する未処理拒否だけを補足し、Next.jsの開発オーバーレイに
  // 無害なエラーとして表示され続けるのを防ぐ。それ以外のエラーには一切手を加えない。
  // 【2026-08-20追記】この未処理拒否の抑制だけでは、Next.js開発オーバーレイの「Issue」件数表示は
  // 消えなかった。原因は別経路：下のmap.on("error", ...)内で、この種の想定内404もすべて
  // console.error()に出力していたため（Next.jsの開発オーバーレイはconsole.errorもIssueとして
  // カウントする）。同じメッセージ判定をmap.on("error", ...)側にも追加して解決した。
  useEffect(() => {
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const message = event.reason instanceof Error ? event.reason.message : String(event.reason ?? "");
      if (message.includes("Could not load image") && message.includes("SVGs are not supported")) {
        event.preventDefault();
      }
    };
    window.addEventListener("unhandledrejection", handleUnhandledRejection);
    return () => window.removeEventListener("unhandledrejection", handleUnhandledRejection);
  }, []);

  // 地図本体・ルート線・鉄道路線・地点マーカーの初期化（routeが変わったときだけ作り直す）
  useEffect(() => {
    if (!containerRef.current) return;

    railPathRefs.current = {};
    routePathRefs.current = null;
    contourPathRefs.current = {};
    elevationBandPathRefs.current = {};
    tokyoBandPathRefs.current = {};
    tokyoBoundaryPathRef.current = null;
    riverPathRefs.current = {};
    riverHaloPathRefs.current = {};
    waterBodyPathRefs.current = {};
    constructionAreaPathRefs.current = {};
    choPolygonPathRefs.current = {};
    choPolygonCityRef.current = {};
    wardOutlinePathRefs.current = {};
    riverLineSegmentRefs.current = [];
    riverLineLabelElsRef.current = {};
    hiddenWaterwayRefs.current = {};
    stationBadgeElsRef.current = {};
    pointFeatureElsRef.current = {};
    // コース（route）が切り替わる際、前のコースで開いていた駅の階層図オーバーレイが
    // 残らないよう閉じておく
    setSelectedStationId(null);
    // クリーンアップ関数からも参照するため、ref値をこの実行分のローカル変数として確定させておく
    const svgEl = svgOverlayRef.current;
    if (svgEl) {
      svgEl.innerHTML = "";
    }

    const coordinates: [number, number][] = route
      ? route.routePoints.map((p) => [p.longitude, p.latitude])
      : [];

    // 表示範囲：初期表示は徒歩ルートを中心に、ルートが画面のおよそ8割を占めるように寄せる
    // （都電・副都心線・JR山手線はレイヤーとして重ねて表示するが、初期ズームの基準はルートのみとする）。
    // route が null の場合（14回目改修：都電コース等）は、呼び出し側が渡すfocusBoundsを使う。
    let bounds: LngLatBoundsLike;
    if (route) {
      const routeLngs = coordinates.map((c) => c[0]);
      const routeLats = coordinates.map((c) => c[1]);
      bounds = [
        [Math.min(...routeLngs), Math.min(...routeLats)],
        [Math.max(...routeLngs), Math.max(...routeLats)],
      ];
    } else {
      bounds = focusBounds ?? [
        [139.7, 35.69],
        [139.74, 35.74],
      ];
    }
    boundsRef.current = bounds;

    // 「全体表示に戻す」ボタン用に、東京都本土の境界線が画面のおよそ9割を占める表示範囲も
    // あらかじめ用意しておく（すみれさんの指示：「東京都の枠が全部入って9割くらい」）。
    // 初期表示（ページを開いた直後）は従来どおり徒歩ルート中心のままで、この範囲は
    // 「全体表示に戻す」ボタンを押したときにだけ使う。
    const tb = tokyoBoundary.boundingBoxOfBoundary;
    overviewBoundsRef.current = [
      [tb.lonMin, tb.latMin],
      [tb.lonMax, tb.latMax],
    ];

    const map = new MaplibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          "gsi-pale": {
            type: "raster",
            tiles: ["https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 18,
            attribution: "地理院タイル（淡色地図）｜国土地理院",
          },
          ...Object.fromEntries(
            HAZARD_LAYERS.map((h) => [
              h.id,
              {
                type: "raster" as const,
                tiles: [h.urlTemplate],
                tileSize: 256,
                minzoom: 2,
                maxzoom: 17,
                attribution: "ハザードマップポータルサイト（国土交通省）",
              },
            ])
          ),
        },
        layers: [
          { id: "background", type: "background", paint: { "background-color": "#fbf8f2" } },
          {
            id: "gsi-pale-layer",
            type: "raster",
            source: "gsi-pale",
            // 背景地図を意図的に控えめにし、徒歩ルート・鉄道路線・現在地などの重ね表示を
            // 読みやすくする（すみれさんの指示：CSS filterのgrayscale/saturate/contrast/brightness/opacity
            // 相当を、MapLibreのラスターpaintプロパティで再現。背景タイル画像そのものは加工していない）
            paint: {
              "raster-opacity": 0.55,
              "raster-saturation": -0.75,
              "raster-contrast": -0.25,
              "raster-brightness-min": 0.12,
              "raster-brightness-max": 1,
            },
          },
          // ---- ハザードマップ（国土交通省の公式タイルをそのまま表示） ----
          // 背景ラスターと同じくMapLibreのraster「line」ではないタイプなので、6回目改修で判明した
          // vector「line」レイヤーの描画不具合の対象外（背景タイルと同様、実機で正常表示を確認済みの
          // ラスター描画経路を使う）。初期状態はすべて非表示（MapLayerToggleで選んでONにする）。
          ...HAZARD_LAYERS.map((h) => ({
            id: h.id,
            type: "raster" as const,
            source: h.id,
            layout: { visibility: "none" as const },
            paint: { "raster-opacity": 0.65 },
          })),
        ],
      },
      bounds,
      fitBoundsOptions: { padding: 40 },
      // 河川・水路・池沼レイヤー（10回目改修）はMapLibreの「source」を使わずSVGオーバーレイで
      // 独自に描画しているため、地理院タイル・ハザードマップと違い、通常はここの表示に自動で
      // 含まれない。OpenStreetMapのODbLライセンスは地図上（の目立つ場所）への出典表示を
      // 求めているため、customAttributionで明示的に追加している
      // （参考：https://osmfoundation.org/wiki/Licence/Attribution_Guidelines）。
      attributionControl: {
        compact: true,
        customAttribution:
          '河川・池：<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      },
      // 地理院タイルはCORSヘッダーを返さずfetch()経由だと読み込みに失敗するため、
      // <img>要素を使う読み込み経路を強制する
      refreshExpiredTiles: false,
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("error", (e) => {
      // ハザードマップは公式資料にも「一部地域のみ配信」と明記されている通り、範囲外タイルの
      // 404が仕様上多く発生する。この場合MapLibreは"Could not load image...SVGs are not supported"
      // という（SVGとは無関係の）定型メッセージを伴うエラーを出すが、地図の表示・動作には影響しない
      // 想定内の事象なので、上の unhandledrejection の抑制と揃えてコンソールにも出さないようにする。
      // それ以外のエラーは従来どおりコンソールに出す。
      const message = e.error instanceof Error ? e.error.message : String(e.error ?? "");
      if (message.includes("Could not load image") && message.includes("SVGs are not supported")) {
        return;
      }
      console.error("[RouteMap] MapLibreエラー:", e.error);
    });

    map.on("load", () => {
      // コンテナの高さがvh指定のため、初期化時点でレイアウトが確定しておらず
      // bounds指定どおりにフィットしないことがある。読み込み完了後に改めてリサイズ・再フィットする。
      // 徒歩ルートが画面のおよそ8割を占めるよう、コンテナの短辺の10%を余白にする。
      map.resize();
      const containerEl = containerRef.current;
      const w = containerEl?.clientWidth ?? 400;
      const h = containerEl?.clientHeight ?? 400;
      const overviewPadding = Math.max(16, Math.min(w, h) * 0.1);
      map.fitBounds(bounds, { padding: overviewPadding, duration: 0 });

      // ---- 鉄道路線・徒歩ルートの描画方式について ----
      // 当初はMapLibreのvector「line」レイヤー（addSource/addLayer）で描いていたが、
      // すみれさんの実機（実ブラウザ）ではaddLayer自体はエラーなく成功するのに線が一切描画されない
      // （背景ラスターやDOM Marker（駅・地点の丸印）は正常に表示される）現象を確認した。
      // レイヤーを単独表示にしても再現したため、この環境固有のWebGL線描画の不具合と判断し、
      // 代わりに地図の投影座標（map.project）をSVG要素のpathとして直接描く方式に切り替えた。
      // SVGはDOM Markerと同じ仕組みで表示できることが確認できているため、この不具合を回避できる。
      const svg = svgEl;
      const NS = "http://www.w3.org/2000/svg";
      function makeLinePath(color: string, width: number, opacity: number, dashed: boolean) {
        const path = document.createElementNS(NS, "path");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", color);
        path.setAttribute("stroke-width", String(width));
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-linejoin", "round");
        path.setAttribute("stroke-opacity", String(opacity));
        if (dashed) path.setAttribute("stroke-dasharray", "9,7");
        return path;
      }

      // ---- 標高の色分け（塗りつぶし。国土地理院DEM10Bから生成） ----
      // 等高線（線）だけでは高低差が直感的に分からないというフィードバックを受けて追加。
      // 参考等高線よりさらに下（一番背景寄り）に描く。データが未生成（elevationBands未定義／空配列）
      // の場合は何も描かれない（エラーにはならない。古いバージョンのcontours_*.jsonとの互換のため）。
      // 色はsrc/lib/elevationColor.tsで標高値（帯の中央値）から算出する。
      // 【2026-08-20追記】標高帯を2m刻みに細かくしたところ、すみれさんから「色が薄くなった気がする」との
      // フィードバックがあった。隣り合う帯どうしは別々の<path>として独立に間引きしているため、境界線上に
      // サブピクセル単位の微小な隙間ができ、そこから背景が透けて見える可能性がある（帯が増えるほど境界線の
      // 総延長も増えるため、積み重なると全体が薄く見える一因になりうる）。塗りと同じ色・同じ不透明度の
      // 細い縁取り線を足すことで、この隙間を塞ぐようにした。あわせて全体の不透明度もわずかに上げている。
      // stroke-widthの初期値"1.1"はここでは仮値で、下のupdateOverlay内でBAND_STROKE_WIDTH_PXに上書きされる。
      // 【2026-08-20追記（9回目改修）】東京都全体データ（contourTokyo）は処理コスト対策のため標高帯の
      // 生成をbandMaxMで打ち切っており、それより高い区域（山地）は1枚の「まとめ帯」（overflowFill: true）
      // として別途生成している。この帯だけは通常のグラデーションではなく固定の青紫（OVERFLOW_COLOR）で塗る
      // （すみれさんのフィードバック：「わく（境界線）の左側（山地）が色がついていないのは違和感がある」）。
      // 【同日さらに追記】contourTokyoを追加した直後、すみれさんから「以前（豊島区新宿区文京区のみ）に
      // 比べリアリティがなくなっている」との指摘があった。contourTokyoは処理コスト対策で解像度をかなり
      // 粗く間引いているため、対象ルート周辺で見ると精度が落ちて見えるのが原因。そこで、東京都全体の
      // 粗いcontourTokyoをまず描き（一番背景寄り＝下）、その上に対象ルート周辺の細かいcontourWardsを
      // 重ねて描くことで、対象ルート周辺は従来どおりの解像度を保ちつつ、その外側は粗いデータで
      // 大まかな傾向（山地・低地の分布）をつかめるようにした。
      // 【2026-08-21追記】すみれさんのフィードバック「高低差色分けレイヤーを一番下に、もしくは透明度を
      // 上げる（下の地名が見づらいから）」に対応。標高帯は元々SVGオーバーレイの中で最初に描画しており
      // （＝重ね順としては最も下）、背景の地理院タイル自体は淡色地図（ラスター画像）で地名がタイルに
      // 焼き込まれているため、重ね順をこれ以上下げることはできない。そのため、fill-opacity・
      // stroke-opacityを0.46→0.3へ下げ、地名がより透けて見えるようにした（縁取り線の隙間対策の意図は
      // 変わらないため、fillとstrokeの不透明度は同じ値のまま揃えている）。
      function createBandPath(band: ElevationBand) {
        const path = document.createElementNS(NS, "path");
        const midElevation = (band.elevationLowM + band.elevationHighM) / 2;
        const color = band.overflowFill ? OVERFLOW_COLOR : elevationFillColor(midElevation);
        path.setAttribute("fill", color);
        path.setAttribute("fill-opacity", "0.3");
        path.setAttribute("fill-rule", "evenodd");
        path.setAttribute("stroke", color);
        path.setAttribute("stroke-opacity", "0.3");
        path.setAttribute("stroke-width", "1.1");
        path.setAttribute("stroke-linejoin", "round");
        return path;
      }
      // 先に東京都全体（粗い・背景寄り）、後から対象ルート周辺（細かい・手前）の順で描く
      (contourTokyo.elevationBands ?? []).forEach((band) => {
        try {
          if (svg) {
            const path = createBandPath(band);
            svg.appendChild(path);
            tokyoBandPathRefs.current[`${band.elevationLowM}-${band.elevationHighM}`] = path;
          }
        } catch (err) {
          console.error(
            `[RouteMap] 標高帯（東京都全体）${band.elevationLowM}〜${band.elevationHighM}mの色分け描画に失敗:`,
            err
          );
        }
      });
      (contourWards.elevationBands ?? []).forEach((band) => {
        try {
          if (svg) {
            const path = createBandPath(band);
            svg.appendChild(path);
            elevationBandPathRefs.current[`${band.elevationLowM}-${band.elevationHighM}`] = path;
          }
        } catch (err) {
          console.error(
            `[RouteMap] 標高帯${band.elevationLowM}〜${band.elevationHighM}mの色分け描画に失敗:`,
            err
          );
        }
      });

      // ---- 参考等高線（新宿区・豊島区・文京区。国土地理院DEM10Bから生成） ----
      // 標高の色分けの次、鉄道路線・徒歩ルートより下に描く（すみれさんの指定した重ね順）。
      // データが未生成（levels: []）の場合は何も描かれない（エラーにはならない）。
      // 数値ラベルは地図上に置かない（標高の数値は断面図・ルート地点のポップアップで確認する方針のため）。
      contourWards.levels.forEach((level) => {
        try {
          if (svg) {
            const path = makeLinePath(
              "#8a6d3b",
              level.major ? 1.6 : 0.9,
              level.major ? 0.55 : 0.32,
              false
            );
            svg.appendChild(path);
            contourPathRefs.current[level.elevationM] = path;
          }
        } catch (err) {
          console.error(`[RouteMap] 等高線${level.elevationM}mの描画に失敗:`, err);
        }
      });

      // ---- 東京都本土の境界線（参考の枠） ----
      // すみれさんの指示：「東京都の枠をちょっと濃いグレーで示してほしい（島は除く）」を受けて追加。
      // 標高の色分け・等高線より上、鉄道路線・徒歩ルートより下に描く（枠として見えつつ、路線や
      // ルートの視認性は妨げないようにするため）。塗りつぶしはせず、線のみ（fill: none）。
      try {
        if (svg) {
          const path = makeLinePath("#4a4a4a", 1.6, 0.55, false);
          svg.appendChild(path);
          tokyoBoundaryPathRef.current = path;
        }
      } catch (err) {
        console.error("[RouteMap] 東京都境界線の描画に失敗:", err);
      }

      // ---- 河川・水路・池沼（OpenStreetMap由来。10回目改修で追加） ----
      // すみれさんの依頼「河川や池のレイヤーを追加したい」を受けて実装。国土地理院・国土交通省の
      // ような公的機関の一次データではなく、有志の投稿・編集によるOpenStreetMapのデータのため、
      // 確からしさ区分は一律「推定（estimated）」（DataDisclosurePanel.tsx参照）。
      // データが未生成（rivers/waterBodiesが空配列）の場合は何も描かれない（エラーにはならない。
      // contours_wards.jsonと同じ「プレースホルダー→担当者の端末で生成」のパターン）。
      // 東京都境界線・鉄道路線の間、つまり地形の一部として鉄道路線より下に描く。
      //
      // 【2026-08-20追記（10回目改修つづき）】OSMのnatural=waterポリゴンには、独立した池・湖沼と、
      // 「川はここでこのくらいの幅がある」という川自体の水域幅を表すポリゴンが区別なく混ざっている
      // （generate_hydrology.mjsのclassifyWaterBody()参照）。すみれさんの実機確認で「薄く水色に
      // 色がついているところと線だけのところがある」という違和感の指摘があり、原因はこの区別が
      // ないまま同じ「池」の見た目で塗っていたためと判明した。kind: "riverChannel"（名前がなく
      // 細長い、川幅データとみなせるもの）は、独立した池とは別に、川と同じ色・スタイルで馴染ませて
      // 描く（poolのような見た目にしない）。
      (hydrologyWards.waterBodies ?? []).forEach((wb) => {
        try {
          if (svg) {
            const isRiverChannel = wb.kind === "riverChannel";
            const path = document.createElementNS(NS, "path");
            path.setAttribute("fill", isRiverChannel ? RIVER_COLOR : WATER_BODY_FILL);
            path.setAttribute("fill-opacity", isRiverChannel ? "0.28" : "0.55");
            path.setAttribute("fill-rule", "evenodd");
            path.setAttribute("stroke", isRiverChannel ? "none" : WATER_BODY_STROKE);
            if (!isRiverChannel) {
              path.setAttribute("stroke-opacity", "0.6");
              path.setAttribute("stroke-width", "1.2");
              path.setAttribute("stroke-linejoin", "round");
            }
            svg.appendChild(path);
            waterBodyPathRefs.current[wb.id] = path;
          }
        } catch (err) {
          console.error(`[RouteMap] 池沼${wb.id}の描画に失敗:`, err);
        }
      });

      // ---- 工事中概略範囲のポリゴン（constructionAreas。2026-08-21、27回目改修で追加） ----
      // すみれさんが手動確認した代表点を囲んだ概略表示。塗り・破線外周とも、呼び出し側が渡す
      // 色・不透明度をそのまま使う（工事を覗くページでは、すみれさんのご指定どおりオレンジ18%塗り・
      // オレンジ破線）。池沼・河川と同じ「経緯度→SVG path」の方式で、鉄道路線・徒歩ルートより
      // 下（地形の一部）ではなく、駅バッジ等のマーカーより下・鉄道路線より上に描く（工事範囲は
      // 地表の情報のため、路線と同じレイヤー感覚で見えるように）。
      (constructionAreas ?? []).forEach((area) => {
        try {
          if (svg) {
            const path = document.createElementNS(NS, "path");
            path.setAttribute("fill", area.fillColor);
            path.setAttribute("fill-opacity", String(area.fillOpacity));
            path.setAttribute("fill-rule", "evenodd");
            path.setAttribute("stroke", area.lineColor);
            path.setAttribute("stroke-width", "2.4");
            path.setAttribute("stroke-opacity", "0.9");
            path.setAttribute("stroke-dasharray", "8,6");
            path.setAttribute("stroke-linejoin", "round");
            // ポリゴン自体もクリックで覗き窓を開けるようにする（広いタップ領域。主な操作対象は
            // 下のラベルピンだが、面全体でも開けるようにしておく）
            path.style.cursor = onConstructionAreaSelect ? "pointer" : "default";
            path.addEventListener("click", () => onConstructionAreaSelect?.(area.id));
            svg.appendChild(path);
            constructionAreaPathRefs.current[area.id] = path;
          }
        } catch (err) {
          console.error(`[RouteMap] 工事中概略範囲${area.id}の描画に失敗:`, err);
        }
      });

      // ---- 町丁目選択レイヤー（choPolygons。2026-08-23、40回目改修で新規追加） ----
      // 「工事を覗く」文京区モード用。すみれさんご指示の【重要】を踏まえ、このポリゴンは
      // 「公開住所に含まれる町丁目」であり、工事の正確な施工場所・施工範囲を示すものではない
      // （見た目もconstructionAreasのオレンジ破線・塗りとは明確に区別する）。
      // 塗りつぶし面自体にクリック・キー操作のリスナーを直接付け、川と違い別途の太い当たり判定線は
      // 用意しない（面としてすでに当たり判定として十分な大きさがあるため）。
      // 【41回目改修・重要な修正】このSVGコンテナ（.lineOverlay）はCSSでpointer-events:noneが
      // 指定されており、子要素にそのまま継承される。40回目改修ではここにpointer-events:autoの
      // 明示的な上書きを入れ忘れており、そのためすみれさんの実機では「ポリゴンをクリックしても
      // 選ばれない」不具合が発生していた（自動テストはdispatchEventで合成クリックを発行していた
      // ため、このCSS上の当たり判定の問題を検知できていなかった）。ここで明示的に auto を指定する。
      // 41回目改修ではあわせて、cho.hasConstruction（関連する工事が実際にあるかどうか、既存データ
      // から導出した値）に応じて初期の塗り・線色を変える（工事が含まれる町丁目はあらかじめ色をつける、
      // というすみれさんのご依頼）。どの区（city）に属すかも choPolygonCityRef に控えておき、
      // 区フィルター（wardFilter）用のuseEffectで表示・非表示を切り替えられるようにする。
      (choPolygons ?? []).forEach((cho) => {
        try {
          if (svg) {
            const path = document.createElementNS(NS, "path");
            path.setAttribute("fill-rule", "evenodd");
            if (cho.hasConstruction) {
              path.setAttribute("fill", CHO_HAS_DATA_FILL);
              path.setAttribute("fill-opacity", CHO_HAS_DATA_FILL_OPACITY);
              path.setAttribute("stroke", CHO_HAS_DATA_STROKE);
              path.setAttribute("stroke-opacity", CHO_HAS_DATA_STROKE_OPACITY);
            } else {
              path.setAttribute("fill", CHO_NO_DATA_FILL);
              path.setAttribute("fill-opacity", CHO_NO_DATA_FILL_OPACITY);
              path.setAttribute("stroke", CHO_NO_DATA_STROKE);
              path.setAttribute("stroke-opacity", CHO_NO_DATA_STROKE_OPACITY);
            }
            path.setAttribute("stroke-width", "1");
            path.setAttribute("stroke-linejoin", "round");
            path.setAttribute("role", "button");
            path.setAttribute("tabindex", "0");
            path.setAttribute(
              "aria-label",
              cho.hasConstruction ? `${cho.name}を選ぶ（関連工事あり）` : `${cho.name}を選ぶ`
            );
            path.style.cursor = onChoPolygonSelect ? "pointer" : "default";
            path.style.pointerEvents = "auto";
            const activate = () => onChoPolygonSelect?.(cho.areaCode);
            path.addEventListener("click", (ev) => {
              ev.stopPropagation();
              activate();
            });
            path.addEventListener("keydown", (ev) => {
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                activate();
              }
            });
            svg.appendChild(path);
            choPolygonPathRefs.current[cho.areaCode] = path;
            choPolygonCityRef.current[cho.areaCode] = cho.city;
          }
        } catch (err) {
          console.error(`[RouteMap] 町丁目${cho.areaCode}の描画に失敗:`, err);
        }
      });

      // ---- 区の外枠レイヤー（wardOutlines。41回目改修で新規追加） ----
      // すみれさんのご依頼「新宿区・豊島区・文京区の外枠を太くしてほしい」に対応。304の町丁目
      // ポリゴンをturf.dissolve()で区単位に結合した外周線（scripts/generate_ward_boundaries.mjs
      // で生成、src/data/ward_boundaries.json）を、塗りなし・太い線のみで描画する。
      // 個々の町丁目ポリゴンより明らかに太く・濃くし、「区の外枠」だと分かるようにする。
      // クリック等の対話は行わないレイヤーのため、pointer-eventsの上書きは不要（デフォルトのnoneの
      // ままでよく、下の町丁目ポリゴンや地図本体のクリックを妨げない）。
      (wardOutlines ?? []).forEach((ward) => {
        try {
          if (svg) {
            const path = document.createElementNS(NS, "path");
            path.setAttribute("fill", "none");
            path.setAttribute("fill-rule", "evenodd");
            path.setAttribute("stroke", WARD_OUTLINE_COLOR);
            path.setAttribute("stroke-opacity", "0.85");
            path.setAttribute("stroke-width", "3.5");
            path.setAttribute("stroke-linejoin", "round");
            svg.appendChild(path);
            wardOutlinePathRefs.current[ward.city] = path;
          }
        } catch (err) {
          console.error(`[RouteMap] 区の外枠${ward.city}の描画に失敗:`, err);
        }
      });

      // 川は、OSM側に水域幅ポリゴンがある区間だけ太く見える急な変化を和らげるため、まず全区間に
      // 共通のうっすらした「ハロー」（幅広・低不透明度の線）を敷き、その上に本来の線を重ねて描く
      // （すみれさんの指摘：区間によって太さの見え方が急に変わる違和感への対策）。
      (hydrologyWards.rivers ?? []).forEach((river) => {
        try {
          if (svg) {
            // 主要河川（waterway=river）は太め・不透明、小川・水路（stream/canal/ditch）は細め・控えめに
            const isMainRiver = river.waterway === "river";
            const halo = makeLinePath(RIVER_COLOR, isMainRiver ? 9 : 5, 0.16, false);
            const path = makeLinePath(RIVER_COLOR, isMainRiver ? 3.2 : 1.6, isMainRiver ? 0.75 : 0.55, false);
            svg.appendChild(halo);
            svg.appendChild(path);
            riverHaloPathRefs.current[river.id] = halo;
            riverPathRefs.current[river.id] = path;
          }
        } catch (err) {
          console.error(`[RouteMap] 河川${river.id}の描画に失敗:`, err);
        }
      });

      // ---- 鉄道路線（都電荒川線・副都心線・JR山手線） ----
      railNetwork.lines.forEach((line) => {
        try {
          if (svg) {
            const casing = makeLinePath(
              "#ffffff",
              line.levelType === "underground" ? 5 : 5.6,
              0.85,
              false
            );
            const colored = makeLinePath(
              line.displayColor,
              line.levelType === "underground" ? 3.4 : 4.2,
              line.levelType === "underground" ? 0.9 : 0.95,
              line.lineStyle === "dashed"
            );
            // 【2026-08-22追記（32回目改修）】showRailLinesがfalseのページ（工事を覗く・水を学ぶ）で、
            // 生成直後は路線が見えてしまうバグの修正。本来は下のuseEffect（[highlightLine, showRailLines]
            // 依存）がstroke-opacityを0に揃えるが、そのuseEffectはこのマウント処理（map.on("load")の
            // 中、非同期）より先に一度実行されてしまい、railPathRefsがまだ空のため何もできずに終わっていた。
            // 生成した直後にこの時点のshowRailLinesを反映しておくことで、初回から正しく非表示にする。
            if (!showRailLines) {
              casing.setAttribute("stroke-opacity", "0");
              colored.setAttribute("stroke-opacity", "0");
            }
            svg.appendChild(casing);
            svg.appendChild(colored);
            railPathRefs.current[line.lineKey] = { casing, line: colored };
          }

          // 駅・停留場（小さな円のみ。地図が煩雑にならないよう常時ラベルは出さず、クリックで駅名を表示）
          // 【2026-08-22追記（32回目改修）】上と同じ理由で、showRailLinesがfalseのときは生成時点で
          // 非表示にする（これまでは常時表示されていたバグ）。
          line.stations.forEach((st) => {
            const el = document.createElement("div");
            el.style.width = "10px";
            el.style.height = "10px";
            el.style.borderRadius = "50%";
            el.style.background = "#ffffff";
            el.style.border = `2.5px solid ${line.displayColor}`;
            el.style.boxShadow = "0 1px 3px rgba(0,0,0,0.25)";
            el.style.display = showRailLines ? "" : "none";
            railStationMarkerElsRef.current.push(el);
            new Marker({ element: el })
              .setLngLat([st.representativePoint.longitude, st.representativePoint.latitude])
              .setPopup(new Popup({ closeButton: false }).setText(`${st.stationName}（${line.displayName}）`))
              .addTo(map);
          });
        } catch (err) {
          console.error(`[RouteMap] 路線${line.lineKey}の描画に失敗:`, err);
        }
      });

      // ---- 徒歩ルート（白ケーシング＋橙色の本線。鉄道路線と同じSVG方式） ----
      // route が null のとき（14回目改修：都電コース等）はいずれも描画しない。
      if (route) {
        try {
          if (svg) {
            const casing = makeLinePath("#ffffff", 10, 0.95, false);
            const colored = makeLinePath("#e07b12", 5.5, 1, false);
            svg.appendChild(casing);
            svg.appendChild(colored);
            routePathRefs.current = { casing, line: colored };
          }
        } catch (err) {
          console.error("[RouteMap] 徒歩ルートの描画に失敗:", err);
        }

        // ---- ルート地点：標高帯の色分けをした小さな点（数値は表示しない。標高の数値は断面図で確認できる） ----
        route.routePoints.forEach((p) => {
          const dot = document.createElement("div");
          dot.style.width = "13px";
          dot.style.height = "13px";
          dot.style.borderRadius = "50%";
          dot.style.background = elevationBandColor(p.elevationM);
          dot.style.border = "2px solid #4a4a4a";
          dot.style.boxShadow = "0 1px 3px rgba(0,0,0,0.3)";
          new Marker({ element: dot })
            .setLngLat([p.longitude, p.latitude])
            .setPopup(new Popup({ closeButton: false }).setText(`${p.label}（標高${p.elevationM}m）`))
            .addTo(map);
        });
      }

      // ---- 「駅の階層図」吹き出し用マーカー（11回目改修で追加、12回目改修で表示方式を変更） ----
      // すみれさんのご依頼：地図上で駅を選択すると、その駅の地上・高架・地下の構造を
      // 簡略図で見せる吹き出し（StationLayerPopover）を開けるようにする。
      // 対象10駅（station_layer_structure.json）は、既存の鉄道路線データ（railNetwork、
      // 都電荒川線・副都心線・JR山手線のみ）でカバーされる範囲を超えるため、既存の駅丸印
      // マーカーとは別に、正方形バッジのマーカーとして重ねて表示する。座標が未確定（null）の
      // 駅はマーカー自体を表示しない（誤った位置に置かないため）。
      // 【2026-08-20追記（12回目改修）】当初はここでMapLibreのPopup（setDOMContent）を
      // 使って吹き出しを開いていたが、地図に重ねたSVGオーバーレイ（鉄道路線・徒歩ルート）が
      // Popupより手前に描画されて文字が線で隠れる問題と、地図コンテナのoverflow: hiddenで
      // 吹き出しが見切れる問題が実機で確認された。バッジのクリックはPopupを開かず、
      // 選択中の駅IDをReactのstateに反映するだけにとどめ、実際の表示は地図の外側
      // （ビューポート基準のposition: fixedオーバーレイ、return内のJSX参照）で行う。
      // 【2026-08-21追記（27回目改修）】通常は駅の代表座標（station.latitude/longitude）に
      // バッジを1つだけ表示するが、`station.entrancePoints`が設定されている駅（雑司が谷駅の
      // 出入口3か所）は、その出入口ごとの座標にバッジを表示する。どのバッジを選んでも開く先は
      // 同じ（station.idで特定される、この駅のoperatorExplorer／levels画面）ため、位置だけを
      // 出入口ごとに変え、クリック時の挙動（activateBadge）は共通の関数として1つにまとめている。
      stationLayerStructure.stations.forEach((station) => {
        const positions: { longitude: number; latitude: number; positionLabel?: string }[] =
          station.entrancePoints && station.entrancePoints.length > 0
            ? station.entrancePoints.map((ep) => ({
                longitude: ep.longitude,
                latitude: ep.latitude,
                positionLabel: ep.label,
              }))
            : station.latitude != null && station.longitude != null
              ? [{ longitude: station.longitude, latitude: station.latitude }]
              : [];
        if (positions.length === 0) return;

        const isDirectLink = Boolean(station.directOfficialLink);
        // 16回目改修：directOfficialLinkが設定されている駅は、
        // 階層図・事業者選択画面のいずれも開かず、事業者の公式駅ページを直接新しいタブで開く。
        const activateBadge = () => {
          if (station.directOfficialLink) {
            window.open(station.directOfficialLink.url, "_blank", "noopener,noreferrer");
            return;
          }
          setSelectedStationId(station.id);
          onStationSelect?.(station.id);
        };

        positions.forEach((pos, posIndex) => {
          try {
            const badge = document.createElement("div");
            badge.setAttribute("role", "button");
            badge.setAttribute(
              "aria-label",
              isDirectLink
                ? `${station.directOfficialLink!.label}を開く（外部サイト・新しいタブで開きます）`
                : `${pos.positionLabel ?? station.displayName}の階層図を見る`
            );
            if (isDirectLink) {
              badge.title = `${station.directOfficialLink!.label}（外部サイト）`;
            }
            badge.tabIndex = 0;
            badge.style.width = "22px";
            badge.style.height = "22px";
            badge.style.borderRadius = "6px";
            badge.style.background = "#ffffff";
            // 【2026-08-21追記（21回目改修）】すみれさんのフィードバック「バッジは　オレンジ色で
            // 統一」に沿い、直接誘導の駅（16回目改修：雑司が谷駅）も含め、駅バッジの枠線色は
            // 常に橙色（#e07b12）に統一する。外部サイトへ直接移動することの区別は、色ではなく
            // バッジ内側のアイコン形状（↗矢印 vs 3本線）だけで示す。
            badge.style.border = "2.5px solid #e07b12";
            badge.style.boxShadow = "0 1px 3px rgba(0,0,0,0.3)";
            badge.style.cursor = "pointer";
            const hasConstructionNotes = (station.constructionNotes?.length ?? 0) > 0;
            const initiallyVisible =
              stationBadgeFilter === "all" ||
              (stationBadgeFilter === "constructionOnly" && hasConstructionNotes);
            badge.style.display = initiallyVisible ? "flex" : "none";
            badge.style.flexDirection = "column";
            badge.style.alignItems = "center";
            badge.style.justifyContent = "center";
            badge.style.gap = "2px";
            if (isDirectLink) {
              // 階層図バッジの3本線ではなく、外部リンクであることが一目で分かる矢印にする
              const arrow = document.createElement("span");
              arrow.setAttribute("aria-hidden", "true");
              arrow.style.fontSize = "13px";
              arrow.style.lineHeight = "1";
              arrow.style.color = "#e07b12";
              arrow.style.fontWeight = "700";
              arrow.textContent = "↗";
              badge.appendChild(arrow);
            } else {
              for (let i = 0; i < 3; i += 1) {
                const bar = document.createElement("span");
                bar.style.width = "12px";
                bar.style.height = "2px";
                bar.style.background = "#e07b12";
                bar.style.borderRadius = "1px";
                badge.appendChild(bar);
              }
            }

            badge.addEventListener("click", (ev) => {
              ev.stopPropagation();
              activateBadge();
            });
            badge.addEventListener("keydown", (ev) => {
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                activateBadge();
              }
            });

            new Marker({ element: badge }).setLngLat([pos.longitude, pos.latitude]).addTo(map);
            (stationBadgeElsRef.current[station.id] ??= []).push(badge);
          } catch (err) {
            console.error(`[RouteMap] 駅階層図マーカー${station.id}（${posIndex}）の描画に失敗:`, err);
          }
        });
      });

      // ---- 汎用の地点マーカー（pointFeatures。2026-08-21追加。水・工事ページ等で使用） ----
      // 駅バッジ（stationLayerStructure固定）とは別枠。選択状態・覗き窓の中身は呼び出し側が持つため、
      // ここではクリック/キー操作をonPointFeatureSelectへ橋渡しするだけにとどめる。
      (pointFeatures ?? []).forEach((feature) => {
        try {
          const isEstimated = feature.variant === "estimated";
          const isArea = feature.variant === "area";
          const pin = document.createElement("div");
          pin.setAttribute("role", "button");
          pin.setAttribute(
            "aria-label",
            `${feature.label}を覗く${isEstimated ? "（概算地点）" : ""}${isArea ? "（町丁目の目安地点）" : ""}`
          );
          pin.tabIndex = 0;
          if (isArea) {
            // 【2026-08-22追記（36回目改修）】町丁目代表点：確定/概算ピンより小さく・半透明にし、
            // 「工事そのものの位置」ではなく「関係する地域の目安」であることを見た目でも区別する。
            pin.style.width = "15px";
            pin.style.height = "15px";
            pin.style.borderRadius = "50%";
            pin.style.background = feature.color ?? "#c97b16";
            pin.style.opacity = "0.55";
            pin.style.border = "1.5px solid #ffffff";
            pin.style.boxShadow = "0 1px 2px rgba(0,0,0,0.3)";
          } else {
            pin.style.width = "20px";
            pin.style.height = "20px";
            pin.style.borderRadius = "50%";
            pin.style.background = isEstimated ? "#ffffff" : "#a6440c";
            pin.style.border = isEstimated ? "2.5px dashed #a6440c" : "2.5px solid #ffffff";
            pin.style.boxShadow = "0 1px 3px rgba(0,0,0,0.35)";
          }
          pin.style.cursor = "pointer";
          const activate = () => onPointFeatureSelect?.(feature.id);
          pin.addEventListener("click", (ev) => {
            ev.stopPropagation();
            activate();
          });
          pin.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              activate();
            }
          });
          new Marker({ element: pin }).setLngLat([feature.longitude, feature.latitude]).addTo(map);
          pointFeatureElsRef.current[feature.id] = pin;
        } catch (err) {
          console.error(`[RouteMap] 地点マーカー${feature.id}の描画に失敗:`, err);
        }
      });

      // ---- 工事中概略範囲のラベルピン（constructionAreas。2026-08-21追加） ----
      // 「広域表示でも場所が認識できるようにする」というすみれさんのご指示に対応。ポリゴン自体は
      // 縮小表示すると小さく・見えづらくなるが、DOM要素であるこのラベルピンは常に一定の大きさで
      // 表示されるため、どのズームレベルでも場所と内容（表示ラベル）が分かる。重心（頂点の単純平均。
      // 正確な面積重心ではないが、ラベル配置の目的には十分）付近に置く。
      (constructionAreas ?? []).forEach((area) => {
        try {
          const uniquePoints = area.ring.filter((pt, i, arr) => {
            if (i === arr.length - 1) {
              const first = arr[0];
              return !(pt[0] === first[0] && pt[1] === first[1]);
            }
            return true;
          });
          const points = uniquePoints.length > 0 ? uniquePoints : area.ring;
          const centerLng = points.reduce((sum, p) => sum + p[0], 0) / points.length;
          const centerLat = points.reduce((sum, p) => sum + p[1], 0) / points.length;

          const pill = document.createElement("div");
          pill.setAttribute("role", "button");
          pill.setAttribute("aria-label", `${area.displayLabel}を覗く（手動確認した代表点を囲んだ概略表示）`);
          pill.tabIndex = 0;
          pill.style.display = "flex";
          pill.style.alignItems = "center";
          pill.style.gap = "4px";
          pill.style.padding = "3px 10px 3px 6px";
          pill.style.borderRadius = "999px";
          pill.style.background = "#ffffff";
          pill.style.border = `2.5px dashed ${area.lineColor}`;
          pill.style.boxShadow = "0 1px 3px rgba(0,0,0,0.3)";
          pill.style.cursor = "pointer";
          pill.style.fontSize = "12px";
          pill.style.fontWeight = "700";
          pill.style.color = area.lineColor;
          pill.style.whiteSpace = "nowrap";
          const dot = document.createElement("span");
          dot.setAttribute("aria-hidden", "true");
          dot.style.width = "8px";
          dot.style.height = "8px";
          dot.style.borderRadius = "50%";
          dot.style.background = area.lineColor;
          const text = document.createElement("span");
          text.textContent = area.displayLabel;
          pill.appendChild(dot);
          pill.appendChild(text);
          const activate = () => onConstructionAreaSelect?.(area.id);
          pill.addEventListener("click", (ev) => {
            ev.stopPropagation();
            activate();
          });
          pill.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              activate();
            }
          });
          new Marker({ element: pill }).setLngLat([centerLng, centerLat]).addTo(map);
        } catch (err) {
          console.error(`[RouteMap] 工事中概略範囲${area.id}のラベルピン描画に失敗:`, err);
        }
      });

      // ---- 河川ごとの選択可能な線（riverLines。2026-08-23、39回目改修で新規追加） ----
      // 「水を学ぶ」ページ用。旧riverEntry（線に沿ったピン1つが入口）と異なり、線そのものを
      // river_idごとに直接クリックできるようにする。見える細い青線（line）とは別に、太く
      // 透明な当たり判定線（hitArea）を重ねてタップ・クリックしやすくする。
      // 常時表示のラベルピン（河川名。実データの頂点から選んだlabelAnchorに配置）も、線と同じく
      // river_idごとにクリックできる。神田川と妙正寺川はriver_idで別々に扱うため、
      // 合流地点があっても「1本の川の分岐」には見えない（実装条件・すみれさんのご指示）。
      (riverLines ?? []).forEach((river) => {
        river.segments.forEach((coords, segIndex) => {
          try {
            if (svg) {
              const hitArea = makeLinePath(RIVER_COLOR, 16, 0, false);
              hitArea.style.cursor = onRiverLineSelect ? "pointer" : "default";
              // 【42回目改修で追記】.lineOverlay（このSVGの親コンテナ）はCSSでpointer-events: noneが
              // 指定されており、子要素は明示的にautoへ上書きしない限りクリックを受け取れない
              // （41回目改修で町丁目ポリゴンにて発覚した不具合と同じ原因）。この河川線のhitAreaは
              // これまでこの上書きが漏れていたため、ラベルピン（DOM Marker。SVGの外にあるため無関係）
              // 経由の選択は機能していたが、線そのものへの直接クリックは効いていなかった可能性がある。
              // 42回目改修で新設するhiddenWaterwaysレイヤーと同じ原因の不具合なので、ここで併せて修正する。
              hitArea.style.pointerEvents = "auto";
              hitArea.setAttribute("aria-hidden", "true");
              hitArea.addEventListener("click", (ev) => {
                ev.stopPropagation();
                onRiverLineSelect?.(river.riverId);
              });
              const line = makeLinePath(RIVER_COLOR, 3.4, 0.85, false);
              svg.appendChild(hitArea);
              svg.appendChild(line);
              riverLineSegmentRefs.current.push({ riverId: river.riverId, line, hitArea, coords });
            }
          } catch (err) {
            console.error(`[RouteMap] 河川線${river.riverId}（セグメント${segIndex}）の描画に失敗:`, err);
          }
        });

        try {
          const pill = document.createElement("div");
          pill.setAttribute("role", "button");
          pill.setAttribute("aria-label", `${river.name}を選ぶ`);
          pill.tabIndex = 0;
          pill.style.display = "flex";
          pill.style.alignItems = "center";
          pill.style.gap = "4px";
          pill.style.padding = "3px 10px 3px 6px";
          pill.style.borderRadius = "999px";
          pill.style.background = "#ffffff";
          pill.style.border = `2.5px solid ${RIVER_COLOR}`;
          pill.style.boxShadow = "0 1px 3px rgba(0,0,0,0.3)";
          pill.style.cursor = "pointer";
          pill.style.fontSize = "12px";
          pill.style.fontWeight = "700";
          pill.style.color = RIVER_COLOR;
          pill.style.whiteSpace = "nowrap";
          const dot = document.createElement("span");
          dot.setAttribute("aria-hidden", "true");
          dot.style.width = "8px";
          dot.style.height = "8px";
          dot.style.borderRadius = "50%";
          dot.style.background = RIVER_COLOR;
          const text = document.createElement("span");
          text.textContent = river.name;
          pill.appendChild(dot);
          pill.appendChild(text);
          const activate = () => onRiverLineSelect?.(river.riverId);
          pill.addEventListener("click", (ev) => {
            ev.stopPropagation();
            activate();
          });
          pill.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              activate();
            }
          });
          new Marker({ element: pill }).setLngLat(river.labelAnchor).addTo(map);
          riverLineLabelElsRef.current[river.riverId] = { pill, dot };
        } catch (err) {
          console.error(`[RouteMap] 河川${river.riverId}のラベルピン描画に失敗:`, err);
        }
      });

      // ---- 隠れている水の道（hiddenWaterways。2026-08-23、42回目改修で新規追加） ----
      // 「水を学ぶ」ページ用。すみれさんご提供の`hidden_waterways_3wards_mvp.geojson`
      // （OpenStreetMap由来、confidence: estimated）を元に、呼び出し側が1区間＝1エントリの形に
      // 変換して渡す。riverLinesと違い常時表示ではなく、`showHiddenWaterways`
      // （地図近くのチェックボックス）がtrueのときだけ見える（初期表示状態もここで反映する。
      // 32回目改修の教訓：DOM生成時点で正しい初期状態を設定し、あとから効くuseEffectだけに
      // 頼らない）。見た目は「濃いグレーの太めの点線」というご指示に対応し、常時表示の河川線
      // （細い青実線）とはっきり区別できる色・線種にしている。点線に見えるよう、線幅に対して
      // 短いdasharrayとstroke-linecap: round（makeLinePathで共通設定済み）を組み合わせている。
      (hiddenWaterways ?? []).forEach((waterway) => {
        try {
          if (!svg) return;
          const hitArea = makeLinePath(HIDDEN_WATERWAY_COLOR, 16, 0, false);
          hitArea.style.cursor = onHiddenWaterwaySelect ? "pointer" : "default";
          // 【重要】41回目改修で発覚した「.lineOverlayのpointer-events: noneが子要素に継承され、
          // 明示的にautoへ上書きしないとクリックを受け取れない」不具合を、この新規レイヤーでは
          // 最初から踏まないようにする。
          hitArea.style.pointerEvents = "auto";
          // riverLines（線とは別に常時表示のDOM Markerピルがあり、キーボード操作・スクリーン
          // リーダーはそちらから選べる）と異なり、hiddenWaterwaysには線そのもの以外に選ぶ手段が
          // ないため、hitAreaをaria-hiddenにせず、choPolygonと同じくrole="button"・tabindex・
          // aria-label・キーボード操作（Enter/Space）を直接持たせる。
          hitArea.setAttribute("role", "button");
          hitArea.setAttribute("tabindex", "0");
          hitArea.setAttribute(
            "aria-label",
            `${waterway.name ?? "名称未登録の暗渠・覆われた水路"}の詳細を見る`
          );
          hitArea.setAttribute("data-hidden-waterway-id", waterway.id);
          const activateHiddenWaterway = () => onHiddenWaterwaySelect?.(waterway.id);
          hitArea.addEventListener("click", (ev) => {
            ev.stopPropagation();
            activateHiddenWaterway();
          });
          hitArea.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              activateHiddenWaterway();
            }
          });
          const line = makeLinePath(HIDDEN_WATERWAY_COLOR, 4.6, 0.9, false);
          // makeLinePathのdashed引数は既存の河川線・道路線で使う"9,7"（破線）固定のため、
          // 「点線」の見た目にするにはここで別のdasharrayに上書きする。線幅(4.6)とほぼ同じ短い
          // ダッシュ長＋round linecapにすることで、破線ではなく点が並んだように見える。
          line.setAttribute("stroke-dasharray", "1,9");
          const initiallyVisible = !!showHiddenWaterways;
          line.style.display = initiallyVisible ? "" : "none";
          hitArea.style.display = initiallyVisible ? "" : "none";
          svg.appendChild(hitArea);
          svg.appendChild(line);
          hiddenWaterwayRefs.current[waterway.id] = { line, hitArea, coords: waterway.coords };
        } catch (err) {
          console.error(`[RouteMap] 隠れている水の道${waterway.id}の描画に失敗:`, err);
        }
      });

      // ---- 現在地マーカー：白い円の縁取り＋進行方向を示す橙色の矢印 ----
      // route（およびcurrentPosition）がnullのとき（14回目改修：都電コース等）は、
      // 辿っている「現在地」という概念自体がないため、マーカーを作らない。
      if (route && currentPosition) {
        const arrowWrap = document.createElement("div");
        arrowWrap.setAttribute("aria-hidden", "true");
        arrowWrap.style.width = "30px";
        arrowWrap.style.height = "30px";
        arrowWrap.style.display = "flex";
        arrowWrap.style.alignItems = "center";
        arrowWrap.style.justifyContent = "center";
        arrowWrap.style.borderRadius = "50%";
        arrowWrap.style.background = "rgba(255,255,255,0.94)";
        arrowWrap.style.boxShadow = "0 2px 6px rgba(0,0,0,0.35)";

        const arrowEl = document.createElement("div");
        arrowEl.style.width = "0";
        arrowEl.style.height = "0";
        arrowEl.style.borderLeft = "7px solid transparent";
        arrowEl.style.borderRight = "7px solid transparent";
        arrowEl.style.borderBottom = "13px solid #a6440c";
        arrowWrap.appendChild(arrowEl);

        currentMarkerRef.current = new Marker({
          element: arrowWrap,
          rotationAlignment: "map",
          rotation: bearingDeg,
        })
          .setLngLat([currentPosition.longitude, currentPosition.latitude])
          .addTo(map);
      }

      // ---- SVG路線・ルート線の座標更新 ----
      // map.project()で経緯度を画面ピクセル座標に変換し、SVGのpath（d属性）として描く。
      // パン・ズーム・回転のたびに座標がずれるため、地図が動くたび（move）・コンテナの
      // サイズが変わるたび（resize）に再計算する。
      const pointsToPathD = (coords: [number, number][]) =>
        coords
          .map((c, i) => {
            const pt = map.project(c);
            return `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          })
          .join(" ");

      // 標高帯の縁取り線の太さ。
      // 【2026-08-20追記（9回目改修）】東京都全体データ（contourTokyo。downsampleにより許容誤差
      // epsilonDegが大きい）で実機確認したところ、隣り合う標高帯の境界が独立に間引かれているため
      // 最大約185m（実測値）もずれることがあり、固定1.1pxの縁取りでは継ぎ目の隙間を隠しきれず、
      // 白い隙間（すみれさんの表現：稲妻状の白い欠け）が見えてしまうことが分かった。
      // 【同日さらに追記】いったん、epsilonDegを現在のズームでの画面ピクセル数に変換して動的に
      // 太さを決める方式を試したが、街区レベルまでズームインすると縁取りが不自然に太く・丸く
      // 見えてしまうという新たな指摘（すみれさん：「縁取りも一層不自然」）を受けて撤回した。
      // 東京都全体データはもともと約180m単位に間引かれた粗い参考表示であり、どんな太さの縁取りを
      // 選んでも「街区レベルの精密さ」と「継ぎ目を完全に隠す」を両立できないため、ズームに関わらず
      // 一定の太さにとどめる方針にした。東京都全体データ（contourTokyo）は気持ち太めに、対象ルート
      // 周辺の細かいデータ（contourWards、もともと隙間が目立たない）は元の1.1pxのままにしている。
      const TOKYO_BAND_STROKE_WIDTH_PX = 2.2;
      const WARDS_BAND_STROKE_WIDTH_PX = 1.1;

      const updateOverlay = () => {
        (contourTokyo.elevationBands ?? []).forEach((band) => {
          const path = tokyoBandPathRefs.current[`${band.elevationLowM}-${band.elevationHighM}`];
          if (!path) return;
          const d = band.rings
            .map((ring) => `${pointsToPathD(ring.geometry.coordinates)} Z`)
            .join(" ");
          path.setAttribute("d", d);
          path.setAttribute("stroke-width", String(TOKYO_BAND_STROKE_WIDTH_PX));
        });
        (contourWards.elevationBands ?? []).forEach((band) => {
          const path = elevationBandPathRefs.current[`${band.elevationLowM}-${band.elevationHighM}`];
          if (!path) return;
          // 各リングを"Z"で閉じたうえでfill-rule="evenodd"にしているため、
          // 穴（より高い区域）が正しくくり抜かれる
          const d = band.rings
            .map((ring) => `${pointsToPathD(ring.geometry.coordinates)} Z`)
            .join(" ");
          path.setAttribute("d", d);
          path.setAttribute("stroke-width", String(WARDS_BAND_STROKE_WIDTH_PX));
        });
        contourWards.levels.forEach((level) => {
          const path = contourPathRefs.current[level.elevationM];
          if (!path) return;
          const d = level.segments.map((seg) => pointsToPathD(seg.geometry.coordinates)).join(" ");
          path.setAttribute("d", d);
        });
        if (tokyoBoundaryPathRef.current) {
          const d = `${pointsToPathD(tokyoBoundary.ring.geometry.coordinates)} Z`;
          tokyoBoundaryPathRef.current.setAttribute("d", d);
        }
        (hydrologyWards.waterBodies ?? []).forEach((wb) => {
          const path = waterBodyPathRefs.current[wb.id];
          if (!path) return;
          const d = wb.geometry.coordinates.map((ring) => `${pointsToPathD(ring)} Z`).join(" ");
          path.setAttribute("d", d);
        });
        (constructionAreas ?? []).forEach((area) => {
          const path = constructionAreaPathRefs.current[area.id];
          if (!path) return;
          path.setAttribute("d", `${pointsToPathD(area.ring)} Z`);
        });
        (choPolygons ?? []).forEach((cho) => {
          const path = choPolygonPathRefs.current[cho.areaCode];
          if (!path) return;
          const d = cho.rings.map((ring) => `${pointsToPathD(ring)} Z`).join(" ");
          path.setAttribute("d", d);
        });
        (wardOutlines ?? []).forEach((ward) => {
          const path = wardOutlinePathRefs.current[ward.city];
          if (!path) return;
          const d = ward.rings.map((ring) => `${pointsToPathD(ring)} Z`).join(" ");
          path.setAttribute("d", d);
        });
        (hydrologyWards.rivers ?? []).forEach((river) => {
          const d = pointsToPathD(river.geometry.coordinates);
          const path = riverPathRefs.current[river.id];
          if (path) path.setAttribute("d", d);
          const halo = riverHaloPathRefs.current[river.id];
          if (halo) halo.setAttribute("d", d);
        });
        riverLineSegmentRefs.current.forEach(({ line, hitArea, coords }) => {
          const d = pointsToPathD(coords);
          line.setAttribute("d", d);
          hitArea.setAttribute("d", d);
        });
        Object.values(hiddenWaterwayRefs.current).forEach(({ line, hitArea, coords }) => {
          const d = pointsToPathD(coords);
          line.setAttribute("d", d);
          hitArea.setAttribute("d", d);
        });
        railNetwork.lines.forEach((line) => {
          const refs = railPathRefs.current[line.lineKey];
          if (!refs) return;
          const d = line.segments.map((seg) => pointsToPathD(seg.geometry.coordinates)).join(" ");
          refs.casing.setAttribute("d", d);
          refs.line.setAttribute("d", d);
        });
        if (routePathRefs.current) {
          const d = pointsToPathD(coordinates);
          routePathRefs.current.casing.setAttribute("d", d);
          routePathRefs.current.line.setAttribute("d", d);
        }
      };
      updateOverlay();
      map.on("move", updateOverlay);
      map.on("resize", updateOverlay);

      // ---- レイヤー表示/非表示の初期状態を反映 ----
      // 以後のON/OFF切り替えは、下のuseEffect（[mapLayers]依存）がmapRef/各pathRefを直接操作する。
      Object.values(contourPathRefs.current).forEach((path) => {
        path.style.display = mapLayers.contourLines ? "" : "none";
      });
      Object.values(elevationBandPathRefs.current).forEach((path) => {
        path.style.display = mapLayers.elevationBands ? "" : "none";
      });
      Object.values(tokyoBandPathRefs.current).forEach((path) => {
        path.style.display = mapLayers.elevationBands ? "" : "none";
      });
      Object.values(riverPathRefs.current).forEach((path) => {
        path.style.display = mapLayers.hydrology ? "" : "none";
      });
      Object.values(riverHaloPathRefs.current).forEach((path) => {
        path.style.display = mapLayers.hydrology ? "" : "none";
      });
      Object.values(waterBodyPathRefs.current).forEach((path) => {
        path.style.display = mapLayers.hydrology ? "" : "none";
      });
      HAZARD_LAYERS.forEach((h) => {
        try {
          map.setLayoutProperty(h.id, "visibility", mapLayers.hazard[h.key] ? "visible" : "none");
        } catch (err) {
          console.error(`[RouteMap] ハザードレイヤー${h.id}の初期表示設定に失敗:`, err);
        }
      });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      currentMarkerRef.current = null;
      if (svgEl) {
        svgEl.innerHTML = "";
      }
    };
    // 初回マーカー位置・向きは初期化時のpropsのみ使う。以後の追従は下のuseEffectで行う。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  // progress変化に応じた現在地マーカーの位置・向きの追従（route/currentPositionがnullのときは何もしない）
  useEffect(() => {
    if (!currentPosition) return;
    currentMarkerRef.current?.setLngLat([currentPosition.longitude, currentPosition.latitude]);
    currentMarkerRef.current?.setRotation(bearingDeg);
  }, [currentPosition, bearingDeg]);

  // 移動手段切替（表示路線）に応じて、鉄道路線（SVGの縁取り＋路線色）の強調・非強調を切り替える。
  // 【2026-08-20追記（13回目改修）】「6テーマ」構成で、テーマ「交通の上下」以外が選ばれている
  // （＝showRailLinesがfalse）ときは、強調の有無に関わらず鉄道路線そのものを完全に非表示にする。
  useEffect(() => {
    railNetwork.lines.forEach((line) => {
      const refs = railPathRefs.current[line.lineKey];
      if (!refs) return;
      if (!showRailLines) {
        refs.line.setAttribute("stroke-opacity", "0");
        refs.casing.setAttribute("stroke-opacity", "0");
        return;
      }
      const isFocused = highlightLine === "all" || highlightLine === line.lineKey;
      refs.line.setAttribute(
        "stroke-opacity",
        String(isFocused ? (line.levelType === "underground" ? 0.9 : 0.95) : 0.15)
      );
      refs.casing.setAttribute("stroke-opacity", String(isFocused ? 0.85 : 0.15));
    });
    // 【2026-08-22追記（32回目改修）】駅・停留場の小さな円マーカーも、路線の表示/非表示に連動させる
    // （これまではshowRailLinesに関わらず常時表示されていた）。
    railStationMarkerElsRef.current.forEach((el) => {
      el.style.display = showRailLines ? "" : "none";
    });
  }, [highlightLine, showRailLines]);

  // 「駅の階層図」バッジの出し分け（13回目改修で追加）。マーカー自体は作り直さず、
  // display切替だけで対象10駅すべて／工事情報のある駅のみ／非表示、を切り替える。
  useEffect(() => {
    const constructionStationIds = new Set(
      stationLayerStructure.stations
        .filter((s) => (s.constructionNotes?.length ?? 0) > 0)
        .map((s) => s.id)
    );
    Object.entries(stationBadgeElsRef.current).forEach(([id, els]) => {
      const visible =
        stationBadgeFilter === "all" ||
        (stationBadgeFilter === "constructionOnly" && constructionStationIds.has(id));
      els.forEach((el) => {
        el.style.display = visible ? "flex" : "none";
      });
    });
  }, [stationBadgeFilter]);

  // レイヤー切り替え（MapLayerToggle）に応じて、参考等高線・標高の色分け・ハザードマップ各レイヤーの
  // 表示/非表示を切り替える。SVGのpath・マップのレイヤーいずれも作り直さず、既存の要素に対して
  // display/visibilityを変更するだけなので、マップ全体の再読み込みは発生しない。
  useEffect(() => {
    Object.values(contourPathRefs.current).forEach((path) => {
      path.style.display = mapLayers.contourLines ? "" : "none";
    });
    Object.values(elevationBandPathRefs.current).forEach((path) => {
      path.style.display = mapLayers.elevationBands ? "" : "none";
    });
    Object.values(tokyoBandPathRefs.current).forEach((path) => {
      path.style.display = mapLayers.elevationBands ? "" : "none";
    });
    Object.values(riverPathRefs.current).forEach((path) => {
      path.style.display = mapLayers.hydrology ? "" : "none";
    });
    Object.values(waterBodyPathRefs.current).forEach((path) => {
      path.style.display = mapLayers.hydrology ? "" : "none";
    });
    const map = mapRef.current;
    if (!map) return;
    HAZARD_LAYERS.forEach((h) => {
      try {
        if (map.getLayer(h.id)) {
          map.setLayoutProperty(h.id, "visibility", mapLayers.hazard[h.key] ? "visible" : "none");
        }
      } catch (err) {
        console.error(`[RouteMap] ハザードレイヤー${h.id}の表示切替に失敗:`, err);
      }
    });
  }, [mapLayers]);

  // riverLinesのうち選択中の河川（selectedRiverId）を強調し、それ以外は薄く退かせる
  // （2026-08-23、39回目改修で新規追加。旧riverEntryの強調表示ロジックを、river_idベースの
  // 複数河川選択に置き換えたもの）。マーカー自体は作り直さず、既存のline/hitArea・
  // ラベルピンのstyle/属性だけを切り替える。
  useEffect(() => {
    riverLineSegmentRefs.current.forEach(({ riverId, line }) => {
      const isSelected = riverId === selectedRiverId;
      const dimmed = !!selectedRiverId && !isSelected;
      line.setAttribute("stroke-width", isSelected ? "5.5" : "3.4");
      line.setAttribute("stroke", isSelected ? "#1f6fa8" : RIVER_COLOR);
      line.setAttribute("stroke-opacity", dimmed ? "0.18" : "0.85");
    });
    Object.entries(riverLineLabelElsRef.current).forEach(([riverId, { pill, dot }]) => {
      const isSelected = riverId === selectedRiverId;
      pill.style.background = isSelected ? RIVER_COLOR : "#ffffff";
      pill.style.color = isSelected ? "#ffffff" : RIVER_COLOR;
      dot.style.background = isSelected ? "#ffffff" : RIVER_COLOR;
    });
  }, [riverLines, selectedRiverId]);

  /**
   * 隠れている水の道（hiddenWaterways）レイヤーの表示・非表示を、`showHiddenWaterways`
   * （地図近くのチェックボックス）に応じて切り替える（2026-08-23、42回目改修で新規追加）。
   * DOM要素自体は最初のマウント時に一度だけ作られ、propsの変化では作り直されないため
   * （RouteMapのDOM生成用useEffectは[route]のみに依存。wardFilterの切り替えと同じ制約）、
   * ここでは既存要素のdisplayスタイルだけを切り替える。
   */
  useEffect(() => {
    Object.values(hiddenWaterwayRefs.current).forEach(({ line, hitArea }) => {
      line.style.display = showHiddenWaterways ? "" : "none";
      hitArea.style.display = showHiddenWaterways ? "" : "none";
    });
  }, [hiddenWaterways, showHiddenWaterways]);

  /**
   * 選択中の隠れている水の道（selectedHiddenWaterwayId）を強調表示する
   * （2026-08-23、42回目改修で新規追加）。選択中の区間は色を変えて太くし、それ以外は既定の
   * 見た目（HIDDEN_WATERWAY_COLOR）に戻す。選択解除時（null）は全区間を既定の見た目に戻す。
   */
  useEffect(() => {
    Object.entries(hiddenWaterwayRefs.current).forEach(([id, { line }]) => {
      const isSelected = id === selectedHiddenWaterwayId;
      line.setAttribute("stroke", isSelected ? HIDDEN_WATERWAY_SELECTED_COLOR : HIDDEN_WATERWAY_COLOR);
      line.setAttribute("stroke-width", isSelected ? "6.4" : "4.6");
      line.setAttribute("stroke-opacity", isSelected ? "1" : "0.9");
    });
  }, [hiddenWaterways, selectedHiddenWaterwayId]);

  /**
   * 町丁目選択レイヤー（choPolygons）のうち、`highlightedAreaCodes`に含まれる町丁目を強調し、
   * それ以外は既定表示に戻す（2026-08-23、40回目改修で新規追加。41回目改修で調整）。
   * 【操作】2「町丁目を押したらオレンジ色で強調する」・6「複数町丁目にまたがる工事は、
   * 関係するすべての面を強調する」に対応（呼び出し側が`highlightedAreaCodes`に複数件渡せば、
   * ここでは件数に関わらず同じロジックで全て強調する）。マーカー自体は作り直さず、
   * 既存のpath要素のstyle/属性だけを切り替える。
   * 【41回目改修】すみれさんのご指示「選択したらその丁目のポリゴンの外枠が強調され」に対応し、
   * 強調時は塗りだけでなく外枠（stroke）を太く・濃くすることを主にする。また、強調を解除した
   * ときに戻す既定色は、単一の固定グレーではなく、その町丁目に実際に関連工事があるかどうか
   * （cho.hasConstruction）に応じた色（CHO_HAS_DATA_*／CHO_NO_DATA_*）に戻すようにした
   * （でないと「あらかじめ色をつける」表示が、一度選択して解除すると消えてしまうため）。
   */
  useEffect(() => {
    const highlighted = new Set(highlightedAreaCodes ?? []);
    const hasConstructionByAreaCode = new Map(
      (choPolygons ?? []).map((cho) => [cho.areaCode, cho.hasConstruction])
    );
    Object.entries(choPolygonPathRefs.current).forEach(([areaCode, path]) => {
      const isHighlighted = highlighted.has(areaCode);
      if (isHighlighted) {
        const hasConstruction = hasConstructionByAreaCode.get(areaCode) ?? false;
        path.setAttribute("fill", hasConstruction ? CHO_HAS_DATA_FILL : CHO_NO_DATA_FILL);
        path.setAttribute(
          "fill-opacity",
          hasConstruction ? CHO_HAS_DATA_FILL_OPACITY : "0.14"
        );
        path.setAttribute("stroke", CHO_SELECTED_STROKE);
        path.setAttribute("stroke-opacity", "0.95");
        path.setAttribute("stroke-width", CHO_SELECTED_STROKE_WIDTH);
      } else {
        const hasConstruction = hasConstructionByAreaCode.get(areaCode) ?? false;
        if (hasConstruction) {
          path.setAttribute("fill", CHO_HAS_DATA_FILL);
          path.setAttribute("fill-opacity", CHO_HAS_DATA_FILL_OPACITY);
          path.setAttribute("stroke", CHO_HAS_DATA_STROKE);
          path.setAttribute("stroke-opacity", CHO_HAS_DATA_STROKE_OPACITY);
        } else {
          path.setAttribute("fill", CHO_NO_DATA_FILL);
          path.setAttribute("fill-opacity", CHO_NO_DATA_FILL_OPACITY);
          path.setAttribute("stroke", CHO_NO_DATA_STROKE);
          path.setAttribute("stroke-opacity", CHO_NO_DATA_STROKE_OPACITY);
        }
        path.setAttribute("stroke-width", "1");
      }
    });
  }, [choPolygons, highlightedAreaCodes]);

  /**
   * 区フィルター（wardFilter）に応じて、町丁目ポリゴンの表示・非表示を切り替える
   * （41回目改修で新規追加）。すみれさんのご依頼「すべて／新宿区／豊島区／文京区」の絞り込みに
   * 対応。ポリゴンのDOM要素自体は最初のマウント時に一度だけ作られ、propsの変化では作り直されない
   * ため（RouteMapのDOM生成用useEffectは[route]のみに依存）、ここでは既存要素のdisplayスタイルだけを
   * 切り替える。choPolygonCityRefに、マウント時に控えておいた「どの区に属すか」を使って判定する。
   */
  useEffect(() => {
    Object.entries(choPolygonPathRefs.current).forEach(([areaCode, path]) => {
      const city = choPolygonCityRef.current[areaCode];
      const visible = !wardFilter || wardFilter === "all" || city === wardFilter;
      path.style.display = visible ? "" : "none";
    });
  }, [choPolygons, wardFilter]);

  /**
   * 【2026-08-22追記（37回目改修）】focusPointIdが変わるたびに、地図をその地点へ寄せ（flyTo）、
   * 対応するpointFeatureマーカーを一時的に大きく・枠つきにして強調表示する（他のマーカーは既定の
   * 見た目に戻す）。「一覧で選んで地図で確認する」導線のために追加した。
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // 強調表示のリセット・付与は、DOM要素に直接styleを当てるだけにとどめる（Reactの再レンダーを
    // 経由しない。pointFeatureは素のDOM要素として作られているため、他のマーカー同様この方式で統一）。
    Object.entries(pointFeatureElsRef.current).forEach(([id, el]) => {
      const isFocused = id === focusPointId;
      el.style.outline = isFocused ? "3px solid #1f6fa8" : "none";
      el.style.outlineOffset = isFocused ? "2px" : "0";
      el.style.transform = isFocused ? "scale(1.5)" : "scale(1)";
      el.style.zIndex = isFocused ? "5" : "1";
    });
    if (!focusPointId) return;
    const feature = (pointFeatures ?? []).find((f) => f.id === focusPointId);
    if (!feature) return;
    map.flyTo({
      center: [feature.longitude, feature.latitude],
      zoom: Math.max(map.getZoom(), 15.5),
      essential: true,
      duration: 700,
    });
  }, [focusPointId, pointFeatures]);

  // 「駅の階層図」オーバーレイをEscapeキーで閉じられるようにする（12回目改修）
  useEffect(() => {
    if (!selectedStationId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedStationId(null);
        onStationSelect?.(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // onStationSelectは呼び出し側で毎レンダー新しい関数になりうるが、値そのものは通知だけに
    // 使うため依存配列には含めない（含めるとキー操作のたびにリスナーの付け外しが増えるだけで、
    // 挙動には影響しない）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStationId]);

  // 地図の読み上げ用説明文（13回目改修で動的化）。「6テーマ」構成で選ばれているテーマに応じて
  // 実際に地図上に出ているものだけを説明する（テーマ未選択時は徒歩ルートのみのシンプルな説明になる）。
  const mapAriaLabel = (() => {
    const parts = route
      ? [`${route.name} の平面図。徒歩ルート（橙色の矢印が現在地）を中心に表示。`]
      : [`${mapTitle ?? "路線図"}。`];
    if (showRailLines) {
      parts.push("都電荒川線・副都心線・JR山手線の路線と各駅も表示。");
    }
    if (stationBadgeFilter === "all") {
      // 【2026-08-21追記（26回目改修）】雑司が谷駅／鬼子母神前停留場をdirectOfficialLinkから
      // operatorExplorerへ変更したため、現時点ではこの10駅すべてが同じ「階層図・事業者選択画面」を
      // 開く挙動になり、矢印アイコンの直接誘導バッジは使用していない。directOfficialLinkの仕組み自体は
      // 削除していないため、今後別の駅で再び使うことも想定し、説明文は固定の駅名を挙げない表現にした。
      parts.push("橙色の正方形バッジは対象10駅の階層図（駅の上下構造）、または電車の顔から事業者を選ぶ画面を開ける。");
    } else if (stationBadgeFilter === "constructionOnly") {
      const names = stationLayerStructure.stations
        .filter((s) => (s.constructionNotes?.length ?? 0) > 0)
        .map((s) => s.displayName)
        .join("・");
      parts.push(`橙色の正方形バッジは工事情報がある${names}の階層図を開ける。`);
    }
    if (mapLayers.elevationBands) parts.push("標高の色分けを表示。");
    if (mapLayers.contourLines) parts.push("参考等高線を表示。");
    if (mapLayers.hydrology) parts.push("河川・池を表示。");
    if (pointFeatures && pointFeatures.length > 0) {
      const areaFeatures = pointFeatures.filter((f) => f.variant === "area");
      const otherFeatures = pointFeatures.filter((f) => f.variant !== "area");
      if (otherFeatures.length > 0) {
        parts.push(`丸いピンは${otherFeatures.map((f) => f.label).join("・")}を開ける（点線の縁取りは概算地点）。`);
      }
      if (areaFeatures.length > 0) {
        // 【2026-08-22追記（36回目改修）】町丁目代表点は件数が多くなりうるため、個別列挙せず
        // 「◯件」とまとめて説明する（listItem側の一覧・展開UIで個別の詳細は確認できる）。
        parts.push(
          `半透明の小さな丸は、工事の住所に含まれる町丁目の代表点（${areaFeatures.length}件）。工事そのものの位置ではなく目安。`
        );
      }
    }
    if (riverLines && riverLines.length > 0) {
      parts.push(
        `地図上の青い線は${riverLines.map((r) => r.name).join("・")}。線か、川名のピンを押すと、その川だけを選べる。`
      );
    }
    if (hiddenWaterways && hiddenWaterways.length > 0 && showHiddenWaterways) {
      parts.push(
        `濃いグレーの太い点線は、地図データ上で確認できる隠れている水の道（暗渠・覆われた水路など、${hiddenWaterways.length}区間）。実地調査ではなく地図データに基づく推定表示。線を押すと詳細を確認できる。`
      );
    }
    if (constructionAreas && constructionAreas.length > 0) {
      parts.push(
        `オレンジの破線で囲んだ範囲は${constructionAreas.map((a) => a.displayLabel).join("・")}（手動確認した代表点を囲んだ概略表示。正確な施工境界を示すものではない）。`
      );
    }
    if (choPolygons && choPolygons.length > 0) {
      parts.push(
        `区画線は町丁目（${choPolygons.length}件）。関連する工事がある町丁目はあらかじめ淡い色がついている。押すと外枠が強調され、関連する工事に絞り込める。町丁目は公開住所に含まれる区画であり、工事の正確な施工場所・施工範囲を示すものではない。`
      );
    }
    if (wardOutlines && wardOutlines.length > 0) {
      parts.push(
        `太い線で${wardOutlines.map((w) => w.city).join("・")}の区の外枠を示している。`
      );
    }
    return parts.join("");
  })();

  const selectedStation = selectedStationId
    ? (stationLayerStructure.stations.find((s) => s.id === selectedStationId) ?? null)
    : null;

  // 「全体表示に戻す」は、徒歩ルートではなく東京都本土の境界線が画面のおよそ9割を占めるように
  // 表示する（すみれさんの指示：「東京都の枠が全部入って9割くらい以上は小さくしなくてもいい」）。
  // 初期表示（ページを開いた直後）は従来どおり徒歩ルート中心のまま変更していない。
  const resetView = () => {
    const map = mapRef.current;
    const containerEl = containerRef.current;
    if (!map || !overviewBoundsRef.current) return;
    const w = containerEl?.clientWidth ?? 400;
    const h = containerEl?.clientHeight ?? 400;
    const overviewPadding = Math.max(8, Math.min(w, h) * 0.05);
    map.fitBounds(overviewBoundsRef.current, { padding: overviewPadding });
  };

  return (
    <>
      <div className={styles.mapWrapper}>
        <div
          ref={containerRef}
          role="img"
          aria-label={mapAriaLabel}
          className={styles.mapContainer}
        />
        {/* 鉄道路線・徒歩ルートはSVGで重ねて描画する（WebGLのlineレイヤーがこの環境で描画されない不具合の回避策） */}
        <svg ref={svgOverlayRef} className={styles.lineOverlay} aria-hidden="true" />
        <button type="button" className={`${styles.resetButton} tap-target`} onClick={resetView}>
          全体表示に戻す
        </button>
        <div className={styles.legendStack}>
          {(mapLayers.hazard.flood || mapLayers.hazard.hightide) && (
            <div className={styles.legend} aria-hidden="true">
              <p className={styles.legendCaption} style={{ marginTop: 0 }}>
                浸水の深さ（目安）
              </p>
              <div className={styles.hazardSwatches}>
                {FLOOD_DEPTH_STOPS.map((stop) => (
                  <div key={stop.label} className={styles.hazardSwatchRow}>
                    <span
                      className={styles.hazardSwatch}
                      style={{ background: hazardStopColor(stop) }}
                    />
                    <span>{stop.label}</span>
                  </div>
                ))}
              </div>
              <p className={styles.legendCaption}>洪水・高潮共通の目安（詳しくは下の説明を参照）</p>
            </div>
          )}
          {mapLayers.elevationBands && (
            <div className={styles.legend} aria-hidden="true">
              <div
                className={styles.legendGradient}
                style={{
                  background: `linear-gradient(to right, ${legendGradientStops})`,
                }}
              />
              <div className={styles.legendLabels}>
                {COLOR_STOPS.map((stop) => (
                  <span key={stop.elevationM}>{stop.elevationM}m</span>
                ))}
              </div>
              <p className={styles.legendCaption}>標高の色分け（目安）</p>
              {hasOverflowBand && (
                <div className={styles.hazardSwatchRow}>
                  <span className={styles.hazardSwatch} style={{ background: OVERFLOW_COLOR }} />
                  <span>{overflowBandLowM}m以上（山地。まとめて表示）</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {/*
        「駅の階層図」オーバーレイ（12回目改修）。地図のレイヤー・Popupの内部ではなく、
        ビューポート基準のposition: fixedで独立して表示する（.mapWrapper・.mapContainerの
        overflow: hiddenや、地図に重ねたSVGオーバーレイの手前描画の影響を受けないようにするため）。
        背景の半透明の幕をクリック、×ボタン、Escapeキーのいずれでも閉じられる。
      */}
      {selectedStation && stationOverlayDisplay === "modal" && (
        <div
          className={styles.stationOverlayBackdrop}
          onClick={() => {
            setSelectedStationId(null);
            onStationSelect?.(null);
          }}
        >
          <div
            className={styles.stationOverlayPanel}
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedStation.displayName}の階層図`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`${styles.stationOverlayClose} tap-target`}
              onClick={() => {
                setSelectedStationId(null);
                onStationSelect?.(null);
              }}
              aria-label="閉じる"
            >
              ×
            </button>
            <StationLayerPopoverContent station={selectedStation} />
          </div>
        </div>
      )}
    </>
  );
}
