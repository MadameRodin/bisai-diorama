/**
 * ホーム画面「4つののぞき窓」用アイコン（2026-08-21、16回目改修で新規追加）。
 *
 * すみれさんのアイコン案（坂道＋音符／正面から見た電車／工事用ヘルメット／川の流れ＋水滴）を、
 * 既存の「電車の顔」アイコン（StationOperatorExplorer.tsx）と同じ、丸みのある親しみやすい
 * 線画スタイルで統一して実装した。色だけに依存しないよう、アイコンは常に窓のタイトル・説明文と
 * セットで表示する（HomePeepholeGrid側の責務）。
 */

import type { ReactNode } from "react";

function IconBase({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width="40"
      height="40"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** 坂道を聴く：坂道の断面＋音符 */
export function SlopeIcon({ color }: { color: string }) {
  return (
    <IconBase>
      <path d="M6 46 L26 20 L58 46" stroke={color} strokeWidth="4" />
      <circle cx="46" cy="16" r="4.5" fill={color} />
      <path d="M50.5 16 V4" stroke={color} strokeWidth="3" />
      <path d="M50.5 4 Q57 5 56 10" stroke={color} strokeWidth="3" />
    </IconBase>
  );
}

/** 駅を観る：正面から見た電車の顔（StationOperatorExplorerの意匠を踏襲） */
export function TrainFaceHomeIcon({ color }: { color: string }) {
  return (
    <IconBase>
      <rect x="8" y="12" width="48" height="30" rx="14" stroke={color} strokeWidth="3.5" fill="none" />
      <circle cx="24" cy="27" r="6" fill={color} />
      <circle cx="40" cy="27" r="6" fill={color} />
      <rect x="10" y="44" width="44" height="6" rx="2" fill={color} />
    </IconBase>
  );
}

/** 工事を覗く：工事用ヘルメット */
export function ConstructionIcon({ color }: { color: string }) {
  return (
    <IconBase>
      <path
        d="M12 42 C12 24 20 12 32 12 C44 12 52 24 52 42"
        stroke={color}
        strokeWidth="4"
        fill="none"
      />
      <rect x="6" y="40" width="52" height="8" rx="4" fill={color} />
      <path d="M32 12 V6" stroke={color} strokeWidth="4" />
    </IconBase>
  );
}

/** 水を学ぶ：川の流れ＋水滴 */
export function WaterIcon({ color }: { color: string }) {
  return (
    <IconBase>
      <path
        d="M32 6 C32 6 20 22 20 32 C20 39.5 25.4 45 32 45 C38.6 45 44 39.5 44 32 C44 22 32 6 32 6 Z"
        stroke={color}
        strokeWidth="3.5"
        fill="none"
      />
      <path d="M4 54 Q14 46 24 54 T44 54 T60 54" stroke={color} strokeWidth="3.5" />
    </IconBase>
  );
}
