import Link from "next/link";
import styles from "./SiteHeader.module.css";

/**
 * 全ページ共通のヘッダー（2026-08-21、トップダウン方針への全面刷新で新規追加）。
 *
 * サービス名は「備災散歩―覗ける地図めぐり」に統一。ロゴ（サービス名）は常にホームへのリンクとし、
 * 4つののぞき窓ページ間をどのページからでも行き来できるよう、簡易ナビゲーションを添える。
 * スマートフォン幅では折り返し・横スクロールなしで収まるよう、ラベルは短くしている。
 */
const NAV_LINKS = [
  { href: "/slope", label: "坂道を聴く" },
  { href: "/stations", label: "駅を観る" },
  { href: "/construction", label: "工事を覗く" },
  { href: "/water", label: "水を学ぶ" },
];

export default function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.logo}>
          <span className={styles.logoMain}>備災散歩</span>
          <span className={styles.logoSub}>―覗ける地図めぐり</span>
        </Link>
        <nav className={styles.nav} aria-label="4つののぞき窓">
          {NAV_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={`${styles.navLink} tap-target`}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
