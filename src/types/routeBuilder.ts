/**
 * 「坂を聴く」自分で道を指定する機能（第1段階）専用の型定義。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第1段階 実装指示書 自分で道を指定して、道路に沿ったルートを地図上に表示する」
 * （2026-08-24、すみれさんより）§4のRoutePoint型をそのままTypeScriptとして書き起こしている。
 *
 * 既存の仕様書（claude/備災ジオラマ_ClaudeCode実装仕様.md §20）のRouteNode/RoutePointとは
 * 別の型のため、混同を避けるために既存のsrc/types/domain.tsは変更せず、この専用ファイルに定義する。
 */

export type RoutePointType = "start" | "via" | "end";

export interface RoutePoint {
  lat: number;
  lng: number;
  type: RoutePointType;
  /** 始点は0、経由点は指定順に1〜10、終点は「経由点数＋1」 */
  order: number;
}

/** 経由点の最大数（始点・終点は含まない。指示書§5） */
export const MAX_VIA_POINTS = 10;

/** ルート作成モードの進行段階 */
export type BuilderStage = "start" | "via" | "end" | "complete";

/** ルーティングAPI（/api/route）が返す、道路に沿った徒歩ルート */
export interface GeneratedWalkingRoute {
  coordinates: { lat: number; lng: number }[];
  distanceMeters: number;
}
