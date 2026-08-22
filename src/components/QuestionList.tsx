import styles from "./QuestionList.module.css";

/**
 * 「備災散歩の問い」共通コンポーネント。
 *
 * 各ページの問いの文面は、すみれさんの指示書（トップダウン方針§4〜§7）に記載された
 * ものをそのまま使う（Claude側で新規に問いを作らない）。
 */
export default function QuestionList({
  questions,
  heading = "備災散歩の問い",
}: {
  questions: string[];
  heading?: string;
}) {
  if (questions.length === 0) return null;
  return (
    <section className={styles.wrapper} aria-label={heading}>
      <h3 className={styles.heading}>{heading}</h3>
      <p className={styles.lead}>
        正解や避難経路を示すものではありません。歩きながら、自分や家族で考えてみましょう。
      </p>
      <ul className={styles.list}>
        {questions.map((q) => (
          <li key={q} className={styles.item}>
            {q}
          </li>
        ))}
      </ul>
    </section>
  );
}
