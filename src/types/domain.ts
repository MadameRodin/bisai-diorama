/**
 * データモデル型定義
 *
 * 出典：claude/備災ジオラマ_ClaudeCode実装仕様.md §20（データモデル案）
 * ここでは仕様書に記載された型をそのままTypeScriptとして書き起こしている。
 * 仕様書側に変更があった場合は、このファイルも同期させること。
 */

export type NodeType = "station" | "intersection" | "bus_stop" | "learning_point";
export type TransportMode = "person" | "wheelchair" | "stroller" | "car" | "train" | "tram";
export type LevelType = "surface" | "elevated" | "underground";
export type HazardType = "heavy_rain" | "river_flood" | "earthquake" | "snow";
export type GuideCharacterId = "shoebill" | "mole";

/**
 * データの信頼度区分。
 *
 * - official: 公開資料に基づく
 * - estimated: 公開資料から推定
 * - schematic: 体験用の模式表現
 * - unverified: 要データ確認
 *
 * 「unverified」の値は安全判断・避難方向・出口案内に使用しないこと
 * （claude/備災ジオラマ_チーム共有サマリー.md §8）。
 */
export type DataConfidence = "official" | "estimated" | "schematic" | "unverified";

export interface GuideCharacter {
  id: GuideCharacterId;
  name: string;
  role: "surface_guide" | "underground_guide";
  imageSrc: string;
  alt: string;
}

export interface GuideMessage {
  id: string;
  guideId: GuideCharacterId;
  triggerType:
    | "route_start"
    | "intersection"
    | "bridge"
    | "underpass"
    | "warp"
    | "construction"
    | "hazard"
    | "confirmation";
  featureId?: string;
  message: string;
  actionLabel?: string;
  actionTarget?: string;
  showOnce?: boolean;
}

export interface RouteNode {
  id: string;
  name: string;
  type: NodeType;
  longitude: number;
  latitude: number;
  elevationM: number;
}

export interface RoutePoint {
  longitude: number;
  latitude: number;
  elevationM: number;
  level: LevelType;
  distanceM: number;
  confidence: DataConfidence;
  sourceIds?: string[];
}

export interface UndergroundFeature {
  id: string;
  name: string;
  featureType:
    | "station_entrance"
    | "concourse"
    | "platform"
    | "tunnel"
    | "stair"
    | "escalator"
    | "underground_facility";
  longitude?: number;
  latitude?: number;
  elevationM?: number;
  depthBelowGroundM?: number;
  confidence: DataConfidence;
  representationNote?: string;
  sourceIds: string[];
  lastVerifiedAt?: string;
}

export interface RouteSegment {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  mode: TransportMode;
  points: RoutePoint[];
  featureIds: string[];
}

export interface ManagedTransition {
  id: string;
  fromLabel: string;
  toLabel: string;
  fromElevationM?: number;
  toElevationM?: number;
  managerIds: string[];
  facilityIds: string[];
  officialGuidanceIds: string[];
  lastVerifiedAt: string;
}

export interface ManagingOrganization {
  id: string;
  name: string;
  organizationType: "railway_operator" | "facility_manager" | "national" | "metropolitan" | "ward";
  officialUrl: string;
}

export interface OfficialGuidance {
  id: string;
  managerId: string;
  hazardType?: HazardType;
  guidanceType:
    | "disaster_assumption"
    | "safety_measure"
    | "emergency_exit"
    | "evacuation_guidance"
    | "hazard_map"
    | "accessibility";
  title: string;
  url: string;
  summary?: string;
  lastVerifiedAt: string;
}

export interface GuidanceQueryResult {
  question: string;
  placeId?: string;
  managerIds: string[];
  hazardType?: HazardType;
  answerSummary: string;
  officialGuidanceIds: string[];
  noOfficialSourceFound: boolean;
}

export interface PlaceFeature {
  id: string;
  name: string;
  type: "slope" | "underpass" | "bridge" | "river" | "station" | "construction" | "defense_facility" | "manhole";
  longitude: number;
  latitude: number;
  elevationM?: number;
  shortDescription: string;
  sourceIds: string[];
}

export interface HazardLearning {
  id: string;
  featureId: string;
  hazardType: HazardType;
  assumptions: string[];
  cautions: string[];
  thingsToConfirm: string[];
  sourceIds: string[];
  lastVerifiedAt: string;
}

export interface TimelineEvent {
  id: string;
  featureId?: string;
  year: number;
  status: "past" | "current" | "planned";
  certainty: "completed" | "in_progress" | "decided" | "announced" | "concept";
  title: string;
  purpose: string;
  description: string;
  sourceIds: string[];
}

export interface SourceLink {
  id: string;
  title: string;
  publisher: string;
  url: string;
  lastVerifiedAt: string;
}
