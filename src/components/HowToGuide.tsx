import type { ReactNode } from "react";
import styles from "./HowToGuide.module.css";

/**
 * 「どう見る？」共通の開閉式ミニガイド（2026-08-22、35回目改修で新規追加）。
 *
 * `claudecode_user_facing_copy_and_development_story.md` §3「全ページ共通構造」で、各ページは
 * 「1.ページ名 2.2〜3行の導入 3.『どう見る？』の短い案内 4.主操作・地図 …」の順に揃えることに
 * なっている。この3番目の「短い案内」を、坂・駅・工事・水の4ページ共通の見た目で出せるように
 * 切り出した部品。見た目はDataDisclosurePanel（既存の「データと表現について」パネル）と揃え、
 * 初期状態は折りたたみ、主操作（地図など）の直前に置く。
 */
export default function HowToGuide({
  title = "どう見る？",
  steps,
}: {
  title?: string;
  steps: ReactNode[];
}) {
  return (
    <details className={styles.details}>
      <summary className={styles.summary}>{title}</summary>
      <ol className={styles.steps}>
        {steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
    </details>
  );
}
