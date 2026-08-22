"use client";

import { useState } from "react";
import { HAZARD_LAYER_INFO, FLOOD_DEPTH_STOPS, hazardStopColor, type HazardKey } from "@/lib/hazardLegend";
import styles from "./MapLayerToggle.module.css";

export interface HazardLayerState {
  flood: boolean;
  hightide: boolean;
  tsunami: boolean;
  naisui: boolean;
  doseki: boolean;
  kyukeisha: boolean;
}

export interface MapLayerState {
  contourLines: boolean;
  elevationBands: boolean;
  /** 河川・水路・池沼レイヤー（OpenStreetMap由来）※10回目改修で追加 */
  hydrology: boolean;
  hazard: HazardLayerState;
}

/**
 * どのレイヤーも表示しない状態（2026-08-21、ページ全面刷新に伴い旧themes.tsから移設）。
 * 「工事を覗く」ページのように、ハザードマップ等を同時表示したくないページの初期状態に使う。
 */
export const NEUTRAL_MAP_LAYER_STATE: MapLayerState = {
  contourLines: false,
  elevationBands: false,
  hydrology: false,
  hazard: {
    flood: false,
    hightide: false,
    tsunami: false,
    naisui: false,
    doseki: false,
    kyukeisha: false,
  },
};

export const DEFAULT_MAP_LAYER_STATE: MapLayerState = {
  // 2026-08-20：すみれさんの指示により、当面は参考等高線を初期非表示にし、
  // 標高の色分けだけで高低差を示す方針にした（「等高線は当面非表示で、標高の色分けだけでいい」）。
  contourLines: false,
  elevationBands: true,
  // 河川・池沼は神田川など本アプリの体験の核となる地理要素のため、標高の色分けと同じく初期表示ON。
  hydrology: true,
  hazard: {
    flood: false,
    hightide: false,
    tsunami: false,
    naisui: false,
    doseki: false,
    kyukeisha: false,
  },
};

const SUISHIN_OPTIONS = HAZARD_LAYER_INFO.filter((h) => h.group === "suishin");
const DOSHASAIGAI_OPTIONS = HAZARD_LAYER_INFO.filter((h) => h.group === "doshasaigai");

/**
 * ハザードマップの2グループ（浸水想定／土砂災害警戒区域）の選択UIそのもの
 * （2026-08-22、33回目改修で`MapLayerToggle`から切り出し）。
 * 「水を学ぶ」ページの`HazardMapToggle`（画面上は表示/非表示のスイッチ1つだけを出し、
 * 「詳しく」を押すとこのUIを開く簡易版）と、この`MapLayerToggle`（地形・河川も含むフルパネル、
 * 現時点ではどのページからも呼ばれていない下書きコンポーネント）の両方から使う想定で、
 * `MapLayerState`全体ではなく`HazardLayerState`だけを受け渡す形に切り出した。
 * 排他制御（同じgroup内は1つだけ選べる）のロジックは変更していない。
 */
export function HazardLayerFields({
  value,
  onChange,
}: {
  value: HazardLayerState;
  onChange: (v: HazardLayerState) => void;
}) {
  const [expandedHazard, setExpandedHazard] = useState<HazardKey | null>(null);

  const setHazard = (key: HazardKey, checked: boolean) => {
    if (!checked) {
      onChange({ ...value, [key]: false });
      return;
    }
    const info = HAZARD_LAYER_INFO.find((h) => h.key === key);
    const next: HazardLayerState = { ...value, [key]: true };
    if (info) {
      for (const other of HAZARD_LAYER_INFO) {
        if (other.key !== key && other.group === info.group) {
          next[other.key] = false;
        }
      }
    }
    onChange(next);
  };

  const renderHazardGroup = (options: typeof HAZARD_LAYER_INFO) =>
    options.map((opt) => (
      <div key={opt.key} className={styles.hazardOption}>
        <div className={styles.checkboxRow}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={value[opt.key]}
              onChange={(e) => setHazard(opt.key, e.target.checked)}
            />
            {opt.label}
          </label>
          <button
            type="button"
            className={styles.detailToggle}
            onClick={() => setExpandedHazard((cur) => (cur === opt.key ? null : opt.key))}
            aria-expanded={expandedHazard === opt.key}
          >
            {expandedHazard === opt.key ? "閉じる" : "詳しく"}
          </button>
        </div>
        {expandedHazard === opt.key && (
          <div className={styles.detailBody}>
            <p className={styles.detailText}>{opt.summary}</p>
            {opt.showDepthSwatches && (
              <div className={styles.hazardSwatches}>
                {FLOOD_DEPTH_STOPS.map((stop) => (
                  <div key={stop.label} className={styles.hazardSwatchRow}>
                    <span className={styles.hazardSwatch} style={{ background: hazardStopColor(stop) }} />
                    <span>{stop.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    ));

  return (
    <>
      <fieldset className={styles.group}>
        <legend className={styles.groupLabel}>
          ハザードマップ：浸水想定（国土交通省の公式データをそのまま表示。この中から1つだけ選べます）
        </legend>
        {renderHazardGroup(SUISHIN_OPTIONS)}
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={styles.groupLabel}>
          ハザードマップ：土砂災害警戒区域（この中から1つだけ選べます）
        </legend>
        {renderHazardGroup(DOSHASAIGAI_OPTIONS)}
      </fieldset>

      <p className={styles.note}>
        浸水想定・土砂災害警戒区域は、それぞれのグループ内では色が重なって読みにくくなるため1つだけ選べます。
        グループをまたいだ組み合わせ（例：洪水浸水想定＋土砂災害警戒区域）は選べます。
      </p>
    </>
  );
}

/**
 * 平面図に重ねるレイヤーの表示・非表示を選べる開閉式パネル。
 *
 * 「地形」（参考等高線・標高の色分け）は本アプリが国土地理院DEM10Bから独自に生成した二次的な参考表示。
 * 「河川・池」はOpenStreetMapから抽出した参考表示（10回目改修で追加。確からしさ区分は一律「推定」）。
 * 「ハザードマップ」は国土交通省ハザードマップポータルサイトのタイル画像をそのまま重ねているだけで、
 * 画素データ自体は加工していない（公式データそのもの）。三者の違いは「データと表現について」パネルに明記。
 *
 * 初期状態は標高の色分け（面）のみON（8回目改修時点。当初は参考等高線（線）のみONだったが、
 * すみれさんの指示で「等高線は当面非表示、標高の色分けだけでいい」に変更した）。ハザードマップは
 * 見た目の主張が強く初見では情報量が多くなりすぎるため、引き続きすみれさんが選んでONにする方式。
 *
 * ハザードマップは「浸水想定」（洪水・内水・高潮・津波）と「土砂災害警戒区域」（土石流・急傾斜地の崩壊）の
 * 2グループに分け、各グループ内は1つしか選べないようにしている（すみれさんのフィードバック：
 * 「全部☑すると色が重なってわからなくなるから、意味がちがうところは同時に選べない方がいい」を受けて8回目改修で追加）。
 * グループをまたいだ組み合わせ（例：洪水＋土砂災害）は引き続き選べる。
 */
export default function MapLayerToggle({
  value,
  onChange,
}: {
  value: MapLayerState;
  onChange: (v: MapLayerState) => void;
}) {
  return (
    <details className={styles.details}>
      <summary className={styles.summary}>地図に重ねるレイヤーを選ぶ</summary>
      <div className={styles.body}>
        <fieldset className={styles.group}>
          <legend className={styles.groupLabel}>地形（本アプリが生成した参考表示）</legend>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={value.contourLines}
              onChange={(e) => onChange({ ...value, contourLines: e.target.checked })}
            />
            参考等高線（線・5m間隔）
          </label>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={value.elevationBands}
              onChange={(e) => onChange({ ...value, elevationBands: e.target.checked })}
            />
            標高の色分け（面。低い＝赤系、高い＝青系）
          </label>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={value.hydrology}
              onChange={(e) => onChange({ ...value, hydrology: e.target.checked })}
            />
            河川・池（神田川など。OpenStreetMap由来の参考表示）
          </label>
        </fieldset>

        <HazardLayerFields value={value.hazard} onChange={(hazard) => onChange({ ...value, hazard })} />
      </div>
    </details>
  );
}
