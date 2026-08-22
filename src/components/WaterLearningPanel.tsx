"use client";

import { useState } from "react";
import styles from "./WaterLearningPanel.module.css";

/**
 * 「水を学ぶ」の覗きパネル（water-kanda-river-sample.html を移植。2026-08-21追加）。
 *
 * 地図上の神田川ピン（RouteMap.tsxのriverEntry）を選ぶと、ページ本文内（地図の下）にインライン表示される。
 * 「流れをたどる／守るしくみを見る／水の変化を知る」の3モード切替＋モードごとに変わる概念図＋トピック
 * タイル＋詳細カードという構成はサンプルから踏襲。
 *
 * 【2026-08-21再改修】すみれさんが用意した実装引継ぎ（mizuフォルダ／claude_water_page_handoff.md）に沿い、
 * 全面的に構成を見直した。
 * - 表示場所：`MapPeepholeOverlay`（全画面モーダル）をやめ、`water/page.tsx`側でこのパネルをページ本文の
 *   一部としてそのまま描画する（引継ぎ文書 画面B「地図下に3つの切替ボタンを置く」「同じ場所のカードで
 *   切り替える」に対応）。
 * - 情報カードの構造を、引継ぎ文書「情報カードの共通構造」7項目（端的な問い／短い事実／概念図（必要な場合
 *   のみ）／出典名／更新日または確認日／対象地点・対象区間／公式リンク）に合わせて再構成した。「端的な問い」
 *   はモードごとの`question`をそのまま使う（トピックごとに新規の問いを作ると数が増えすぎ、既存の3問と
 *   重複・矛盾するおそれがあるため）。出典名・確認日・対象地点は、既存のstatus/officialUrl等サンプル内の
 *   記述からすでに分かっていた内容を項目として分けただけで、新規の事実は追加していない。確認できていない
 *   もの（inlet・sewer・historyの出典名・確認日）は、引継ぎ文書の指示どおり「公開情報では確認できません」
 *   と明記する。
 * - 「もしもへの導線」を各トピックの詳細カードの下に追加した。問いかけの文言は引継ぎ文書の例
 *   （river/waterlevelトピックで採用）を踏まえ、他トピックも同じ性質の反省的な問い（事実の断定ではなく、
 *   考えるきっかけ）として作成した。ボタンは「公式地図で確認する」の1つのみ（すみれさんの回答により
 *   「下見の問いを見る」は今回保留）。リンク先は東京都防災マップ（https://map.bosai.metro.tokyo.lg.jp/）
 *   ――15回目改修（池袋駅のもしも、この駅で）で確認済みのURLをそのまま再利用しており、新規のURL調査は
 *   していない。
 */

type ModeKey = "flow" | "protect" | "observe";

const MODES: { key: ModeKey; label: string; question: string; topics: string[] }[] = [
  { key: "flow", label: "流れをたどる", question: "雨が降ったら、この水はどこへ行く？", topics: ["river", "inlet", "sewer"] },
  { key: "protect", label: "守るしくみを見る", question: "増えた水を、街はどう受け止める？", topics: ["storage", "bank", "works"] },
  { key: "observe", label: "水の変化を知る", question: "水の変化を、どこで測っている？", topics: ["waterlevel", "rainfall", "history"] },
];

const TOPIC_LABELS: Record<string, { title: string; sub: string }> = {
  river: { title: "神田川", sub: "どこから、どこへ？" },
  inlet: { title: "道路の雨", sub: "どこへ入る？" },
  sewer: { title: "下水道", sub: "どこを通る？" },
  storage: { title: "ためる", sub: "一時的に受け止める" },
  bank: { title: "川を整える", sub: "あふれにくくする" },
  works: { title: "関係する工事", sub: "なぜ工事する？" },
  waterlevel: { title: "水位", sub: "観測地点で知る" },
  rainfall: { title: "雨量", sub: "降った量を知る" },
  history: { title: "過去の水害", sub: "その後を知る" },
};

/** 東京都防災マップ。15回目改修（池袋駅「もしも、この駅で」）で確認済みのURLをそのまま再利用。 */
const HAZARD_PORTAL_URL = "https://map.bosai.metro.tokyo.lg.jp/";
const HAZARD_PORTAL_LABEL = "東京都防災マップ";
const UNCONFIRMED = "公開情報では確認できません";

interface TopicDetail {
  kind: string;
  title: string;
  /** 短い事実 */
  body: string;
  /** 出典名。確認できていない場合はnull */
  sourceName: string | null;
  /** 更新日または確認日（YYYY-MM-DD）。確認できていない場合はnull */
  confirmedAt: string | null;
  /** 対象地点・対象区間 */
  scope: string;
  officialUrl?: string;
  officialLabel?: string;
  /** もしもへの導線：一問だけの問いかけ */
  moshiQuestion: string;
}

const DETAILS: Record<string, TopicDetail> = {
  river: {
    kind: "流れをたどる",
    title: "神田川は、どこからどこへ？",
    body: "三鷹市の井の頭池に始まり、善福寺川・妙正寺川などと合流します。水道橋付近で日本橋川を分け、台東区柳橋で隅田川へ注ぎます。",
    sourceName: "東京都建設局",
    confirmedAt: "2026-08-21",
    scope: "神田川流域（井の頭池～隅田川合流点）",
    officialUrl: "https://www.kensetsu.metro.tokyo.lg.jp/river/kankyo/ryuiki/kanda",
    officialLabel: "神田川の公式説明を開く",
    moshiQuestion: "この川が増水したら、いつもの道は？",
  },
  inlet: {
    kind: "流れをたどる",
    title: "道路に降った雨",
    body: "道路に降った雨は、雨水ますなどから地下の管路へ入ります。どの下水道へつながるかは、公開台帳で確認できた範囲だけを表示します。",
    sourceName: null,
    confirmedAt: null,
    scope: "この地域の雨水ます・取付管（個別位置は下水道台帳で要確認）",
    moshiQuestion: "大雨の日、家の前の雨水ますはどうなっている？",
  },
  sewer: {
    kind: "流れをたどる",
    title: "地下を通る水",
    body: "下水道には、汚水と雨水を同じ管で流す方式と、別々に流す方式があります。この地域の管路と流れは台帳で確認してから表示します。",
    sourceName: null,
    confirmedAt: null,
    scope: "この地域の下水道管路（合流式・分流式の別を含め要確認）",
    moshiQuestion: "下水道が満水になったら、水はどこへあふれる？",
  },
  storage: {
    kind: "守るしくみを見る",
    title: "大雨の水は、どこで調節する？",
    body: "上流側には「神田川・環状七号線地下調節池」があります。神田川・善福寺川・妙正寺川の洪水を地下トンネルへ一時的に取り込み、約54万m³を貯留します。面影橋の直下にある施設ではありません。",
    sourceName: "東京都建設局",
    confirmedAt: "2026-08-21",
    scope: "神田川・環状七号線地下調節池（杉並区大宮～中野区上高田）",
    officialUrl: "https://www.kensetsu.metro.tokyo.lg.jp/documents/d/kensetsu/000046116",
    officialLabel: "地下調節池の公式資料を開く",
    moshiQuestion: "この調節池がいっぱいになったら、次はどうなる？",
  },
  bank: {
    kind: "守るしくみを見る",
    title: "川を流れやすくする",
    body: "神田川流域では、河道の拡幅、河床の掘削、調節池の整備を組み合わせて治水対策が進められています。地図では確認できた整備区間と目的だけを表示します。",
    sourceName: "東京都建設局",
    confirmedAt: "2026-08-21",
    scope: "神田川流域の整備区間（確認できた区間のみ）",
    officialUrl: "https://www.kensetsu.metro.tokyo.lg.jp/river/seibi/kanda",
    officialLabel: "神田川流域の整備を開く",
    moshiQuestion: "整備が終わっていない区間は、今どうなっている？",
  },
  works: {
    kind: "守るしくみを見る",
    title: "これから増える調節力",
    body: "既存の地下調節池をつなぐ「環状七号線地下広域調節池」が整備中です。石神井川区間完成時には既存施設と合わせ約143万m³を貯留し、流域間で容量を融通する計画です。",
    sourceName: "東京都建設局",
    confirmedAt: "2026-08-21",
    scope: "環状七号線地下広域調節池（石神井川区間、整備中）",
    officialUrl: "https://www.kensetsu.metro.tokyo.lg.jp/documents/d/kensetsu/000047149",
    officialLabel: "広域調節池の公式資料を開く",
    moshiQuestion: "工事が終わるのはいつで、完成すると何が変わる？",
  },
  waterlevel: {
    kind: "水の変化を知る",
    title: "川の水位を測る",
    body: "水位は決められた観測地点で測られます。選んだ場所そのものの水位とは限らないため、観測所名・位置・更新時刻を一緒に確認し、地点間は推測で補いません。今の水位は、下のリンク先で確認してください（このページでは表示しません）。",
    sourceName: "東京都建設局（水防災総合情報システム）",
    confirmedAt: "2026-08-21",
    scope: "神田川流域の水位観測所（地点ごとに異なる）",
    officialUrl: "https://www.kasen-suibo.metro.tokyo.lg.jp/im/uryosuii/tsim0102g.html",
    officialLabel: "東京都の水位情報を開く",
    moshiQuestion: "近くの観測所の今の水位は、公式サイトで何メートル？",
  },
  rainfall: {
    kind: "水の変化を知る",
    title: "降った雨の量を測る",
    body: "雨量も決められた観測地点の値です。現在値を扱うときは観測所名と更新時刻を確認し、川の水位と同じ地点・時刻だと思い込まない設計にします。今の雨量も、下のリンク先で確認してください。",
    sourceName: "東京都建設局（水防災総合情報システム）",
    confirmedAt: "2026-08-21",
    scope: "東京都の雨量観測所（地点ごとに異なる）",
    officialUrl: "https://www.kasen-suibo.metro.tokyo.lg.jp/im/uryosuii/tsim0102g.html",
    officialLabel: "東京都の雨量・水位情報を開く",
    moshiQuestion: "今降っている雨は、1時間にどれくらい？",
  },
  history: {
    kind: "水の変化を知る",
    title: "過去の水害から学ぶ",
    body: "過去の浸水と、その後に造られた調節池や河川改修を時間で結びます。被害や原因は、公的資料で確認できた内容だけを表示します。",
    sourceName: null,
    confirmedAt: null,
    scope: "神田川流域（個別の被害地点・年は出典を整理中）",
    officialUrl: "https://www.kensetsu.metro.tokyo.lg.jp/river/seibi/kanda",
    officialLabel: "神田川流域の整備を開く（関連情報）",
    moshiQuestion: "この場所で、過去に浸水した記録はある？",
  },
};

export default function WaterLearningPanel() {
  const [modeKey, setModeKey] = useState<ModeKey>("flow");
  const mode = MODES.find((m) => m.key === modeKey)!;
  const [topicKey, setTopicKey] = useState<string>(mode.topics[0]);

  const handleSelectMode = (key: ModeKey) => {
    const next = MODES.find((m) => m.key === key)!;
    setModeKey(key);
    setTopicKey(next.topics[0]);
  };

  const detail = DETAILS[topicKey];

  return (
    <div className={styles.panel}>
      <div className={styles.modeControls} role="group" aria-label="水の見方を選ぶ">
        {MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            className={`${styles.modeButton} tap-target ${m.key === modeKey ? styles.modeButtonActive : ""}`}
            aria-pressed={m.key === modeKey}
            onClick={() => handleSelectMode(m.key)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className={styles.topicGrid} role="group" aria-label="トピックを選ぶ">
        {mode.topics.map((t) => (
          <button
            key={t}
            type="button"
            className={`${styles.topicButton} tap-target ${t === topicKey ? styles.topicButtonActive : ""}`}
            aria-pressed={t === topicKey}
            onClick={() => setTopicKey(t)}
          >
            <span className={styles.topicTitle}>{TOPIC_LABELS[t].title}</span>
            <span className={styles.topicSub}>{TOPIC_LABELS[t].sub}</span>
          </button>
        ))}
      </div>

      <section className={styles.detailCard} aria-live="polite">
        <span className={styles.detailKind}>{detail.kind}</span>
        {/* 1. 端的な問い（モード共通の問いをそのまま使う） */}
        <p className={styles.question}>{mode.question}</p>

        <svg className={styles.scene} viewBox="0 0 720 260" role="img" aria-labelledby="water-scene-title water-scene-desc">
          <title id="water-scene-title">面影橋周辺で水の流れと対策を学ぶ概念図</title>
          <desc id="water-scene-desc">
            道路に降った雨が雨水ますと下水道を通り神田川へ向かう流れ、貯留施設などの守る仕組み、水位観測地点を、選んだモードに応じて表示する概念図です。実際の設備位置を示す地図ではありません。
          </desc>
          <rect className={styles.sceneSky} x={0} y={0} width={720} height={260} />
          <path className={styles.sceneGround} d="M0 96 C160 78 300 106 460 92 C560 82 650 88 720 74 L720 260 L0 260 Z" />
          <path className={styles.sceneRiverHalo} d="M-20 190 C130 158 240 208 360 178 C480 150 580 196 740 162" />
          <path className={styles.sceneRiver} d="M-20 190 C130 158 240 208 360 178 C480 150 580 196 740 162" />
          <text className={styles.sceneLabel} x={520} y={150}>神田川</text>

          {modeKey === "flow" && (
            <g>
              <g className={styles.rainGroup}>
                <path d="M120 16 v18 M190 28 v18 M270 12 v18 M350 30 v18" />
              </g>
              <rect className={styles.inlet} x={215} y={82} width={34} height={13} rx={2} />
              <path className={styles.sewerPipe} d="M231 95 C244 128 268 148 320 172" />
              <circle className={styles.outfall} cx={330} cy={178} r={7} />
              <text className={styles.sceneFeatureLabel} x={232} y={78} textAnchor="middle">雨水ます</text>
              <text className={styles.sceneFeatureLabel} x={280} y={145}>下水道</text>
            </g>
          )}

          {modeKey === "protect" && (
            <g>
              <path className={styles.storageBox} d="M180 150 H280 V196 C280 210 180 210 180 196 Z" />
              <path className={styles.storedWater} d="M186 176 H274 V195 C274 204 186 204 186 195 Z" />
              <text className={styles.sceneFeatureLabel} x={230} y={222} textAnchor="middle">水を一時的にためる</text>
            </g>
          )}

          {modeKey === "observe" && (
            <g>
              <path className={styles.gaugePole} d="M540 118 V178" />
              <circle className={styles.gaugeTop} cx={540} cy={112} r={7} />
              <text className={styles.sceneFeatureLabel} x={540} y={198} textAnchor="middle">水位観測地点</text>
            </g>
          )}
        </svg>
        <p className={styles.conceptNote}>
          仕組みを考えるための概念図です。実際の施設位置・管路・観測地点ではありません。
        </p>

        {/* 2. 短い事実 */}
        <h5 className={styles.detailTitle}>{detail.title}</h5>
        <p className={styles.detailBody}>{detail.body}</p>

        {/* 4-6. 出典名／更新日または確認日／対象地点・対象区間 */}
        <dl className={styles.detailMeta}>
          <div>
            <dt>出典名</dt>
            <dd>{detail.sourceName ?? UNCONFIRMED}</dd>
          </div>
          <div>
            <dt>更新日・確認日</dt>
            <dd>{detail.confirmedAt ?? UNCONFIRMED}</dd>
          </div>
          <div className={styles.detailMetaScope}>
            <dt>対象地点・対象区間</dt>
            <dd>{detail.scope}</dd>
          </div>
        </dl>

        {/* 7. 公式リンク。確認できていない場合はリンクの代わりに明記する */}
        {detail.officialUrl ? (
          <a
            href={detail.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.officialLink} tap-target`}
          >
            {detail.officialLabel ?? "公式情報を詳しく見る"}
            <span aria-hidden="true">↗</span>
          </a>
        ) : (
          <p className={styles.unconfirmedLink}>{UNCONFIRMED}</p>
        )}
      </section>

      {/* もしもへの導線：情報カードの後に一つだけ問いかける */}
      <section className={styles.moshiCard} aria-label="もしもを考える">
        <span className={styles.moshiLabel}>もしもを考える</span>
        <p className={styles.moshiQuestion}>{detail.moshiQuestion}</p>
        <p className={styles.moshiNote}>ハザードマップと現在の情報は、公式サービスで確認します。本サービス内で安全な経路を断定しません。</p>
        <a
          href={HAZARD_PORTAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${styles.moshiLink} tap-target`}
        >
          公式地図で確認する（{HAZARD_PORTAL_LABEL}）
          <span aria-hidden="true">↗</span>
        </a>
      </section>
    </div>
  );
}
