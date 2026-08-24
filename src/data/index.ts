import rawWalkingRouteJson from "./routes_mejiro-slope-to-omokagebashi.json";
import rawTodenRouteJson from "./routes_toden-waseda-to-kishibojinmae.json";
import rawBusToIkebukuroRouteJson from "./routes_bus-ike86-takadanobaba-to-ikebukuro.json";
import rawBusToTakadanobabaRouteJson from "./routes_bus-ike86-ikebukuro-to-takadanobaba.json";
import rawStationGroundPointsJson from "./station_ground_points.json";
import rawTodenStopsJson from "./toden_stop_points_n02.json";
import rawRailNetworkJson from "./rail_network_n02.json";
import rawContourWardsJson from "./contours_wards.json";
import rawContourTokyoJson from "./contours_tokyo.json";
import rawTokyoBoundaryJson from "./tokyo_boundary.json";
import rawHydrologyWardsJson from "./hydrology_wards.json";
import rawFloodControlFacilitiesJson from "./flood_control_facilities.json";
import rawStationLayerStructureJson from "./station_layer_structure.json";
import rawKanjo51ConstructionAreaJson from "./kanjo5_1_approx_construction_area.json";
import rawBunkyoConstructionsJson from "./bunkyo_constructions.json";
import rawRoadworkJson from "./road_construction_2026_06_07.json";
import rawTokyoRiversMvpJson from "./tokyo_rivers_mvp.json";
import rawWaterFacilitiesMvpJson from "./water_facilities_mvp.json";
import rawRiverInformationJson from "./river_information.json";
import rawChomePolygonsJson from "./tokyo_3wards_chome_polygons.json";
import rawWardBoundariesJson from "./ward_boundaries.json";
import rawHiddenWaterwaysJson from "./hidden_waterways_3wards_mvp.json";
import rawConstructionProjectCrosswalkJson from "./construction_project_crosswalk_kanjo5_1.json";

import type {
  ConstructionAreaPolygonFeature,
  RawBoundaryDataset,
  RawBunkyoConstructionDataset,
  RawChomePolygonsDataset,
  RawConstructionAreaDataset,
  RawConstructionProjectCrosswalk,
  RawContourDataset,
  RawFloodControlDataset,
  RawHiddenWaterwaysDataset,
  RawHydrologyDataset,
  RawRailNetworkDataset,
  RawRiverInformationDataset,
  RawRiverLinesDataset,
  RawRoadworkDataset,
  RawStationGroundPointsDataset,
  RawStationLayerDataset,
  RawTodenStopsDataset,
  RawWalkingRoute,
  RawWardBoundariesDataset,
  RawWaterFacilitiesDataset,
} from "./rawTypes";

/**
 * 目白通り坂上 → 面影橋停留場 の徒歩ルートデータ。
 * 出典：claude/対象地域_一次情報リサーチメモ.md §9（地理院地図DEM1A、confidence: official）
 */
export const mejiroSlopeRoute: RawWalkingRoute = rawWalkingRouteJson as RawWalkingRoute;

/**
 * 都電荒川線（東京さくらトラム）早稲田停留場 → 鬼子母神前停留場の路線データ（2026-08-21・26回目改修で追加）。
 * 出典：すみれさんが提供した`toden_surface_elevations.json`（座標：Google Maps手動確認／標高：
 * 国土地理院・標高取得プログラム）を元に、`scripts`ではなく一回限りのビルドスクリプトで
 * `RawWalkingRoute`と同じ形式に変換した（distanceMは確認済み5地点間の直線距離の累積で、
 * 実際の軌道の曲線に沿った距離ではない近似値。詳細はJSON内のnotes参照）。元データ自体は
 * `toden_surface_elevations.json`としてそのまま保持している（面影橋・学習院下・鬼子母神前は
 * 早稲田方面／三ノ輪橋方面の2方向分の点が入っており、この路線データでは進行方向に合う
 * 「三ノ輪橋方面」側のみを採用）。confidence: estimated（座標が公式測量座標ではないため）。
 */
export const todenWasedaToKishibojinmaeRoute: RawWalkingRoute = rawTodenRouteJson as RawWalkingRoute;

/**
 * 都営バス池86系統　高田馬場二丁目 ⇄ 池袋駅東口間の停留所データ（2026-08-21・27回目改修で追加）。
 * 出典：すみれさんが提供した`bus_ike86_surface_elevations.json`（座標：Google Maps手動確認／標高：
 * 国土地理院・標高取得プログラム、1mメッシュ・レーザ測量）を元に、都電と同じ一回限りのビルド
 * スクリプトで`RawWalkingRoute`と同じ形式に変換した。都電（同じ区間を単純に逆順にするだけの
 * reverseRouteで両方向を表現）と異なり、バスは方向ごとに元データの座標そのものが異なる
 * （道路の反対側に停留所があるため）。そのため2方向を1つのルート＋reverseRouteでは表現せず、
 * 実データに合わせて別々の2ファイル・2定数として保持している。
 * 「池袋駅東口方面」「渋谷駅東口方面」は元データの系統の行き先表示をそのまま使用しているが、
 * 今回確認できた区間は高田馬場二丁目～池袋駅東口間のみ（詳細はJSON内のnotes参照）。
 */
export const busIke86ToIkebukuroRoute: RawWalkingRoute =
  rawBusToIkebukuroRouteJson as RawWalkingRoute;
export const busIke86ToTakadanobabaRoute: RawWalkingRoute =
  rawBusToTakadanobabaRouteJson as RawWalkingRoute;

/**
 * 各駅の地表代表地点（標高・出入口・エレベーター等の付帯情報を含む）。
 * 出典：claude/対象地域_一次情報リサーチメモ.md §4.1・§5.1
 */
export const stationGroundPoints: RawStationGroundPointsDataset =
  rawStationGroundPointsJson as RawStationGroundPointsDataset;

/**
 * 都電荒川線（東京さくらトラム）停留場の代表座標（国土数値情報N02由来）。
 * 出典：claude/対象地域_一次情報リサーチメモ.md §3.1
 *
 * 注意：これは国が公式に提供する停留場中心点ではなく、
 * 駅LineStringから算出したアプリ表示用の代表点（representativePointDisclaimer参照）。
 */
export const todenStops: RawTodenStopsDataset = rawTodenStopsJson as RawTodenStopsDataset;

/**
 * 対象ルート周辺の鉄道路線・駅（都電荒川線・東京メトロ副都心線・JR山手線）。
 * 出典：国土数値情報N02-22（詳細はrail_network_n02.json内のsourceMetadata/methodを参照）。
 *
 * levelType（surface/underground）はN02データ自体の属性ではなく、一般に公表されている
 * 運行形態に基づく表示上の区分（levelTypeDisclaimer参照）。
 */
export const railNetwork: RawRailNetworkDataset = rawRailNetworkJson as RawRailNetworkDataset;

/**
 * 新宿区・豊島区・文京区（ゆるいバウンディングボックス）の、解像度の細かい参考等高線・標高帯。
 * 出典：国土地理院 標高タイル（DEM10B）。scripts/generate_contours.mjs --area wards で生成
 * （詳細はそのファイルのコメント参照）。
 *
 * 注意：この実装環境からは国土地理院のタイル配信元に接続できないため、`levels`が空の
 * プレースホルダーの場合がある。その場合、等高線は単に表示されない（エラーにはならない）。
 * scripts/generate_contours.mjs --area wards を担当者の環境で実行すると実データに置き換わる。
 *
 * 【2026-08-20追記（9回目改修）】contourTokyo（東京都全体の粗い参考データ）を追加した際、
 * すみれさんから「（東京都全体データは）以前（豊島区新宿区文京区のみ）に比べリアリティがなくなっている」
 * とのフィードバックがあった。RouteMap.tsxでは、この細かいcontourWardsを（このデータが対象とする
 * 範囲に限り）粗いcontourTokyoの上に重ねて描くことで、対象ルート周辺の見た目の解像度を保ったまま、
 * その外側（東京都全体）では粗いデータで大まかな傾向をつかめるようにしている。
 */
export const contourWards: RawContourDataset = rawContourWardsJson as RawContourDataset;

/**
 * 東京都本土全体（23区＋多摩地域。伊豆・小笠原諸島は除く）の、粗い参考標高帯・等高線。
 * 出典：国土地理院 標高タイル（DEM10B）。scripts/generate_contours.mjs --area tokyo で生成。
 * 処理コスト対策のため、contourWardsよりずっと粗い解像度（グリッドを間引いた上で生成）で、
 * 標高帯はbandMaxM（既定100m）より高い山地を1枚の「まとめ帯」（overflowFill: true）で表現している。
 * 詳細は9回目改修の実装ログ・contours_tokyo.json内のsourceMetadata/methodを参照。
 */
export const contourTokyo: RawContourDataset = rawContourTokyoJson as RawContourDataset;

/**
 * 東京都本土（伊豆諸島・小笠原諸島などの離島を除く）の境界線。地図上に薄い枠として表示する参考表示。
 * 出典：国土地理院「地球地図日本」（GitHub上の非公式変換データdataofjapan/land経由、confidence: estimated）。
 * 詳細はtokyo_boundary.json内のsourceMetadata/methodを参照。
 */
export const tokyoBoundary: RawBoundaryDataset = rawTokyoBoundaryJson as RawBoundaryDataset;

/**
 * 新宿区・豊島区・文京区（対象ルート周辺）の河川・水路・池沼データ。
 * 出典：OpenStreetMap（Overpass API経由）。scripts/generate_hydrology.mjs --area wards で生成
 * （詳細はそのファイルのコメント参照）。
 *
 * 注意：この実装環境からはOverpass APIに接続できないため、`rivers`・`waterBodies`が空の
 * プレースホルダーの場合がある。その場合、河川・池沼レイヤーは単に表示されない（エラーにはならない）。
 * scripts/generate_hydrology.mjs --area wards を担当者の環境で実行すると実データに置き換わる。
 * 国土地理院・国土交通省のような公的機関の一次データではなく、確からしさ区分は一律「推定（estimated）」。
 */
export const hydrologyWards: RawHydrologyDataset = rawHydrologyWardsJson as RawHydrologyDataset;

/**
 * 神田川流域の治水施設（分水路・調節池等）の参考情報。
 * 出典：claude/対象地域_一次情報リサーチメモ.md §2.4・§2.7
 *
 * 断面図（CrossSectionDiorama、標高ベースの実測断面）とは別の「地下の世界をのぞいてみる」概念図
 * （UndergroundDepthConcept、深さベースの模式的な寄せ集め表現）でのみ使用する。
 */
export const floodControlFacilities: RawFloodControlDataset =
  rawFloodControlFacilitiesJson as RawFloodControlDataset;

/**
 * 地図上で駅を選択したときに表示する「駅の階層図」吹き出し用データ（11回目改修で追加）。
 * 出典：claude/対象地域_一次情報リサーチメモ.md §5.5・§5.6（および各駅の個別調査結果）
 *
 * 断面図（CrossSectionDiorama）・地下概念図（UndergroundDepthConcept）とは別の、
 * 駅単位で複数事業者・複数路線の階層関係を簡略図として見せるための独立データ。
 */
export const stationLayerStructure: RawStationLayerDataset =
  rawStationLayerStructureJson as RawStationLayerDataset;

/**
 * 環状第5の1号線（雑司が谷）の工事中概略範囲データ（2026-08-21、27回目改修で新規追加）。
 * 出典：すみれさんがGoogle Mapsで手動確認した代表点を囲んだGeoJSON
 * （`kanjo5_1_approx_construction_area.geojson`。座標を含む内容は変更せず、Next.jsのJSON
 * インポートに合わせて拡張子のみ`.json`に変えて保持している）。
 */
export const kanjo51ConstructionArea: RawConstructionAreaDataset =
  rawKanjo51ConstructionAreaJson as RawConstructionAreaDataset;

/**
 * 環状第5の1号線の概略範囲ポリゴン（Polygon Feature）のみを取り出す。
 * データセットにはMultiPoint（作成用の手動確認点）も含まれるが、すみれさんのご指示により
 * 通常画面では表示しないため、地図表示用にはこちらのPolygonだけを使う。
 */
export function findKanjo51ConstructionAreaPolygon(): ConstructionAreaPolygonFeature | undefined {
  return kanjo51ConstructionArea.features.find(
    (f): f is ConstructionAreaPolygonFeature => f.geometry.type === "Polygon"
  );
}

/**
 * 文京区（および文京区にまたがる）道路・下水道工事の一覧（2026-08-22、34回目改修で新規追加）。
 * 出典：都道の道路工事情報（公益財団法人東京都道路整備保全公社）／東京都下水道局事業概要（文京区）。
 * 位置（Geometry）を確認できる公式GISソースを今回のセッションでは取得できなかったため、
 * `mappable`は空配列。すべて`unmappable`（一覧のみ）として扱う。
 */
export const bunkyoConstructions: RawBunkyoConstructionDataset =
  rawBunkyoConstructionsJson as RawBunkyoConstructionDataset;

/**
 * 東京都建設局「23区内 都道の路上工事情報」CSV（すみれさんご提供のローカルファイル、
 * 区部2026年6月～2026年7月公開分）のうち、文京区・新宿区・豊島区のいずれかにまたがる工事一覧
 * （2026-08-23、38回目改修で新規追加）。「工事を覗く」文京区モードのメイン一覧として使う。
 * 出典：`scripts/transform_roadwork_csv.py`（CSV全753行→この3区に関係する120件を抽出）。
 * 緯度経度を持たないため、地図表示には使わない（一覧のみ。地図の丸印は`bunkyoConstructions`側）。
 */
export const roadworkConstructions: RawRoadworkDataset = rawRoadworkJson as RawRoadworkDataset;

/**
 * 「水を学ぶ」ページの河川線データ（神田川・妙正寺川、国土数値情報W05由来・2008年時点）
 * （2026-08-23、39回目改修で新規追加）。すみれさんご提供の`tokyo_rivers_mvp.geojson`を
 * そのまま保持している。外部API（Overpass等）からは一切取得しない。
 * 旧`hydrologyWards`由来の河川線・旧仮データ（面影橋付近の単一ピン）は水ページから置き換えた。
 */
export const tokyoRiversMvp: RawRiverLinesDataset = rawTokyoRiversMvpJson as RawRiverLinesDataset;

/**
 * 「水を学ぶ」ページの関連施設データ（2026-08-23、39回目改修で新規追加）。
 * すみれさんご提供の`water_facilities_mvp.geojson`をそのまま保持している。
 * `geometry: null`の3施設（高田馬場分水路・江戸川橋分水路・神田川環状七号線地下調節池）は
 * 地図上に位置を推測して表示してはならない。「守る」セクションの説明カードとしてのみ使う。
 */
export const waterFacilitiesMvp: RawWaterFacilitiesDataset =
  rawWaterFacilitiesMvpJson as RawWaterFacilitiesDataset;

/**
 * 「水を学ぶ」ページの河川ごとの解説文（流れ／守る／変化）（2026-08-23、39回目改修で新規追加）。
 * すみれさんご提供の`river_information.json`をそのまま保持している。
 */
export const riverInformation: RawRiverInformationDataset =
  rawRiverInformationJson as RawRiverInformationDataset;

/**
 * 「工事を覗く」文京区モードの町丁目選択レイヤー（新宿区・豊島区・文京区、合計304町丁目）
 * （2026-08-23、40回目改修で新規追加）。すみれさんご提供の`tokyo_3wards_chome_polygons.geojson`を
 * そのまま保持している。出典：『国勢調査町丁・字等別境界データセット』（CODH作成）
 * 「令和2年国勢調査町丁・字等別境界データ」（e-Stat）を加工、CC BY 4.0。
 * 各ポリゴンは「公開住所に含まれる町丁目」であり、工事の正確な施工場所・施工範囲ではない
 * （`not_exact_construction_site: true`）。`representative_lat`/`representative_lng`は
 * ラベル配置用の代表点であり、工事地点として地図上にマーカー表示してはならない。
 * この町丁目レイヤーの導入に伴い、旧`bunkyoConstructions`（9件の丸印）は
 * 「工事を覗く」ページでの使用を廃止した（データ自体はこのファイルに残す）。
 */
export const chomePolygons: RawChomePolygonsDataset =
  rawChomePolygonsJson as unknown as RawChomePolygonsDataset;

/**
 * 新宿区・豊島区・文京区の外枠線（41回目改修で新規追加）。`chomePolygons`（304町丁目）を区単位で
 * 結合（`@turf/turf`の`dissolve()`）し、町丁目どうしの内部境界を取り除いたもの
 * （`scripts/generate_ward_boundaries.mjs`で生成）。「工事を覗く」の地図で、区の外枠を町丁目の
 * 細い境界線より太く表示するために使う（すみれさんのご依頼「新宿区・豊島区・文京区の外枠を
 * 太くしてほしい」への対応）。
 */
export const wardBoundaries: RawWardBoundariesDataset =
  rawWardBoundariesJson as unknown as RawWardBoundariesDataset;

/**
 * 「水を学ぶ」ページの隠れている水の道（暗渠・covered・トンネル区間）レイヤー
 * （2026-08-23、42回目改修で新規追加）。すみれさんご提供の`hidden_waterways_3wards_mvp.geojson`
 * （27区間、OpenStreetMap由来・BBBike Tokyo extract経由、confidence: estimated、ODbL 1.0）を
 * そのまま保持している。常時表示の`tokyoRiversMvp`（河川全体、国土数値情報W05由来）とは別レイヤーで、
 * 地図近くのチェックボックスがオンのときだけ重ねて表示する（すみれさんのご指示）。
 * 高田馬場分水路はこのデータセットに含まれない（`metadata.separate_facilities`参照。
 * `waterFacilitiesMvp`・`riverInformation`側の「守る」セクションで別途扱う）。
 */
export const hiddenWaterways: RawHiddenWaterwaysDataset =
  rawHiddenWaterwaysJson as unknown as RawHiddenWaterwaysDataset;

/**
 * 「工事を覗く」ページ・環状第5の1号線（雑司ヶ谷Ⅱ期）の照合結果（2026-08-23、43回目改修で新規追加）。
 * すみれさんご提供の`construction_project_crosswalk_kanjo5_1.json`をそのまま保持している。
 * `roadworkConstructions`（路上工事CSV120件）のうち、事業者・所在地・工事目的・期間が公式事業資料と
 * 一致する2件（明治通り／目白通り、いずれも豊島区高田周辺）を関連工事としてまとめて紹介するために使う。
 * CSVには事業名・事業ID・契約番号が無いため、個別工区との正式な紐付けを断定するものではない
 * （`cross_reference_note`参照。UI側でも小さく明記する）。
 */
export const kanjo51ProjectCrosswalk: RawConstructionProjectCrosswalk =
  rawConstructionProjectCrosswalkJson as unknown as RawConstructionProjectCrosswalk;

export function findStationGroundPointById(id: string) {
  return stationGroundPoints.points.find((p) => p.id === id);
}

export function findStationLayerById(id: string) {
  return stationLayerStructure.stations.find((s) => s.id === id);
}

export function findTodenStopByName(stationName: string) {
  return todenStops.stops.find((s) => s.stationName === stationName);
}
