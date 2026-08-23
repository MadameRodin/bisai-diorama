"use client";

import HeightRuler from "./HeightRuler";
import styles from "./HeightCompareCard.module.css";

/**
 * 「◯mって、どのくらい？」カード（15回目改修で新規追加、25回目改修でイラスト方式に変更）。
 *
 * 【2026-08-22追記（29回目改修）】すみれさんから3画面（徒歩・都電・バス）を比較したフィードバックを
 * 受け、これまで徒歩ルート（高低差21.0m）専用だったこのカードを、3ルート共通の「同じ場所・同じ形式」
 * のコンポーネントに変更した（すみれさんのご指摘：「比較図は徒歩の付属機能ではなく、ページの魅力である
 * 高低差を実感する共通機能にした方がよい」）。表示する比較の中身（比較内容）はルートごとに異なって
 * よいとのご指示（「違ってよいのは、ルート、地点数、数値、音、比較内容、問いかけだけです」）を踏まえ、
 * 実測値が21m付近のルート（徒歩21.0m・バス21.0m）ではすみれさんが用意したイラストをそのまま使用し、
 * それ以外（都電19.3m）では動的な比較コンポーネントを表示していた。
 *
 * 【2026-08-22さらに追記（29回目・つづき）】都電（19.3m）を動的な都バス積み上げ比較にしていたが、
 * すみれさんから「もとの画像のガンダム19.7が19.3に近似だから、ガンダム相当の方がよかった」という
 * フィードバックを受け、いったんガンダムのみの縦棒2本の簡易グラフ（GundamCompare）に変更した。
 *
 * 【2026-08-22さらに追記（30回目改修）】上記の縦棒グラフについて、すみれさんから「これはいやだな
 * バスと徒歩で使っているSVGから、プールと山手線の車両を抜いた版がいいんだけど、できないかな？」と
 * 明確な差し戻しをいただいた。縦棒グラフ（動的に生成する簡易表現）ではなく、すみれさんが用意した
 * イラスト（height_comparison_21m.svg）と同じ絵柄・書体のSVGにしてほしい、というご要望だった。
 * height_comparison_21m.svgは手描きの一枚絵ではなく、要素ごとに分離されたテキストベースのSVG
 * （山手線・ガンダム・プールがそれぞれ独立した`<g>`/`<rect>`/`<path>`要素）だったため、山手線・
 * プールのグループを取り除き、ガンダムの図形だけを残した派生ファイル（新規
 * `height_comparison_gundam.svg`）を作成した。ガンダムの図形自体の寸法・形状は元のSVGから一切
 * 変更していない（水平位置を狭いキャンバスの中央に来るよう平行移動しただけ）。「今回の高低差」の
 * 基準線は、元のSVGと同じスケール（地面を基準に1m＝14px）で、都電の実測値19.3mに合わせて計算し
 * 直している。都電ルート専用の値（19.3m）を前提に手作業で作った静止画のため、対応する実測値の
 * 範囲を21mイラストと同じ考え方（±0.5m）で判定している。
 *
 * 表示の出し分けは次の3パターン：
 * - 実測値が21m付近（±0.5m）：すみれさんが用意したイラスト（山手線・ガンダム・プール、25回目改修）
 * - 実測値が19.3m付近（±0.5m。都電が該当）：上記の派生イラスト（ガンダムのみ、30回目改修）
 * - それ以外：動的な都バス積み上げ比較（HeightRuler、22回目改修で実装済みのものを再利用。現時点では
 *   該当するルートはないが、将来他の高低差のルートが増えた場合のフォールバック）
 *
 * カードの開閉ラベルは、すみれさんの指定フォーマット「高低差◯◯mって、どのくらい？」に統一し、
 * 初期状態は折りたたみ（すみれさんの了承：「最初は折りたたみでも構いません」）にした。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`6.5の指示どおり、開いたときの本文冒頭に
 * 「数字だけでは分かりにくい高さを、東京で見かけるものと比べました。」の一文を追加した。
 */
export default function HeightCompareCard({ compareMeters }: { compareMeters: number }) {
  const matchesIllustration = Math.abs(compareMeters - 21) < 0.5;
  const matchesGundamIllustration = Math.abs(compareMeters - 19.3) < 0.5;

  return (
    <details className={styles.details}>
      <summary className={styles.foldSummary}>
        高低差{compareMeters.toFixed(1)}mって、どのくらい？
      </summary>
      <div className={styles.body}>
        <p className={styles.bodyLead}>数字だけでは分かりにくい高さを、東京で見かけるものと比べました。</p>
        {matchesIllustration ? (
          <img
            src="/illustrations/height_comparison_21m.svg"
            alt="21mの高低差を、山手線1両（約20m）・実物大ガンダム（約19.7m）・25mプール（25m）と比較した図。山手線1両やガンダムより少し高く、25mプールより4m低い。"
            className={styles.illustration}
            width={760}
            height={620}
          />
        ) : matchesGundamIllustration ? (
          <img
            src="/illustrations/height_comparison_gundam.svg"
            alt="19.3mの高低差を、実物大ガンダム（約19.7m）と比較した図。ガンダムより少し低いだけで、ほぼ同じ高さ。"
            className={styles.illustration}
            width={420}
            height={620}
          />
        ) : (
          <HeightRuler compareMeters={compareMeters} />
        )}
      </div>
    </details>
  );
}
