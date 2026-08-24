/**
 * リサーチデータ（JSONファイル）そのままの構造に対応する型定義。
 *
 * 仕様書§20のドメインモデル（`src/types/domain.ts`）とは意図的に分けている。
 * JSONファイル側は出典・確認方法・注意書きなど、実装のドメインモデルより
 * 多くのメタ情報を持っているため、生データはこちらの型で扱い、
 * 画面表示に必要な範囲だけをドメインモデルへ変換する。
 */

import type { DataConfidence, LevelType } from "@/types/domain";

// ---- routes_mejiro-slope-to-omokagebashi.json ----

export interface RawRoutePoint {
  sequence: number;
  label: string;
  latitude: number;
  longitude: number;
  elevationM: number;
  level: LevelType;
  distanceM: number;
  confidence: DataConfidence;
  sourceIds?: string[];
}

export interface RawWalkingRoute {
  routeId: string;
  name: string;
  direction: string;
  purpose: string;
  totalDistanceM: number;
  totalElevationChangeM: number;
  routePoints: RawRoutePoint[];
  source?: unknown;
  notes?: string[];
}

// ---- station_ground_points.json ----

export interface RawStationGroundPoint {
  id: string;
  name: string;
  line: string;
  latitude: number;
  longitude: number;
  featureType: string;
  elevationM: number;
  locationSource: { method: string; acquiredAt: string };
  elevationSource: {
    publisher: string;
    title: string;
    elevationDataset: string;
    acquiredAt: string;
    confidence: DataConfidence;
  };
  representationNote?: string;
  notes?: string[];
  platformData?: Record<string, unknown>;
  entranceAccessibility?: Record<string, unknown>;
}

export interface RawStationGroundPointsDataset {
  datasetId: string;
  description: string;
  acquiredAt: string;
  points: RawStationGroundPoint[];
  routeSegmentNotes?: unknown[];
}

// ---- toden_stop_points_n02.json ----

export interface RawTodenStop {
  stationName: string;
  routeName: string;
  operator: string;
  stationCode: string;
  groupCode: string;
  representativePoint: {
    latitude: number;
    longitude: number;
    method: string;
  };
  originalGeometry: {
    type: string;
    coordinates: unknown;
  };
  recordCount: number;
  totalLineLengthM: number;
  source: string;
  sourceDate: string;
  sourceCrs: string;
  retrievedAt: string;
  comparisonWithExisting?: unknown;
  representativePointDisclaimer: string;
  crossCheckWithIndependentPoint?: unknown;
  visualVerificationOnGsiMaps: { performed: boolean; reason: string };
}

export interface RawTodenStopsDataset {
  datasetId: string;
  description: string;
  method: string;
  processingScript: string;
  sourceMetadata: unknown;
  retrievedAt: string;
  stops: RawTodenStop[];
}

// ---- rail_network_n02.json ----

export type RailLevelType = "surface" | "underground";
export type RailLineStyle = "solid" | "dashed";

export interface RailSegment {
  geometry: { type: "LineString"; coordinates: [number, number][] };
  lengthM: number;
}

export interface RailStation {
  stationName: string;
  stationCode: string;
  groupCode: string;
  representativePoint: { latitude: number; longitude: number; method: string };
  totalLineLengthM: number;
}

export interface RailLine {
  lineKey: "toden-arakawa" | "fukutoshin" | "yamanote";
  routeName: string;
  displayName: string;
  operator: string;
  levelType: RailLevelType;
  lineStyle: RailLineStyle;
  displayColor: string;
  colorNote: string;
  segmentCount: number;
  segments: RailSegment[];
  stations: RailStation[];
}

export interface RawRailNetworkDataset {
  datasetId: string;
  description: string;
  boundingBoxUsed: { latMin: number; latMax: number; lonMin: number; lonMax: number; note: string };
  sourceMetadata: unknown;
  method: unknown;
  levelTypeDisclaimer: string;
  colorDisclaimer: string;
  retrievedAt: string;
  lines: RailLine[];
}

// ---- contours_*.json（scripts/generate_contours.mjsが生成する参考等高線） ----

export interface ContourSegment {
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

export interface ContourLevel {
  /** この等高線の標高（メートル） */
  elevationM: number;
  /** majorIntervalMの倍数（例：10mごと）かどうか。太線表示の目安に使う */
  major: boolean;
  segmentCount: number;
  segments: ContourSegment[];
}

/** 標高の色分け（塗りつぶし）用の面データの1リング。閉じたポリゴンの外周または穴（より高い区域）を表す。 */
export interface ElevationBandRing {
  geometry: { type: "LinearRing"; coordinates: [number, number][] };
}

/**
 * 標高帯[elevationLowM, elevationHighM)を表す塗りつぶし面。
 * 複数のringを持つことがある（穴＝より高い区域や、離れた区域が複数あるため）。
 * 色そのものはこのファイルには含まれない（アプリ側のsrc/lib/elevationColor.tsで標高値から算出する）。
 */
export interface ElevationBand {
  elevationLowM: number;
  elevationHighM: number;
  ringCount: number;
  rings: ElevationBandRing[];
  /**
   * trueの場合、この帯は--bandMaxMで打ち切った標高より高い区域を「まとめて1枚」覆う特別な帯
   * （generate_contours.mjs参照）。通常の標高グラデーションではなく、elevationColor.tsの
   * OVERFLOW_COLOR（青紫）で塗る（9回目改修で追加。すみれさんのフィードバック：
   * 「わく（境界線）の左側（山地）が色がついていないのは違和感がある。青紫で表現したらどうか」）。
   */
  overflowFill?: boolean;
}

export interface RawContourDataset {
  datasetId: string;
  description: string;
  boundingBoxUsed: { latMin: number; latMax: number; lonMin: number; lonMax: number; note: string };
  sourceMetadata: unknown;
  method: string;
  intervalM: number;
  /** 標高帯（塗りつぶし色分け）の帯の太さ。旧バージョンのファイル（このフィールドがない場合）ではintervalMと同じ値として扱う */
  bandIntervalM?: number;
  majorIntervalM: number;
  zoomUsed: number;
  /**
   * 簡易間引き（Douglas-Peucker）の許容誤差（経度の度数）。9回目改修で追加、旧バージョンのファイル
   * （このフィールドがない場合）ではundefined。隣り合う標高帯の境界線は独立に間引かれているため、
   * 境界付近で最大この誤差ぶんずれることがある。RouteMap.tsxはこれを使って、現在の地図の縮尺に
   * 応じた継ぎ目隠し用の縁取り線の太さを動的に計算する（値がない場合は固定の太さにフォールバックする）。
   */
  epsilonDeg?: number;
  elevationRangeM: { min: number; max: number };
  retrievedAt: string;
  levels: ContourLevel[];
  /** 標高の色分け用の面データ。旧バージョンのファイル（このフィールドがない場合）との互換のためoptional */
  elevationBands?: ElevationBand[];
  /** 等高線・標高帯の抽出処理に渡す前にグリッドを間引いた倍率（9回目改修で追加、東京都全体等の広域データのメモリ対策）。1なら間引きなし */
  gridDownsample?: number;
  /** 等高線（線）の生成を打ち切った標高の上限（9回目改修で追加）。nullなら上限なし。実際の最大標高はelevationRangeMを参照 */
  contourMaxM?: number | null;
  /** 標高帯（塗りつぶし）の生成を打ち切った標高の上限（9回目改修で追加）。nullなら上限なし */
  bandMaxM?: number | null;
}

// ---- hydrology_*.json（scripts/generate_hydrology.mjsが生成する河川・池沼データ） ----

/** OSMのwaterwayタグの値をそのまま保持する（river/stream/canal/ditch等）。将来値が増えても壊れないようstring扱い */
export interface RawRiverSegment {
  id: string;
  name: string | null;
  waterway: string;
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

/**
 * "riverChannel"：OSMのnatural=waterポリゴンのうち、名前がなく細長い（川の流路に沿った）形状のもの。
 * 独立した池ではなく「川はここでこのくらいの幅がある」という川自体の水域幅を表しているとみなし、
 * RouteMap.tsxでは池としてではなく川の一部として（riverと同じ色・スタイルで）描画する
 * （10回目改修つづき。generate_hydrology.mjsのclassifyWaterBody()のコメント参照）。
 */
export type WaterBodyKind = "pond" | "lake" | "reservoir" | "moat" | "basin" | "riverChannel" | "unknown";

export interface RawWaterBody {
  id: string;
  name: string | null;
  kind: WaterBodyKind;
  /** 外周のみ（穴は今回のバージョンでは非対応。generate_hydrology.mjsのコメント参照） */
  geometry: { type: "Polygon"; coordinates: [number, number][][] };
}

export interface RawHydrologyDataset {
  datasetId: string;
  description: string;
  boundingBoxUsed: { latMin: number; latMax: number; lonMin: number; lonMax: number; note: string };
  sourceMetadata: unknown;
  /** OpenStreetMap由来のためデータセット全体を一律「推定（estimated）」として扱う */
  confidence: DataConfidence;
  retrievedAt: string;
  rivers: RawRiverSegment[];
  waterBodies: RawWaterBody[];
}

// ---- flood_control_facilities.json（治水施設〔分水路・調節池等〕の参考情報） ----

/**
 * UndergroundDepthConcept.tsx（「地下の世界をのぞいてみる」概念図）で使用する治水施設1件分。
 * 断面図（CrossSectionDiorama）とは独立した、標高ではなく深さ・規模の概念的な紹介用データ。
 * 対象地域_一次情報リサーチメモ.md §2.4・§2.7参照
 */
export interface RawFloodControlFacility {
  id: string;
  name: string;
  facilityType: string;
  operator: string;
  location: string;
  /** trueなら対象ルート（面影橋・胸突坂周辺）に比較的近い施設、falseなら深さ等の比較参考のためだけに掲載した別区間の施設 */
  nearRoute: boolean;
  proximityNote?: string;
  scaleNote?: string;
  /** 埋設深度・施設の深さに関する参考情報。確認できていない場合はnull */
  depthNote?: string | null;
  completedNote?: string;
  purposeNote?: string;
  confidence: DataConfidence;
  sourceMetadata: unknown;
  notes?: string[];
}

export interface RawFloodControlDataset {
  datasetId: string;
  description: string;
  retrievedAt: string;
  facilities: RawFloodControlFacility[];
}

// ---- station_layer_structure.json（駅の階層図。地図上の駅マーカー選択時の吹き出し用） ----

/**
 * 駅の階層図で使う「階」の位置づけ。levelOrderが小さいほど上（地上・高架側）、
 * 大きいほど下（地下深く）。特定の階数が公式資料で確認できなかった要素は、
 * 個別の階（B1/B2等）には割り当てず、levelId: "unconfirmed"の専用バケツに入れる
 * （「公式資料で確認できた階数だけを表示する」という表現ルールのため）。
 */
export type StationLayerLevelId =
  | "elevated"
  | "surface"
  | "B1"
  | "B2"
  | "B3"
  | "B4"
  | "B5"
  | "B6"
  | "unconfirmed";

export type StationLayerItemType =
  | "platform"
  | "concourse"
  | "passage"
  | "shop"
  | "entrance"
  | "street"
  | "river"
  | "note";

/** 事業者ごとの色分けキー。実際の配色はコンポーネント側（operatorColors）で定義する */
export type StationLayerOperatorKey =
  | "jr-east"
  | "tokyo-metro"
  | "toei"
  | "tobu"
  | "seibu"
  | "odakyu"
  | "keio"
  | "toden";

export interface StationLayerItem {
  operatorKey: StationLayerOperatorKey;
  operatorLabel: string;
  line?: string;
  label: string;
  itemType: StationLayerItemType;
  confidence: DataConfidence;
  note?: string;
}

export interface StationLayerLevel {
  levelId: StationLayerLevelId;
  levelLabel: string;
  items: StationLayerItem[];
}

export interface StationLayerRelatedFeature {
  featureType: "river" | "road" | "expressway" | "other";
  name: string;
  note: string;
  confidence: DataConfidence;
}

export interface StationLayerConstructionNote {
  note: string;
  confirmedAt: string;
}

export interface StationLayerOfficialLink {
  operatorLabel: string;
  url: string;
}

/**
 * 「電車の顔から事業者を選ぶ」画面（StationOperatorExplorer）用のデータ（2026-08-21、15回目改修で新規追加）。
 *
 * 経緯：池袋駅のように複数事業者が乗り入れる駅について、すみれさんから「池袋駅を一つの施設として
 * 扱わず、複数の事業者によって構成されていることが一目で分かる表示にする」というご指示を受けた。
 * アプリ独自の統合階層図（StationLayerLevel/StationLayerItem）は作らず、事業者ごとの「電車の顔」を
 * 選ぶと、その事業者の公式サイトへの2種類のリンク（駅情報・安全への取り組み）を案内する構成にする。
 *
 * この`operatorExplorer`がstationに設定されている場合、StationLayerPopoverはlevels（階層図）を
 * 描画せず、この画面（StationOperatorExplorer）だけを表示する。levelsのデータ自体は削除していない
 * （調査済みの内容を保持するため）が、この駅では表示経路として使わない。
 */
export interface StationOperatorLink {
  /** 実際にリンク先で使われている名称に合わせたボタン名 */
  label: string;
  url: string;
}

export interface StationOperatorEntry {
  operatorKey: StationLayerOperatorKey;
  operatorName: string;
  /** この駅に乗り入れる、この事業者の路線名（複数可） */
  routeNames: string[];
  /** 電車アイコンの色帯（1色以上。複数事業者の路線がある場合は路線ごとに複数色） */
  lineColors: string[];
  /** 選択時に表示する短い説明文 */
  description: string;
  /** 「（駅名）を確認」セクションのリンク（構内図・出口案内・周辺地図・バリアフリー設備等） */
  stationInfoLink: StationOperatorLink;
  /** 「誰が、どう守っている？」セクションのリンク（安全・防災への取り組み） */
  safetyLink: StationOperatorLink;
  /** 安全情報がこの駅専用ではなく事業者全体の情報である場合の注記 */
  safetyScopeNote?: string;
}

/**
 * 「もし、この駅で」シナリオ1件分（2026-08-21、駅覗き窓サンプル反映で新規追加）。
 *
 * 経緯：すみれさんからのサンプル（station-ikebukuro-sample.html）＋Q1回答「吹き出し内に一本化」
 * を受け、ページ側の汎用一覧（MOSHI_CASES）は廃止し、この駅固有の内容として吹き出し内
 * （StationOperatorExplorer）へ統合した。事業者の安全対策リンクは、シナリオ側では保持せず、
 * その時点で選択中の事業者（StationOperatorEntry.safetyLink/operatorName）から動的に組み立てる
 * （サンプルのupdateScenarioLinks()と同じ考え方）。
 */
export interface IfHereScenario {
  /** ボタンの短いラベル（例：「トイレで地震」） */
  buttonLabel: string;
  /** 状況の説明（例：「トイレにいるとき」） */
  place: string;
  title: string;
  body: string;
  /** 「今度確認する：」に続く一文 */
  check: string;
  /** 自治体等・公式機関側のリンクラベル */
  publicLabel: string;
  publicLink: string;
}

export interface StationOperatorExplorerConfig {
  /** 画面上部の呼びかけ文 */
  intro: string;
  operators: StationOperatorEntry[];
  /** 画面下部の注意書き（安全への取り組みの範囲・緊急時の案内） */
  disclaimer: string;
  /**
   * 「もし、この駅で」の4シナリオ（設定されている場合のみ表示）。この画面（operatorExplorer）
   * を持つ駅だけが対象。他の9駅は`StationLayerPopover`側で「確認中」の固定表示にとどめる。
   */
  ifHere?: {
    intro: string;
    scenarios: IfHereScenario[];
  };
}

export interface RawStationLayerStation {
  id: string;
  displayName: string;
  highlightNote: string;
  latitude: number | null;
  longitude: number | null;
  coordinateConfidence: DataConfidence;
  coordinateNote?: string;
  levels: StationLayerLevel[];
  relatedFeatures?: StationLayerRelatedFeature[];
  constructionNotes?: StationLayerConstructionNote[];
  officialLinks: StationLayerOfficialLink[];
  officialLinksNote?: string;
  dataQualityNote?: string;
  sources?: string[];
  /** 設定されている場合、階層図の代わりに「電車の顔から事業者を選ぶ」画面を表示する */
  operatorExplorer?: StationOperatorExplorerConfig;
  /**
   * 設定されている場合、地図上のこの駅バッジを押すと、階層図・事業者選択画面のいずれも開かず、
   * このリンク先（事業者の公式駅ページ）を新しいタブで直接開く（2026-08-21、16回目改修で追加）。
   *
   * 経緯：すみれさんから「駅で調べる」のぞき窓の設計として、「雑司が谷駅は、東京メトロ公式ページへ
   * 直接誘導します」というご指示を受けた。雑司が谷駅／鬼子母神前停留場は都電・東京メトロの
   * 2事業者が乗り入れるが、池袋駅のように独自の事業者選択画面を挟まず、駅バッジを押した瞬間に
   * 東京メトロの公式駅ページへ直接遷移する、という単純な誘導を指している。levels（都電・副都心線の
   * 階層データ）は削除せず保持し、この経路では単に使わないだけにとどめている（他の駅への影響なし）。
   */
  directOfficialLink?: StationOperatorLink;
  /**
   * 設定されている場合、地図上には駅の代表座標（latitude/longitude）1点ではなく、
   * この出入口ごとの座標にバッジを表示する（2026-08-21、27回目改修で追加。雑司が谷駅の
   * 出入口3か所）。どの出入口バッジを選んでも、開く先はこの駅のoperatorExplorer／levels
   * （station.idで特定される同じ画面）で、出入口ごとに別の内容にはならない。
   */
  entrancePoints?: {
    id: string;
    label: string;
    latitude: number;
    longitude: number;
    confidence: DataConfidence;
    coordinateNote?: string;
  }[];
}

export interface RawStationLayerDataset {
  datasetId: string;
  description: string;
  retrievedAt: string;
  stations: RawStationLayerStation[];
}

// ---- tokyo_boundary.json（東京都本土の境界線。参考表示用） ----

export interface RawBoundaryDataset {
  datasetId: string;
  description: string;
  sourceMetadata: unknown;
  method: string;
  boundingBoxOfBoundary: { lonMin: number; lonMax: number; latMin: number; latMax: number };
  pointCount: number;
  retrievedAt: string;
  ring: { geometry: { type: "LinearRing"; coordinates: [number, number][] } };
}

// ---- kanjo5_1_approx_construction_area.json（環状第5の1号線・工事中概略範囲。標準GeoJSON形式） ----

/**
 * すみれさんがGoogle Mapsで手動確認した代表点を囲んだ、環状第5の1号線（雑司が谷）の
 * 工事中概略範囲ポリゴン（2026-08-21、27回目改修で新規追加）。標準的なGeoJSON
 * FeatureCollectionの形式のまま受け取り、そのまま`src/data`に保持している。
 *
 * `features`には2種類のFeatureが混在する：
 * - Polygon（`properties.isExactBoundary: false`）：地図に表示する概略範囲そのもの
 * - MultiPoint（`properties.role: "source-control-points"`）：概略範囲の作成に使った手動確認点
 *   （すみれさんのご指示により、この点群は通常画面では表示しない。確認用としてデータのみ保持）
 */
export interface ConstructionAreaPolygonFeature {
  type: "Feature";
  id: string;
  properties: {
    name: string;
    displayLabel: string;
    status: string;
    isExactBoundary: boolean;
    fillColor: string;
    fillOpacity: number;
    lineColor: string;
    lineStyle: string;
  };
  geometry: { type: "Polygon"; coordinates: [number, number][][] };
}

export interface ConstructionAreaSourcePointsFeature {
  type: "Feature";
  id: string;
  properties: { name: string; role: string; visibleByDefault: boolean };
  geometry: { type: "MultiPoint"; coordinates: [number, number][] };
}

export interface RawConstructionAreaDataset {
  type: "FeatureCollection";
  name: string;
  metadata: {
    status: string;
    geometryAccuracy: string;
    coordinateSource: string;
    verifiedAt: string;
    warning: string;
  };
  features: (ConstructionAreaPolygonFeature | ConstructionAreaSourcePointsFeature)[];
}

// ---- bunkyo_constructions.json（文京区の工事一覧。2026-08-22、34回目改修で追加） ----

/**
 * 文京区（および文京区にまたがる）道路・下水道工事の1件分。
 * 工事そのものの正確な施工位置（Geometry）は公式GISソースからは取得できていない。
 * 【2026-08-22追記（36回目改修）】`claudecode_construction_page_open_data_v2.md`の位置精度taxonomy
 * （§5.1 `LocationConfidence`：verified／inferred_segment／area_only）に沿い、`areaPoint`
 * （デジタル庁アドレス・ベース・レジストリ由来の町丁目代表点。`geolonia/japanese-addresses`経由で取得。
 * 施工位置そのものではなく、住所に含まれる町丁目の代表点であることを常に明記して表示する）を追加した。
 * `geometryAccuracy: "representative"`は、この町丁目代表点のみが分かっている状態を表す
 * （MD taxonomyの`area_only`に相当）。道路・区間そのものの推定線（`inferred_segment`）や
 * 確定座標（`verified`）は今回未実装。
 * `status`/`startDate`/`endDate`は、取得元ページの期間表記が明確に読み取れたものだけ設定し、
 * 不明な場合はnullのままにする（架空の状態を割り当てないため）。
 */
export interface RawBunkyoConstructionRecord {
  id: string;
  title: string;
  rawStatus: string;
  status: "active" | "preparation" | "completed" | null;
  statusLabel: string | null;
  category: "road" | "sidewalk" | "barrier_free" | "utility_pole" | "sewer" | "other";
  categoryLabel: string;
  operatorId: "bunkyo" | "tokyo_construction" | "tokyo_sewer" | "other";
  operatorLabel: string;
  locationText: string;
  geometryAccuracy: "exact" | "approximate" | "representative" | "unverified";
  geometryNote: string;
  /**
   * 【2026-08-22追記（36回目改修）】この工事の住所に含まれる町丁目の代表点（1件のみ、複数丁目に
   * またがる場合は住所の最初に出てくる文京区内の町丁目を採用）。地図上には翻訳した丸印として表示するが、
   * 「この場所で工事している」という意味ではなく「この町丁目に関係する工事」という意味であることを
   * UI側で常に注記する。geometryAccuracy: "representative"の記録のみ持つ（unverifiedの記録はnull）。
   */
  areaPoint: {
    areaName: string;
    latitude: number;
    longitude: number;
    /** 代表点の出典（住所→代表点の変換方法） */
    source: string;
  } | null;
  /**
   * 【2026-08-22追記（37回目改修）】この工事の住所（locationText）に登場する区名の一覧
   * （`東京都文京区`のような接頭は正規化して`文京区`のみを入れる）。すみれさんのご要望により、
   * 元指示書§6.3が定める「区で絞り込む」（文京区／新宿区／豊島区）フィルターに使う。
   * 台東区など、フィルターの対象外の区も参考情報としてそのまま含めている。
   */
  relatedWards: string[];
  purpose: string | null;
  startDate: string | null;
  endDate: string | null;
  sourceTitle: string;
  sourceUrl: string;
  verifiedAt: string;
}

export interface RawBunkyoConstructionDataset {
  datasetId: string;
  description: string;
  retrievedAt: string;
  /** 町丁目代表点（area_only）以上の位置情報がある工事。地図に丸印として表示する */
  mappable: RawBunkyoConstructionRecord[];
  /** 住所すら町丁目単位で特定できなかった工事。一覧にのみ表示する（現時点では常に空配列） */
  unmappable: RawBunkyoConstructionRecord[];
}

// ---- road_construction_2026_06_07.json（東京都建設局「23区内 都道の路上工事情報」CSVの取り込み） ----

/**
 * すみれさんご提供のローカルCSV（`tokyo_road_construction_2026_06_07_official.csv`。
 * 東京都建設局「23区内 都道の路上工事情報」の公式データ、区部2026年6月～2026年7月公開分）を
 * `scripts/transform_roadwork_csv.py`で変換した1件分（2026-08-23、38回目改修で新規追加）。
 *
 * 【重要】このCSVには緯度経度・線形（Geometry）が一切含まれない。工事名・住所からAIが座標を
 * 推測することは指示（実装条件7「架空の地図マーカーを作らない」）で明確に禁じられているため、
 * この型には座標フィールドを持たせていない。地図には表示せず、一覧（町丁目・道路名からの検索）
 * のみで提供する（実装条件8・9）。地図に丸印を出す工事は、別データセット
 * （`bunkyo_constructions.json`の`areaPoint`）側に限定する。
 */
export interface RawRoadworkRecord {
  /** CSVには一意なIDがないため、主要項目のハッシュから機械的に生成した安定ID */
  id: string;
  roadName: string;
  operator: string;
  direction: string | null;
  startAddress: string;
  endAddress: string | null;
  /** 「１車線／４車線」のようなCSV原文（制限車線数／現車線数） */
  laneRestriction: string | null;
  /** CSVの「工事内容」列の原文（下水道工事／電気工事／道路工事…）。実装条件5の絞り込みに使う */
  workContent: string;
  purpose: string | null;
  period: {
    startYear: number | null;
    startMonth: number | null;
    endYear: number | null;
    endMonth: number | null;
  };
  /** 作業時間帯（CSVの「予定時間1」「予定時間2」。空欄の組は含まない） */
  workTimes: { start: string; end: string }[];
  /** workContentの文言から機械的に対応付けた種別（地図の丸印データと表示色を揃えるために使う） */
  category: "road" | "sewer" | "water" | "electric" | "telecom" | "gas" | "rail" | "expressway" | "other";
  /** この工事の起点・終点住所に含まれる対象区（文京区／新宿区／豊島区）。複数またがる場合は複数入る */
  relatedWards: string[];
  /**
   * 【2026-08-23追記（40回目改修）】起点・終点住所を`tokyo_3wards_chome_polygons.json`の町丁目名と
   * 機械的に照合できた場合のarea_code一覧（0〜2件。`scripts/transform_roadwork_csv.py`のNFKC正規化＋
   * 丁目の漢数字/全角/半角統一で突合。一致しなかった住所は含めない＝架空の対応付けをしない）。
   * 「工事を覗く」の町丁目選択レイヤーで、選んだ町丁目に関連する工事を絞り込むために使う。
   */
  relatedAreaCodes: string[];
}

export interface RawRoadworkDataset {
  datasetId: string;
  description: string;
  sourceDataset: string;
  sourceEdition: string;
  sourceProvider: string;
  sourceUrl: string;
  sourceDatasetPageUrl: string;
  license: string;
  localFileName: string;
  retrievedAt: string;
  /** 取り込んだCSV全体の行数（文京区・新宿区・豊島区以外の行も含む） */
  totalRowsInSource: number;
  /** 3区のいずれかにまたがる、重複を除いた工事件数（= records.length） */
  matchedRowCount: number;
  /** 区ごとの件数（1件の工事が複数区にまたがる場合、それぞれの区でカウントする） */
  wardCounts: Record<string, number>;
  records: RawRoadworkRecord[];
}

// ---- tokyo_rivers_mvp.json / water_facilities_mvp.json / river_information.json ----
// 「水を学ぶ」ページの河川表示に使うローカル実データ（2026-08-23、39回目改修で新規追加）。
// すみれさんご提供の3ファイルをそのままの構造で保持する（拡張子のみ.geojson→.jsonへ変更。
// kanjo5_1_approx_construction_area.jsonと同じ理由＝Next.jsのJSONインポートに合わせるため）。
// 実行時に外部API（OpenStreetMap Overpass等）から取得する仕組みは一切持たない。

/**
 * tokyo_rivers_mvp.json（国土数値情報 河川データW05由来、2008年時点）の1セグメント分のproperties。
 * 神田川（kanda）・妙正寺川（myoshoji）を`river_id`で区別する。1つの河川は複数セグメント
 * （LineString）に分かれていることがあり、地図には同じriver_idのセグメントをまとめて
 * 1本の河川として表示・選択できるようにする。
 */
export interface RiverLineFeatureProperties {
  river_id: string;
  name: string;
  river_system_code: string;
  river_code: string;
  section_type_code: string;
  source_material_type_code: string;
  /** trueでも、このデータの座標順だけから流向矢印を描画してはいけない（実装条件5） */
  flow_direction_verified: boolean;
  stream_start_node: string;
  stream_end_node: string;
  data_vintage: string;
  source_title: string;
  source_file: string;
  source_url: string;
  geometry_accuracy: string;
  display_role: string;
  warning: string;
}

export interface RiverLineFeature {
  type: "Feature";
  id: string;
  properties: RiverLineFeatureProperties;
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

export interface RawRiverLinesDataset {
  type: "FeatureCollection";
  name: string;
  crs: unknown;
  metadata: {
    purpose: string;
    created_at: string;
    source_vintage: string;
    source_url: string;
    /** 国土数値情報の利用条件（非商用等）の注記。画面上にも表示すること */
    usage_note: string;
    coverage_note: string;
    do_not_infer: string[];
  };
  features: RiverLineFeature[];
}

/**
 * water_facilities_mvp.jsonの1施設分。`geometry`がnullの施設（高田馬場分水路・江戸川橋分水路・
 * 神田川環状七号線地下調節池）は、地図上に位置を推測して描いてはならない（実装条件6・9）。
 * 「守る」セクションの説明カードとしてのみ表示する。
 */
export interface WaterFacilityVerifiedFacts {
  location_text?: string;
  section_text?: string;
  length_m?: number;
  completed_fiscal_year?: string;
  function?: string;
  storage_capacity_m3?: number;
}

export interface WaterFacilityProperties {
  facility_id: string;
  name: string;
  facility_type: string;
  related_river_ids: string[];
  display_mode: "information_card_only" | "map_point_and_official_link";
  map_geometry_status: string;
  verified_facts?: WaterFacilityVerifiedFacts;
  source_url: string;
  source_authority: string;
  verified_at: string;
  warning: string;
}

export interface WaterFacilityFeature {
  type: "Feature";
  id: string;
  properties: WaterFacilityProperties;
  geometry: { type: "Point"; coordinates: [number, number] } | null;
}

export interface RawWaterFacilitiesDataset {
  type: "FeatureCollection";
  name: string;
  crs: unknown;
  metadata: {
    purpose: string;
    created_at: string;
    rule: string;
  };
  features: WaterFacilityFeature[];
}

/** river_information.jsonの「流れ」セクション（1河川分） */
export interface RawRiverFlowSection {
  summary: string;
  upstream?: string;
  joins?: string[];
  branches?: string[];
  downstream?: string;
  source_url?: string;
}

/** river_information.jsonの「守る」セクション（1河川分） */
export interface RawRiverProtectSection {
  summary: string;
  /** water_facilities_mvp.jsonのfeature.idと対応する施設ID一覧 */
  related_facility_ids?: string[];
  source_url?: string;
}

/** river_information.jsonの「変化」セクション（1河川分） */
export interface RawRiverChangeSection {
  prompt?: string;
  note?: string;
  answer?: string;
}

export interface RawRiverInfo {
  river_id: string;
  name: string;
  flow: RawRiverFlowSection;
  protect: RawRiverProtectSection;
  change: RawRiverChangeSection;
}

export interface RawRiverInformationDataset {
  schema_version: string;
  created_at: string;
  ui_sections: string[];
  rivers: RawRiverInfo[];
  global_notes: string[];
}

// ---- tokyo_3wards_chome_polygons.json（工事を覗く・町丁目選択レイヤー） ----

/**
 * すみれさんご提供の町丁目ポリゴン（2026-08-23、40回目改修で新規追加）。出典は『国勢調査町丁・字等別
 * 境界データセット』（CODH作成）「令和2年国勢調査町丁・字等別境界データ」（e-Stat）を加工したもの
 * （CC BY 4.0）。新宿区・豊島区・文京区の304町丁目。ポリゴンは工事の施工範囲ではなく、公開住所に
 * 含まれる町丁目の範囲であることを常に明記して使う（`display_purpose`／`not_exact_construction_site`
 * が同じ趣旨をデータ自身にも持たせている）。
 */
export interface ChomePolygonProperties {
  area_code: string;
  prefecture_code: string;
  city_code: string;
  town_code: string;
  prefecture: string;
  city: string;
  town: string;
  display_name: string;
  /** ラベル配置用の代表点。工事地点としてマーカー表示しない */
  representative_lng: number;
  representative_lat: number;
  area_square_meters: number;
  perimeter_meters: number;
  boundary_year: number;
  location_accuracy: string;
  display_purpose: string;
  not_exact_construction_site: boolean;
  source_title: string;
  source_credit: string;
  source_url: string;
  license: string;
}

export interface ChomePolygonFeature {
  type: "Feature";
  properties: ChomePolygonProperties;
  geometry:
    | { type: "Polygon"; coordinates: [number, number][][] }
    | { type: "MultiPolygon"; coordinates: [number, number][][][] };
}

export interface RawChomePolygonsDataset {
  type: "FeatureCollection";
  name: string;
  crs: unknown;
  metadata: {
    purpose: string;
    wards: string[];
    boundary_year: number;
    created_at: string;
    source_credit: string;
    license: string;
    warning: string;
  };
  features: ChomePolygonFeature[];
}

// ---- ward_boundaries.json（工事を覗く・区の外枠。41回目改修で新規追加） ----

/**
 * `tokyo_3wards_chome_polygons.json`（304町丁目）を区（city）単位でturf.dissolveし、
 * 区の外周線だけを残したもの（`scripts/generate_ward_boundaries.mjs`で生成）。
 * すみれさんのご依頼「新宿区・豊島区・文京区の外枠を太くしてほしい」に対応するための、
 * 町丁目の内部境界を含まない区の輪郭専用データ。
 */
export interface RawWardBoundary {
  city: string;
  ringCount: number;
  rings: [number, number][][];
}

export interface RawWardBoundariesDataset {
  datasetId: string;
  description: string;
  generatedFrom: string;
  method: string;
  wards: RawWardBoundary[];
}

// ---- hidden_waterways_3wards_mvp.json（水を学ぶ・隠れている水の道。42回目改修で新規追加） ----

/**
 * すみれさんご提供の`hidden_waterways_3wards_mvp.geojson`（27区間、OpenStreetMap由来・
 * BBBike Tokyo extract経由、confidence: estimated）の各区間（LineString）のプロパティ。
 * `waterway`はOSMのwaterwayタグ値（例："stream"/"river"/"ditch"/"drain"）、`hidden_reasons`は
 * "culvert"（暗渠）／"tunnel"（トンネル区間）／"covered"（蓋をされた区間）のいずれか1件の配列
 * （元データでは常に単一要素だが、将来複数件になる可能性を考え配列のままにしている）。
 * `name`はnullの場合があり（27区間中21区間が該当）、呼び出し側で「名称未登録の暗渠・覆われた水路」
 * という表示名にフォールバックする（すみれさんのご指示）。
 */
export interface HiddenWaterwayProperties {
  hidden_waterway_id: string;
  name: string | null;
  waterway: string;
  hidden_reasons: string[];
  tunnel: string | null;
  covered: string | null;
  location: string | null;
  layer: string | null;
  display_role: string;
  confidence: string;
  source: string;
  source_feature: string;
  license: string;
  warning: string;
}

export interface HiddenWaterwayFeature {
  type: "Feature";
  properties: HiddenWaterwayProperties;
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

export interface RawHiddenWaterwaysDataset {
  type: "FeatureCollection";
  name: string;
  metadata: {
    purpose: string;
    coverage: string;
    created: string;
    crs: string;
    included_rules: string[];
    excluded_rule: string;
    separate_facilities: string[];
    attribution_required: string;
    license: string;
    confidence: string;
  };
  features: HiddenWaterwayFeature[];
}

// ---- construction_project_crosswalk_kanjo5_1.json（工事を覗く・環状第5の1号線の照合。43回目改修で新規追加） ----

/**
 * すみれさんご提供の`construction_project_crosswalk_kanjo5_1.json`（2026-08-23、43回目改修で新規追加）。
 * 路上工事CSV（`road_construction_2026_06_07.json`）には事業名・事業ID・契約番号が無いため、
 * 環状第5の1号線（雑司ヶ谷Ⅱ期）の公式事業資料と、CSV中の該当2件（明治通り・目白通り、いずれも
 * 豊島区高田周辺）を、所在地・事業者・工事目的・期間の一致から照合した結果。個別工区との正式な
 * 紐付けを断定するものではない（`cross_reference_note`参照）。
 */
export interface RawConstructionProjectLink {
  id: string;
  label: string;
  url: string;
  publisher: string;
  role: string;
  note: string;
}

export interface RawConstructionProjectCrosswalkMatch {
  match_id: string;
  source_row_reference: number;
  road_name: string;
  authority: string;
  from_address: string;
  to_address: string;
  work_type: string;
  work_purpose: string;
  restriction: string;
  period: { from: string; to: string };
  working_hours: string;
  cross_reference_status: string;
  display_badge: string;
  match_reasons: string[];
}

export interface RawConstructionProjectCrosswalk {
  schema_version: string;
  created_at: string;
  project: {
    project_id: string;
    official_name: string;
    display_name: string;
    aliases: string[];
    authority: string;
    responsible_office: string;
    section: { from: string; to: string; length_m: number; planned_width_m: string };
    authorization_period: { from: string; to: string; display: string };
    structure_summary: string;
    purpose_summary: string;
    current_work_summary: string;
    official_links: RawConstructionProjectLink[];
  };
  csv_matches: RawConstructionProjectCrosswalkMatch[];
  cross_reference_note: string;
  ui: {
    card_title: string;
    eyebrow: string;
    lead: string;
    primary_button_link_id: string;
    secondary_button_link_ids: string[];
    show_csv_source_under: string;
    source_links: { label: string; url: string }[];
    do_not_use_as_primary_detail_link: string[];
  };
}
