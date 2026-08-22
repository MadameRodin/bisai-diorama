import Link from "next/link";
import styles from "./SiteFooter.module.css";

/**
 * 4つののぞき窓ページ・開発ノートページ共通の簡易フッター。
 * ホームへ戻る導線と、開発ノートへの控えめな導線を毎ページに置く
 * （「ページ間の導線を実装する」という今回の役割分担に対応）。
 */
export default function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <Link href="/" className={styles.link}>
        ← トップ（4つののぞき窓）へ戻る
      </Link>
      <Link href="/notes" className={styles.link}>
        開発ノートを見る
      </Link>
    </footer>
  );
}
