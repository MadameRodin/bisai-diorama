"use client";

import type { RawRoutePoint } from "@/data/rawTypes";
import styles from "./PointStrip.module.css";

/**
 * ルート上の確認済み地点を横並びのボタンで示す（トップページ・坂を聴く引き継ぎ資料
 * 〔claude-code-handoff-top-slope〕のpoint-stripを移植。2026-08-21追加）。
 *
 * 押すとその地点までシークする。既存の`useRoutePlayer.seek`をそのまま使うため、
 * 平面図・断面図・音のいずれも既存の同期の仕組みに乗る。
 *
 * 【2026-08-22追記（29回目改修）】すみれさんから「都電だけ地点数が少なくカード幅が広く見え、
 * ルート切替のたびに部品が伸び縮みする」というご指摘を受け、カード1枚の幅・高さを固定
 * （地点数に関わらず伸縮しない）し、画面に収まらない分は横スクロールする方式に変更した。あわせて、
 * 「起点と終点だけ、枠色を少し強くする」というご指定に沿い、起点・終点の2枚だけ枠を太く・
 * 別の色にした（選択中の状態と重なっても見分けられるよう、選択中はアクセント色、起点終点は
 * 注意書き系の橙色を使い分けている）。
 *
 * また、すみれさんのご提案「一音を聴く」（地点カードを押したときに一音鳴らせるなら、操作エリアの
 * 独立ボタンは削ってよい）を受け、onSelectで渡す値を「進み具合（0〜1）」から地点データ本体
 * （`RawRoutePoint`）に変更した。呼び出し側（RouteExperienceView）は、渡された地点のdistanceM
 * からシークしつつ、elevationMを使ってその場で一音を鳴らせるようになる。
 */
export default function PointStrip({
  points,
  activeDistanceM,
  onSelect,
}: {
  points: RawRoutePoint[];
  activeDistanceM: number;
  onSelect: (point: RawRoutePoint) => void;
}) {
  return (
    <div className={styles.strip} role="group" aria-label="標高を確認する地点">
      {points.map((p, i) => {
        const isActive = Math.abs(p.distanceM - activeDistanceM) < 1;
        const isEndpoint = i === 0 || i === points.length - 1;
        const positionText = i === 0 ? "起点" : i === points.length - 1 ? "終点" : `${Math.round(p.distanceM)}m`;
        return (
          <button
            key={p.sequence}
            type="button"
            className={`${styles.point} tap-target ${isActive ? styles.pointActive : ""} ${
              isEndpoint ? styles.pointEndpoint : ""
            }`}
            onClick={() => onSelect(p)}
            aria-pressed={isActive}
          >
            <strong className={styles.pointPosition}>{positionText}</strong>
            <span className={styles.pointElevation}>{p.elevationM.toFixed(1)}m</span>
            <span className={styles.pointName}>{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}
