/**
 * 「坂を聴く」自分で道を指定する機能（第2段階）専用の型定義。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第2段階 実装指示書 生成した道路ルートを1m間隔に分割し、標高データを取得する」
 * §10・§27・§28の型をそのままTypeScriptとして書き起こしている。
 */

/** 標高付きの1m地点（指示書§10のElevationSample）。標高取得に失敗した地点はnull。 */
export interface ElevationSample {
  distance: number;
  lat: number;
  lng: number;
  elevation: number | null;
}

/**
 * 第3段階（音階変換）へそのまま渡せる、標高が確定した1m地点（指示書§27のSlopeRouteSample）。
 * elevationは欠損分を補間済みの値。元の生データは`elevationRaw`（指示書§23・§25）に残す。
 */
export interface SlopeRouteSample {
  distance: number;
  lat: number;
  lng: number;
  elevation: number;
  /** 標高取得APIが返した元の値（欠損はnullのまま）。補間で埋めた地点かどうかを区別するために保持する。 */
  elevationRaw: number | null;
}

export interface SlopeRoutePoint {
  distance: number;
  elevation: number;
  lat: number;
  lng: number;
}

/** ルート全体のまとめ（指示書§28のSlopeRoute）。第3段階以降はこれを再利用する。 */
export interface SlopeRoute {
  distanceMeters: number;
  highestPoint: SlopeRoutePoint;
  lowestPoint: SlopeRoutePoint;
  elevationDifference: number;
  samples: SlopeRouteSample[];
  /** 標高データの取得元（指示書§24）。 */
  source: string;
}
