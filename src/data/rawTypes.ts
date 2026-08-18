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
