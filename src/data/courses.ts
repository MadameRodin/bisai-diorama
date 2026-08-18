import type { TransportMode } from "@/types/domain";

/**
 * デモコース定義。
 * 出典：claude/備災ジオラマ_チーム共有サマリー.md §5（デモコース比較）
 *
 * すべて面影橋を起点とする。実装順の推奨は同メモ§5参照：
 * ①コースC徒歩区間（面影橋→西早稲田） → ②西早稲田駅の高低差ワープ →
 * ③副都心線で新宿三丁目 → ④コースA → ⑤コースB → ⑥コースD
 */
export type CourseId = "A" | "B" | "C" | "D";

export interface CourseDefinition {
  id: CourseId;
  name: string;
  kind: "駅間移動" | "徒歩散歩";
  primaryModes: TransportMode[];
  heightTransition: string;
  destination: string;
  learningFocus: string;
  /** このコースの最初の縦切り実装（フェーズ0）で使う経路データが揃っているか */
  hasConnectedRouteData: boolean;
  /** hasConnectedRouteData が true の場合、src/data/index.ts のどのデータを使うか */
  routeDataNote?: string;
}

export const courses: CourseDefinition[] = [
  {
    id: "A",
    name: "コースA：面影橋 → 新宿駅（都電＋JR）",
    kind: "駅間移動",
    primaryModes: ["tram", "train"],
    heightTransition: "地上 → 高架",
    destination: "新宿駅",
    learningFocus: "都電と高架鉄道",
    hasConnectedRouteData: false,
    routeDataNote:
      "大塚駅前（都電）・大塚駅北口／新宿駅ホームの地表・番線データは取得済み（station_ground_points.json）。区間全体の徒歩・軌道ルート座標は未取得。",
  },
  {
    id: "B",
    name: "コースB：面影橋 → 池袋駅（都電＋有楽町線）",
    kind: "駅間移動",
    primaryModes: ["tram", "train"],
    heightTransition: "地上 → 地下",
    destination: "池袋駅",
    learningFocus: "地上と地下鉄",
    hasConnectedRouteData: false,
    routeDataNote:
      "東池袋四丁目（都電）・東池袋駅4番出口の地表データは取得済み。区間全体の徒歩・軌道ルート座標は未取得。",
  },
  {
    id: "C",
    name: "コースC：面影橋 → 新宿三丁目駅（徒歩＋副都心線）",
    kind: "駅間移動",
    primaryModes: ["person", "wheelchair", "stroller", "train"],
    heightTransition: "地上 → 地下",
    destination: "新宿三丁目駅",
    learningFocus: "坂道と地下深度",
    hasConnectedRouteData: false,
    routeDataNote:
      "フェーズ0最優先区間（面影橋→西早稲田の徒歩部分）だが、この区間そのものの地点別ルート座標はまだ未取得。" +
      "西早稲田駅1番出口・新宿三丁目駅（伊勢丹角）の地表データは取得済み（station_ground_points.json）。",
  },
  {
    id: "D",
    name: "コースD：面影橋 → 胸突坂上（徒歩のみ）",
    kind: "徒歩散歩",
    primaryModes: ["person", "wheelchair", "stroller"],
    heightTransition: "地上の坂（胸突坂）",
    destination: "胸突坂上",
    learningFocus: "神田川と台地の高低差、急坂",
    hasConnectedRouteData: true,
    routeDataNote:
      "「目白通り坂上→面影橋停留場」の6地点ルートデータ（routes_mejiro-slope-to-omokagebashi.json）を仮に使用。" +
      "⚠️ このルートは文京区公式ページに記載された胸突坂そのものの地点ではない可能性がある" +
      "（claude/対象地域_一次情報リサーチメモ.md §8参照）。コースDとして正式採用する場合は、" +
      "名称・説明文を「目白通り坂」に合わせるか、胸突坂固有の地点で標高を再取得すること。",
  },
];

export function findCourse(id: string): CourseDefinition | undefined {
  return courses.find((c) => c.id === id);
}
