import styles from "./StatusBadge.module.css";

/**
 * 共通の情報区分バッジ（仕様書「トップダウン方針」§8 共通する情報表示）。
 *
 * すみれさんのご指示：各ページで、情報を次の状態に分けて表示する。
 * 確認済み／概念表現／未取得／確認中／非公開／外部サービスで確認。
 *
 * 既存の`DataConfidence`（公開資料に基づく／公開資料から推定／体験用の模式表現／要データ確認、
 * `src/types/domain.ts`）とは目的が異なる別区分のため、新規に定義した。`DataConfidence`は
 * 個々の数値・地点データの確からしさを表す区分、こちらはページ上の「機能・項目そのもの」が
 * 今どういう状態か（まだサンプル・データを受け取っていない、外部サイトに委ねる、等）を示す区分。
 */
export type InfoStatus =
  | "confirmed"
  | "conceptual"
  | "not_yet"
  | "checking"
  | "confidential"
  | "external";

export const STATUS_LABEL: Record<InfoStatus, string> = {
  confirmed: "確認済み",
  conceptual: "概念表現",
  not_yet: "未取得",
  checking: "確認中",
  confidential: "非公開",
  external: "外部サービスで確認",
};

export default function StatusBadge({ status }: { status: InfoStatus }) {
  return (
    <span className={`${styles.badge} ${styles[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}
