/**
 * `pngjs`には型定義が同梱されておらず、DefinitelyTyped版（`@types/pngjs`）も未導入のため、
 * このプロジェクトで実際に使用している範囲（`PNG.sync.read`によるデコードのみ）だけの
 * 最小限のアンビエント型宣言を用意する。`pngjs`自体は`scripts/generate_contours.mjs`（等高線・
 * 標高帯の事前生成）で既に使用されているものと同じパッケージを再利用している
 * （`src/lib/elevation/getElevations.ts`参照）。
 */
declare module "pngjs" {
  export class PNG {
    width: number;
    height: number;
    /** デコード後のピクセルデータ（RGBA、1ピクセルあたり4バイト固定。元PNGがRGBでも同様）。 */
    data: Buffer;
    static sync: {
      read(buffer: Buffer): PNG;
    };
  }
}
