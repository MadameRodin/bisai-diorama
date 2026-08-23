import Link from "next/link";
import styles from "./SiteFooter.module.css";

/**
 * 4つののぞき窓ページ・開発ノートページ共通の簡易フッター。
 * ホームへ戻る導線と、開発ノートへの控えめな導線を毎ページに置く
 * （「ページ間の導線を実装する」という今回の役割分担に対応）。
 *
 * 【2026-08-22追記（35回目改修）】`claudecode_user_facing_copy_and_development_story.md`
 * 4章の指示どおり、リンク文言を「4つの覗き窓へ戻る」「この地図ができるまで」に統一した。
 */
export default function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <Link href="/" className={styles.link}>
        ← 4つの覗き窓へ戻る
      </Link>
      <Link href="/notes" className={styles.link}>
        この地図ができるまで
      </Link>
    </footer>
  );
}
