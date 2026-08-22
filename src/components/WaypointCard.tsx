"use client";

import { useState } from "react";
import { findWaypoint } from "@/lib/waypoints";
import styles from "./WaypointCard.module.css";

const GUIDE_IMAGES = {
  shoebill: { src: "/characters/shoebill.png", alt: "地上ガイドのハシビロコウ" },
  mole: { src: "/characters/mole.png", alt: "地下・断面ガイドのモグラ" },
} as const;

/**
 * 現在地に応じた短い案内カード。長文を常時表示せず、「詳しく知る」で
 * 既存資料からの出典・注意書きのみを展開する（新規の防災情報は作らない）。
 */
export default function WaypointCard({ distanceM }: { distanceM: number }) {
  const zone = findWaypoint(distanceM);
  const [expanded, setExpanded] = useState(false);
  // 地点が切り替わったら詳細の開閉状態をリセットする。
  // useEffect+setStateだと余分な再レンダリングが発生するため、
  // レンダー中に前回の地点IDと比較して差分があればその場でリセットする
  // （Reactが推奨する「propsの変化に応じてstateを調整する」パターン）。
  const [prevZoneId, setPrevZoneId] = useState(zone?.id);
  if (zone?.id !== prevZoneId) {
    setPrevZoneId(zone?.id);
    setExpanded(false);
  }

  if (!zone) return null;

  const guide = GUIDE_IMAGES[zone.guide];

  return (
    <div className={styles.card} aria-live="polite">
      {/* next/imageの最適化パイプライン（/_next/image）がこの開発環境で断続的に失敗する
          （"Could not load image...SVGs are not supported"という誤解を招くエラーを出す。実際は
          最適化リクエストがHTMLエラーページ等を返された場合の汎用メッセージで、本当にSVGかどうかは
          無関係）ことが分かったため、素のimgタグに変更した。ガイド画像は固定サイズのローカルpng
          2種類のみで、next/imageによるリサイズ・フォーマット変換の恩恵がそもそも小さい。 */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={guide.src} alt={guide.alt} width={48} height={48} className={styles.guideImage} />
      <div className={styles.textArea}>
        <p className={styles.title}>{zone.title}</p>
        <p className={styles.message}>{zone.message}</p>
        <button
          type="button"
          className={`${styles.detailButton} tap-target`}
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? "閉じる" : "詳しく知る"}
        </button>
        {expanded && <p className={styles.detail}>{zone.detail}</p>}
      </div>
    </div>
  );
}
