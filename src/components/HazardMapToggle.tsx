"use client";

import { useState } from "react";
import { HazardLayerFields, NEUTRAL_MAP_LAYER_STATE, type HazardLayerState } from "./MapLayerToggle";
import type { HazardKey } from "@/lib/hazardLegend";
import styles from "./HazardMapToggle.module.css";

/** 全ハザードレイヤーがOFFの状態（NEUTRAL_MAP_LAYER_STATE.hazardと同じ内容） */
const HAZARD_OFF: HazardLayerState = NEUTRAL_MAP_LAYER_STATE.hazard;

/**
 * 「水を学ぶ」ページ専用の、簡易なハザードマップ表示/非表示スイッチ（2026-08-22、33回目改修で追加）。
 *
 * 経緯：すみれさんから「水を学ぶではハザードマップを追加で表示できるようにしたい。画面上には
 * 表示/非表示だけを置き、『詳しく』を押すと細かい設定変更や説明が見られるようにしてほしい」という
 * ご依頼があった。既存の`MapLayerToggle`（地形・河川・ハザードをまとめて選ぶ開閉式パネル）は
 * このページの用途には情報量が多すぎる（水を学ぶページは地形・河川の表示は固定値のままでよく、
 * 変えたいのはハザードマップだけ）ため、新規にこの軽量版を作成した。ハザードの2グループ
 * （浸水想定／土砂災害警戒区域）の選択UIそのもの（排他制御・出典説明つき）は`MapLayerToggle`から
 * `HazardLayerFields`として切り出して共有し、ロジックを重複させていない。
 *
 * 画面上の既定表示は「ハザードマップを表示」という1つのスイッチ（チェックボックス）のみ。
 * ONにすると、直前に選んでいた種類（未選択なら既定で「洪水浸水想定区域」）を表示する。
 * OFFにすると、選んでいた種類を内部で覚えたまま地図表示だけを消す（再度ONにすると同じ種類に戻る）。
 * 「詳しく」を押すと、6種類から選び直せる詳細設定と、国土交通省ハザードマップポータルサイトの
 * オープンデータをそのまま重ねているだけという出典説明が開く。
 */
export default function HazardMapToggle({
  value,
  onChange,
}: {
  value: HazardLayerState;
  onChange: (v: HazardLayerState) => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  // OFFにしたときに選んでいた種類を覚えておき、再度ONにしたときに同じ種類へ戻すための状態。
  // 初期値は「洪水浸水想定区域」（このページのテーマ〈川・水〉に最も関係が深いため）。
  const [lastKey, setLastKey] = useState<HazardKey>("flood");

  const isOn = (Object.keys(value) as HazardKey[]).some((k) => value[k]);

  const handleMasterToggle = (checked: boolean) => {
    if (checked) {
      onChange({ ...HAZARD_OFF, [lastKey]: true });
    } else {
      const activeKey = (Object.keys(value) as HazardKey[]).find((k) => value[k]);
      if (activeKey) setLastKey(activeKey);
      onChange(HAZARD_OFF);
    }
  };

  const handleFieldsChange = (next: HazardLayerState) => {
    const activeKey = (Object.keys(next) as HazardKey[]).find((k) => next[k]);
    if (activeKey) setLastKey(activeKey);
    onChange(next);
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.masterRow}>
        <label className={styles.switchLabel}>
          <input
            type="checkbox"
            checked={isOn}
            onChange={(e) => handleMasterToggle(e.target.checked)}
          />
          ハザードマップを表示
        </label>
        <button
          type="button"
          className={styles.detailsButton}
          onClick={() => setDetailsOpen((o) => !o)}
          aria-expanded={detailsOpen}
        >
          {detailsOpen ? "閉じる" : "詳しく"}
        </button>
      </div>

      {detailsOpen && (
        <div className={styles.detailsBody}>
          <p className={styles.intro}>
            国土交通省ハザードマップポータルサイト「重ねるハザードマップ」のオープンデータを、
            加工せずそのまま地図に重ねて表示します。種類ごとの色の意味は、各項目の「詳しく」で確認できます。
          </p>
          <HazardLayerFields value={value} onChange={handleFieldsChange} />
        </div>
      )}
    </div>
  );
}
