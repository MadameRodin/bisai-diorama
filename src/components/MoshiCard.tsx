"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import styles from "./MoshiCard.module.css";

/**
 * 「もし、ここで」カード（共通コンポーネント。2026-08-22、31回目改修で新規追加）。
 *
 * 経緯：すみれさんから坂・駅・工事・水の4ページを比較したフィードバックがあり、「4ページの最後に、
 * 共通デザインの『もし、ここで』カードを配置してください。内容はページごとに変えます。」という
 * ご指示を受けた。デザイン自体は、坂を聴くページの`SlopeQuestionCard`（28回目・29回目・つづき改修で
 * 磨き込んだもの。オレンジ系の枠・背景、開閉式の確認リスト、☑つきチェックリスト）をそのまま流用し、
 * このコンポーネントへ切り出した。`SlopeQuestionCard`自身もこのコンポーネントを内部で使うように
 * 変更し、見た目のソースを1つに保っている。
 *
 * 工事を覗く・水を学ぶページでは、これまでページ末尾にあった`QuestionList`（汎用の問い一覧）の
 * 内容をこのカードへ畳み込んだ（すみれさんのご指示：「工事ページ・水ページの既存チェックリスト
 * コンポーネントは、このカードに畳み込んでください」）。問いの文言自体は、既存のQuestionList用に
 * すみれさんの指示書からすでに反映済みだった内容をそのまま流用・再構成しており、新規に問いを
 * でっち上げてはいない。
 *
 * 駅を観るページだけは、選んだ駅によって内容が大きく変わる（駅ごとに実データの「もし、この駅で」
 * シナリオを持つため）ため、この定型コンポーネントではなく、下の`MoshiCardShell`だけを使った
 * 専用コンポーネント（stations/page.tsxの`StationMoshiCard`）にしている。
 *
 * 【2026-08-24追記（44回目改修）】任意の`id`propを追加した（カード外側の`<div>`にそのまま渡す）。
 * 「坂を聴く」ページのタイトル脇に追加した「もし、この坂で」リンクが、`document.getElementById`で
 * このカードを見つけてスクロール＋展開するために使う（詳細はslope/page.tsxのコメント参照）。
 * id未指定時の見た目・挙動は変更していない。
 */

export function MoshiCardShell({
  title,
  children,
  id,
}: {
  title: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <div className={styles.card} id={id}>
      <strong className={styles.title}>{title}</strong>
      {children}
    </div>
  );
}

export function MoshiCardBody({ children }: { children: ReactNode }) {
  return <p className={styles.body}>{children}</p>;
}

export function MoshiCardDisclaimer({ children }: { children: ReactNode }) {
  return <p className={styles.disclaimer}>{children}</p>;
}

export function MoshiCardCheckList({ items }: { items: string[] }) {
  return (
    <ul className={styles.checkList}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export default function MoshiCard({
  title,
  question,
  extraNote,
  checkItems,
  closingNote,
  disclaimer,
  toggleOpenLabel = "確認することを見る",
  toggleCloseLabel = "閉じる",
  id,
}: {
  title: string;
  question: string;
  extraNote?: string;
  checkItems: string[];
  closingNote: string;
  disclaimer: string;
  toggleOpenLabel?: string;
  toggleCloseLabel?: string;
  id?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <MoshiCardShell title={title} id={id}>
      <MoshiCardBody>{question}</MoshiCardBody>
      {extraNote && <MoshiCardBody>{extraNote}</MoshiCardBody>}
      <button
        type="button"
        className={`${styles.button} tap-target`}
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        {expanded ? toggleCloseLabel : toggleOpenLabel}
      </button>
      {expanded && (
        <div className={styles.expanded}>
          <MoshiCardCheckList items={checkItems} />
          <MoshiCardBody>{closingNote}</MoshiCardBody>
          <MoshiCardDisclaimer>{disclaimer}</MoshiCardDisclaimer>
        </div>
      )}
    </MoshiCardShell>
  );
}
