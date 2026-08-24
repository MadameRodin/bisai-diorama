import { PNG } from "pngjs";

/**
 * 「坂を聴く」自分で道を指定する機能（第2段階）の標高取得処理。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第2段階 実装指示書 生成した道路ルートを1m間隔に分割し、標高データを取得する」
 * §9〜§13・§24。
 *
 * 指示書§11「現在の『備災散歩』で使用している国土地理院系の標高取得処理がある場合は、まず既存処理を
 * 再利用する」に沿い、`scripts/generate_contours.mjs`（等高線・標高帯の事前生成に使用している既存の
 * ビルド時スクリプト）が使っているものと同じ国土地理院「標高タイル」（DEM10B、10mメッシュ、地表面。
 * 出典：https://maps.gsi.go.jp/development/demtile.html）のPNGデコード式・タイル座標変換をそのまま
 * 再利用している。ただしこちらはビルド時にファイルへ書き出す処理ではなく、この機能専用に実行時
 * （API Route経由）で使う、複数地点をまとめて処理する版として新規に用意した。
 *
 * 指示書§12のとおり、1地点ごとに個別リクエストは行わない：同じタイルに含まれる地点をまとめ、
 * タイルの取得はタイルごとに1回だけ行う。加えて、サーバーレス関数のウォームインスタンス内では
 * モジュールスコープのキャッシュ（`tileCache`）でタイルを再利用する（コールドスタート・別インスタンス
 * では引き継がれないが、指示書§12が求める「1リクエスト内でのタイル使い回し」はこのキャッシュの
 * 有無に関わらず、下記のグルーピング処理自体で満たしている）。
 */

const TILE_SIZE = 256;
const ELEVATION_UNIT_M = 0.01;
/** `scripts/generate_contours.mjs`の既定値（test/wards範囲）と同じズームレベル。 */
const DEFAULT_ZOOM = 14;

function demTileUrl(z: number, x: number, y: number): string {
  return `https://cyberjapandata.gsi.go.jp/xyz/dem_png/${z}/${x}/${y}.png`;
}

// ---- タイル座標変換（scripts/generate_contours.mjsと同じ、標準的なスリッピーマップ方式） ----
function lonToTileX(lonDeg: number, zoom: number): number {
  const n = 2 ** zoom;
  return ((lonDeg + 180) / 360) * n;
}
function latToTileY(latDeg: number, zoom: number): number {
  const n = 2 ** zoom;
  const latRad = (latDeg * Math.PI) / 180;
  return ((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n;
}

// ---- GSI標高タイル（PNG）のデコード式（scripts/generate_contours.mjsのdecodeElevationと同一） ----
// x = 2^16*R + 2^8*G + B
// x <  2^23 → h = x * u
// x == 2^23 → データなし（無効値）
// x >  2^23 → h = (x - 2^24) * u
// u = 0.01（単位：メートル）
function decodeElevation(r: number, g: number, b: number): number | null {
  const x = r * 65536 + g * 256 + b;
  if (x === 8388608) return null; // 2^23 = データなし
  if (x < 8388608) return x * ELEVATION_UNIT_M;
  return (x - 16777216) * ELEVATION_UNIT_M;
}

interface DecodedTile {
  data: Buffer;
}

// モジュールスコープのタイルキャッシュ。サーバーレス関数がウォーム状態を保っている間だけ有効。
const tileCache = new Map<string, Promise<DecodedTile | null>>();

async function fetchDemTile(z: number, x: number, y: number): Promise<DecodedTile | null> {
  const key = `${z}/${x}/${y}`;
  const cached = tileCache.get(key);
  if (cached) return cached;

  const promise = (async (): Promise<DecodedTile | null> => {
    try {
      const res = await fetch(demTileUrl(z, x, y));
      if (!res.ok) return null; // 海上など、タイル自体が存在しない範囲
      const buf = Buffer.from(await res.arrayBuffer());
      const png = PNG.sync.read(buf);
      return { data: png.data };
    } catch (err) {
      console.error(`[getElevations] 標高タイルの取得に失敗しました z${z}/${x}/${y}:`, err);
      return null;
    }
  })();

  tileCache.set(key, promise);
  return promise;
}

export interface ElevationLookupPoint {
  lat: number;
  lng: number;
}

/**
 * 標高値が異常値（NaN・Infinity・国土地理院タイルの「データなし」以外の極端な値等）かどうかを判定する
 * （指示書§26）。異常値は最高地点・最低地点の計算に使わないよう、呼び出し側でnullとして扱う。
 */
function isAbnormalElevation(value: number): boolean {
  return !Number.isFinite(value) || value < -500 || value > 4000;
}

/**
 * 複数地点の標高をまとめて取得する。地点の並び順はそのまま維持して返す
 * （呼び出し側のdistance等との対応関係を保つため）。
 */
export async function getElevationsForPoints(
  points: ElevationLookupPoint[],
  zoom: number = DEFAULT_ZOOM
): Promise<(number | null)[]> {
  if (points.length === 0) return [];

  const tileKeys: string[] = new Array(points.length);
  const pixelXs: number[] = new Array(points.length);
  const pixelYs: number[] = new Array(points.length);

  points.forEach((p, i) => {
    const xFrac = lonToTileX(p.lng, zoom);
    const yFrac = latToTileY(p.lat, zoom);
    const tileX = Math.floor(xFrac);
    const tileY = Math.floor(yFrac);
    pixelXs[i] = Math.min(TILE_SIZE - 1, Math.max(0, Math.floor((xFrac - tileX) * TILE_SIZE)));
    pixelYs[i] = Math.min(TILE_SIZE - 1, Math.max(0, Math.floor((yFrac - tileY) * TILE_SIZE)));
    tileKeys[i] = `${zoom}/${tileX}/${tileY}`;
  });

  // 同じタイルに含まれる地点をまとめ、タイルの取得はタイルごとに1回だけ行う（指示書§12）。
  const uniqueKeys = Array.from(new Set(tileKeys));
  const tiles = new Map<string, DecodedTile | null>();
  await Promise.all(
    uniqueKeys.map(async (key) => {
      const [z, x, y] = key.split("/").map(Number);
      tiles.set(key, await fetchDemTile(z, x, y));
    })
  );

  return points.map((_, i) => {
    const tile = tiles.get(tileKeys[i]);
    if (!tile) return null;
    const idx = (pixelYs[i] * TILE_SIZE + pixelXs[i]) * 4;
    const r = tile.data[idx];
    const g = tile.data[idx + 1];
    const b = tile.data[idx + 2];
    if (r === undefined || g === undefined || b === undefined) return null;
    const elevation = decodeElevation(r, g, b);
    if (elevation === null) return null;
    if (isAbnormalElevation(elevation)) return null;
    return elevation;
  });
}
