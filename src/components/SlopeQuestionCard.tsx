"use client";

import MoshiCard from "./MoshiCard";

/**
 * 「もし、この坂で大雪になったら」（トップページ・坂を聴く引き継ぎ資料
 * 〔claude-code-handoff-top-slope〕§3「備災散歩の問い」を移植。2026-08-21追加）。
 *
 * 駅・水・工事の各覗き窓ページで進めている「ページ末尾の汎用質問一覧（QuestionList）をやめ、
 * 個別の覗き窓に一本化する」方針に合わせ、坂を聴くページもこのカード1つに一本化した
 * （すみれさんの承認済み。QuestionListの6項目一覧はこのページから削除）。
 *
 * 【2026-08-22追記（28回目改修）】すみれさんから、移動手段（徒歩・都電・バス）ごとに問い・
 * 確認事項を変える詳細な文面のご指定があり、共通の見出し・移動手段ごとの問い（＋バスのみ補足文）・
 * 移動手段ごとの確認事項4項目・共通の締めの文・共通の注意書き、という構成に全面差し替えした。
 * すみれさんが指定した文面をそのまま使用しており、新規のでっち上げはしていない。
 * 見出し・問い・確認事項・締めの文・注意書きのいずれも安全な経路・行動は断定しない。
 *
 * 【2026-08-22さらに追記（29回目・つづき）】すみれさんから、確認事項リストの表示（3手段共通）を
 * 「移動手段ごとに文面が変わることは正しいが、先頭の記号は中点（・）でなくチェックボックス（☑）に
 * してほしい」というフィードバックを受け、リストマーカーを☑に変更した。
 *
 * 【2026-08-22さらに追記（31回目改修）】すみれさんから坂・駅・工事・水の4ページを比較した
 * フィードバックがあり、「もし、ここで」カードのデザイン（このカードが元になっている）を4ページ
 * 共通の`MoshiCard`コンポーネントへ切り出した。このコンポーネント自身も見た目のソースを1つに
 * 保つため、独自のCSS（旧SlopeQuestionCard.module.css）をやめ`MoshiCard`を使うように変更した。
 * 見た目・挙動（移動手段ごとの文面の出し分け）は変更していない。
 */
export type SlopeQuestionMode = "walk" | "tram" | "bus";

const MODE_CONTENT: Record<
  SlopeQuestionMode,
  { question: string; extraNote?: string; checkItems: string[] }
> = {
  walk: {
    question: "この坂を歩くなら、雪のない日に何を確かめておく？",
    checkItems: ["坂の急な区間", "手すりのある道", "日陰や凍りやすそうな場所", "工事中の通路"],
  },
  tram: {
    question: "途中で運転が止まったら、降りた停留場からどう動く？",
    checkItems: [
      "停留場ごとの高低差",
      "そこから続く坂",
      "地下鉄やバスなどの公式運行情報",
      "無理に移動せず待つ選択肢",
    ],
  },
  bus: {
    question: "途中の停留所で降りることになったら、そこは坂の上？ 坂の下？",
    extraNote: "バスの高低図は上り下りが大きく、まさにこの問いが効きます。",
    checkItems: [
      "どの停留所が低地にあるか",
      "次の停留所まで急に上がるか",
      "池袋方面と渋谷方面で乗り場が違うこと",
      "運休時にいつもの道を歩けると思い込まないこと",
    ],
  },
};

/**
 * 【2026-08-24追記（44回目改修）】任意の`id`propを追加し、`MoshiCard`へそのまま渡す。
 * slope/page.tsxのタイトル脇「もし、この坂で」リンクが、このカードをスクロール＋展開のために
 * 見つけられるようにするため（詳細はMoshiCard.tsx・slope/page.tsxのコメント参照）。
 */
export default function SlopeQuestionCard({
  mode,
  id,
}: {
  mode: SlopeQuestionMode;
  id?: string;
}) {
  const content = MODE_CONTENT[mode];
  return (
    <MoshiCard
      id={id}
      title="もし、この坂で大雪になったら"
      question={content.question}
      extraNote={content.extraNote}
      checkItems={content.checkItems}
      closingNote="雪のない日に、実際の道と公式情報を確認しておこう。"
      disclaimer="このページは安全な経路や行動を断定するものではありません。"
    />
  );
}
