"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import styles from "./MapPeepholeOverlay.module.css";

/**
 * 地図上の地点・線を選んだあとに開く覗き窓（汎用オーバーレイ）。2026-08-21追加。
 *
 * RouteMap.tsx内の「駅の階層図」オーバーレイ（12回目改修、position: fixedで地図の外側に表示する方式）
 * と同じ考え方を、駅バッジ以外（水を学ぶページの神田川、工事を覗くページの地点マーカー等）でも
 * 使えるよう、汎用コンポーネントとして切り出した。中身（children）は呼び出し側が用意する。
 */
export default function MapPeepholeOverlay({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className={`${styles.close} tap-target`} onClick={onClose} aria-label="閉じる">
          ×
        </button>
        {children}
      </div>
    </div>
  );
}
