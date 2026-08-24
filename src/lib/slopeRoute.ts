import type { ElevationSample, SlopeRoute, SlopeRouteSample } from "@/types/slopeRoute";

/**
 * 「坂を聴く」自分で道を指定する機能（第2段階）。標高取得APIの結果（欠損=nullを含みうる）から、
 * 最高地点・最低地点・高低差を含む`SlopeRoute`を組み立てる。
 *
 * 出典：実装指示書§15〜§18・§23・§25〜§28。
 */

const SOURCE_LABEL = "国土地理院 標高タイル（DEM10B等、地表面）";
/** 欠損地点の割合がこれを超えたらルート全体を失敗扱いにする（指示書§25「欠損が大量にある場合のみ」）。 */
const MAX_MISSING_RATIO = 0.2;

export class SlopeRouteBuildError extends Error {}

/**
 * 指示書§25のとおり、1地点だけ欠けたことでルート全体を失敗扱いにはしない。前後に有効値が
 * あれば線形補間で埋め（`elevation`）、元の値（欠損含む）は`elevationRaw`にそのまま残す
 * （指示書§23「元データを上書きしない」）。欠損の割合が`MAX_MISSING_RATIO`を超える場合のみ
 * `SlopeRouteBuildError`を投げる。
 */
export function buildSlopeRoute(samples: ElevationSample[], distanceMeters: number): SlopeRoute {
  if (samples.length === 0) {
    throw new SlopeRouteBuildError("標高データが1件もありません。");
  }

  const missingCount = samples.filter((s) => s.elevation === null).length;
  if (missingCount / samples.length > MAX_MISSING_RATIO) {
    throw new SlopeRouteBuildError(
      "この道の標高を十分に取得できませんでした。地点を少し変えてお試しください。"
    );
  }

  const filled = fillMissingElevations(samples);

  let highest = filled[0];
  let lowest = filled[0];
  for (const s of filled) {
    if (s.elevation > highest.elevation) highest = s;
    if (s.elevation < lowest.elevation) lowest = s;
  }

  return {
    distanceMeters,
    highestPoint: {
      distance: highest.distance,
      elevation: highest.elevation,
      lat: highest.lat,
      lng: highest.lng,
    },
    lowestPoint: {
      distance: lowest.distance,
      elevation: lowest.elevation,
      lat: lowest.lat,
      lng: lowest.lng,
    },
    elevationDifference: highest.elevation - lowest.elevation,
    samples: filled,
    source: SOURCE_LABEL,
  };
}

/** 欠損地点（elevation: null）を、前後の有効値から線形補間して埋める。 */
function fillMissingElevations(samples: ElevationSample[]): SlopeRouteSample[] {
  const elevations: (number | null)[] = samples.map((s) => s.elevation);

  let i = 0;
  while (i < elevations.length) {
    if (elevations[i] !== null) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < elevations.length && elevations[j] === null) j += 1;
    const before = i > 0 ? elevations[i - 1] : null;
    const after = j < elevations.length ? elevations[j] : null;
    const gapLength = j - i;
    for (let k = i; k < j; k += 1) {
      if (before !== null && after !== null) {
        const ratio = (k - i + 1) / (gapLength + 1);
        elevations[k] = before + (after - before) * ratio;
      } else if (before !== null) {
        elevations[k] = before; // 末尾側が欠損：直前の有効値で埋める
      } else if (after !== null) {
        elevations[k] = after; // 先頭側が欠損：直後の有効値で埋める
      } else {
        elevations[k] = 0; // 全地点欠損（起こり得ないはずだが、型上の保険）
      }
    }
    i = j;
  }

  return samples.map((s, idx) => ({
    distance: s.distance,
    lat: s.lat,
    lng: s.lng,
    elevation: elevations[idx] as number,
    elevationRaw: s.elevation,
  }));
}
