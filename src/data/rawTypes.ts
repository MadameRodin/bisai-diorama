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
 * 位置を確認できる公式GISソースを取得できなかったため、`mappable`（Geometry付き）は現時点で0件。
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
  /** 位置（Geometry）を確認できた工事。現時点では常に空配列 */
  mappable: RawBunkyoConstructionRecord[];
  /** 位置を確認できなかった工事。一覧にのみ表示する */
  unmappable: RawBunkyoConstructionRecord[];
}
