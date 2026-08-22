"use client";

import styles from "./LineModeToggle.module.css";

export type LineModeKey = "all" | "toden-arakawa" | "fukutoshin" | "yamanote";

const OPTIONS: { key: LineModeKey; label: string; colorDot?: string }[] = [
  { key: "all", label: "すべて" },
  { key: "toden-arakawa", label: "都電荒川線", colorDot: "#1f7d57" },
  { key: "fukutoshin", label: "副都心線", colorDot: "#93613a" },
  { key: "yamanote", label: "JR山手線", colorDot: "#84ad54" },
];

/**
 * 移動手段切替：平面図・断面図に表示する路線を選ぶ。
 *
 * 今回の検証範囲は「目白通り坂上→面影橋停留場」の徒歩ルート一本のみで、
 * 手段ごとに別のルート・アニメーションを持つわけではない
 * （§7 検証範囲：新しい情報カードや別ルートは追加しない）。
 * そのためこの切替は、地図・断面図に重ねて見せる鉄道路線の強調表示を切り替えるもの。
 * 徒歩ルート（橙色）は選択に関わらず常に表示される。
 */
export default function LineModeToggle({
  value,
  onChange,
}: {
  value: LineModeKey;
  onChange: (v: LineModeKey) => void;
}) {
  return (
    <div className={styles.wrapper} role="group" aria-label="表示する路線の切り替え">
      <span className={styles.groupLabel}>表示する路線</span>
      <div className={styles.buttons}>
        {OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            className={`${styles.button} tap-target`}
            aria-pressed={value === opt.key}
            onClick={() => onChange(opt.key)}
          >
            {opt.colorDot && (
              <span aria-hidden="true" className={styles.dot} style={{ background: opt.colorDot }} />
            )}
            {opt.label}
          </button>
        ))}
      </div>
      <p className={styles.note}>
        徒歩ルート（橙色）は常に表示されます。ここでは平面図・断面図で強調する鉄道路線を選べます。
      </p>
    </div>
  );
}
