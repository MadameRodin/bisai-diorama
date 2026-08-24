import Link from "next/link";
import type { CSSProperties } from "react";
import styles from "./page.module.css";

/**
 * ホーム画面（2026-08-21、トップダウン方針への全面刷新／同日、トップページ・坂を聴く引き継ぎ資料
 * 〔claude-code-handoff-top-slope〕反映で見出し・ヒーロー・地図を追記）。
 *
 * すみれさんのご指示（今回の依頼、要約）：
 * サービスの目的を「緊急時の安全な経路案内・保証」から「平時に身近な街を散歩しながら、
 * 高低差・駅や交通の構造・水の流れと治水対策・現在と将来の公共工事・過去の災害や事故・
 * 想定されている安全対策を覗き、『もし、ここで災害が起きたら』を自分や家族で確認し、
 * 考えるきっかけをつくるサービス」へ明確に再定義する。サービス名・メインコピーも刷新する。
 * 過去のサンプル画面には不要な文言・機能があるため、ページはトップダウンで作り直すが、
 * 過去に作った実装（地図・断面図・駅の階層図など）は土台として使う。
 *
 * 4つののぞき窓は、これまでの「/course/walk?theme=...」への遷移をやめ、
 * それぞれ独立したページ（/slope・/stations・/construction・/water）へのリンクにした。
 * 「開発ノート」は5つ目の主要機能にはせず、ページ下部から控えめに誘導する。
 *
 * 【追記：トップページ・坂を聴く引き継ぎ資料の反映】
 * すみれさんの仕分け（正式な指示）：
 * - タイトル・サブタイトル・キャッチコピー（h1〜「もしもを考える。」）：新しい提案をそのまま採用
 * - ハシビロコウ画像：新しい提案（ヒーロー左側の案内役）を採用。既存の下部キャラクター紹介
 *   （guideStrip）は「そのまま」の指示のため変更していない（ヒーローと下部の2箇所に登場する）
 * - 4つののぞき窓（リンクカード4枚）：既存（Claude Code側の元の案）をそのまま維持。
 *   引き継ぎ資料側のタブ切替＋1枚の地図でプレビューする案は不採用（保留）
 * - 地図：「とりあえず入れて、考えたい」とのご指示のため、4枚のカードの下に実地図を1枚、
 *   独立した区画として追加する折衷案で実装（すみれさんの承認済み）。地図とのぞき窓を連動させる
 *   （タブで選んだテーマに応じて地図上のピン・覗きポップアップが動く）かどうかは今後の検討課題。
 * - ヘッダーメニュー（SiteHeader）・キャラクター紹介（guideStrip）・開発ノート導線は「そのまま」
 * - 「体験の流れ」セクションは引き継ぎ資料・指示のいずれにも言及がなかったため、判断を保留して
 *   そのまま残している（地図セクションの下に配置）
 *
 * 【2026-08-21さらに追記】すみれさんのフィードバックに沿い、次の5点を変更した。
 * - 注意書き（noticeBox）から「クイズ・採点・恐怖をあおる演出はしません。」の一文を削除。
 * - 4つの覗き窓カードのアイコン（円窓の中のイラスト。SlopeIcon等、`HomePeepholeIcons`）を削除し、
 *   タイトル・説明文・「覗いてみる」のリンクのみのカードにした（アイコン自体のコンポーネントは
 *   `DataDisclosurePanel`と同様に削除せず、参照だけをこのページから外した）。
 * - 「備災散歩の流れ」を、矢印でつないだ折り返し可能な一覧から、5つの箱を横一列に並べる表現
 *   （幅が足りない画面では横スクロール。改行では見せない）に変更した。
 * - ガイドキャラクター紹介（guideStrip）の説明文「ハシビロコウとモグラが、地図の中で街を覗く
 *   手伝いをします。」を削除した（キャラクター画像2点はそのまま残している）。
 * - ページ末尾の「実装フェーズ0の対象範囲」の注記を削除した。
 *
 * 【2026-08-21さらに追記（同日2回目）】すみれさんのご指示「TOPページ　下部のハシビロコウと
 * モグラのアイコンの枠ごと　削除して／地図も削除して」に沿い、上で「説明文のみ削除しキャラクター
 * 画像2点は残す」としていたガイドキャラクター紹介の枠（guideStrip、画像2点を含む）自体を丸ごと
 * 削除した。あわせて、「地図：とりあえず入れて、考えたい」として追加していた実地図セクション
 * （homeMapSection、`RouteMap`）も削除した。地図と覗き窓を連動させる案自体が保留のままだったため、
 * 「とりあえず」の試験表示をいったん取り下げる判断とした。`RouteMap`・`stationLayerStructure`・
 * `NEUTRAL_MAP_LAYER_STATE`のimportはこのページで使わなくなったため削除したが、コンポーネント・
 * データ自体は他ページから引き続き使われており削除していない。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】すみれさんが東京都のオープン
 * データを踏まえて用意した4本の指示書のうち、`claudecode_user_facing_copy_and_development_story.md`
 * （利用者向け文章・開発ノート刷新の指示書）に沿い、まず文章面から着手した（すみれさんの指示：
 * 「まず文章の書き直しから」）。このページでは次の3点を変更：
 * - 注意書き（noticeBox）を、指示書5.2の「サービス説明」＋「小さな注意」の2段構成に分割した。
 *   本文（サービス説明）は通常の説明文として、注意点（緊急時の経路保証ではない旨など）は
 *   その下に控えめな小さな注記として表示するようにし、以前のような警告色の1枚の箱には
 *   もうしていない（内容自体はどちらも欠かさず残している）。
 * - 「備災散歩の流れ」を、指示書5.4の4段階（地図を覗く／「もし、ここで」を考える／実際に歩いて
 *   確かめる／公式情報で確かめ直す）に揃えた。従来あった5つ目の「家族や身近な人と考える」は
 *   指示書の4段階の列挙に含まれていなかったため、今回は削除した（家族と考える視点自体は、
 *   各ページの「もし、ここで」カードの問いかけの中に引き続き残っている）。
 * - ページ下部のリンク文言を、指示書4章のとおり「開発ノート：このサービスができるまで
 *   （制作者の気づき・困ったこと・今後の課題）」から「この地図ができるまで」に短縮した
 *   （リンク先の`/notes`ページ自体の中身の全面書き換えは別タスクで対応する）。
 */

/**
 * 【2026-08-24追記（44回目改修）】すみれさんのご指定により、4つの覗き窓・ヘッダーナビゲーション
 * （`SiteHeader.tsx`のNAV_LINKS）ともに「坂を聴く／水を学ぶ／工事を覗く／駅を観る」の順に統一した。
 * カード自体の内容（タイトル・説明文・色）は変更していない。
 */
const PEEPHOLES = [
  {
    href: "/slope",
    title: "坂を聴く",
    subtitle: "街の高さを、目と耳で感じる",
    accent: "#8a6d3b",
  },
  {
    href: "/water",
    title: "水を学ぶ",
    subtitle: "水はどこから来て、どこへ行く？",
    accent: "#2f6f95",
  },
  {
    href: "/construction",
    title: "工事を覗く",
    subtitle: "この工事は、何のため？",
    accent: "#a06211",
  },
  {
    href: "/stations",
    title: "駅を観る",
    subtitle: "駅は誰がつくり、どう守っている？",
    accent: "#93613a",
  },
] as const;

const FLOW_STEPS = [
  "地図を覗く",
  "「もし、ここで」を考える",
  "実際に歩いて確かめる",
  "公式情報で確かめ直す",
];

export default function Home() {
  return (
    <div className={styles.page}>
      <main>
        <header className={styles.hero}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/characters/shoebill.png"
            alt="黄色いヘルメットをかぶった案内役のハシビロコウ"
            className={styles.heroGuideImage}
          />
          <div className={styles.heroCopy}>
            <h1 className={styles.title}>備災散歩</h1>
            <p className={styles.serviceName}>覗ける地図めぐり</p>
            <p className={styles.tagline}>想定を知って、想定外に備える。</p>
            <p className={styles.walkLine}>街を歩いて、今を確かめ、</p>
            <p className={styles.thinkLine}>もしもを考える。</p>
          </div>
        </header>

        <p className={styles.introLead}>
          もしもの前に、いつもの街を覗いてみる。
          <br />
          坂、水、工事、駅から、街の備えを知り、実際に歩いて確かめるための地図です。
        </p>

        <p className={styles.noticeDanger} role="note">
          緊急時の経路や安全を保証するサービスではありません。
        </p>
        <p className={styles.noticeSmall}>
          最新情報は公的機関から確認してください。ログイン不要。位置情報や行動履歴は取得しません。
        </p>

        <section aria-label="4つの覗き窓">
          <h2 className="sr-only">4つの覗き窓から選ぶ</h2>
          <div className={styles.peepholeGrid}>
            {PEEPHOLES.map(({ href, title, subtitle, accent }) => (
              <Link
                key={href}
                href={href}
                className={`${styles.peephole} tap-target`}
                style={{ "--peephole-accent": accent } as CSSProperties}
              >
                <span className={styles.peepholeTitle}>{title}</span>
                <span className={styles.peepholeSubtitle}>{subtitle}</span>
                <span className={styles.peepholeCta}>
                  覗いてみる
                  <span aria-hidden="true" className={styles.peepholeArrow}>
                    →
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className={styles.flowSection} aria-label="体験の流れ">
          <h2 className={styles.flowHeading}>備災散歩の流れ</h2>
          <ol className={styles.flowList}>
            {FLOW_STEPS.map((step, i) => (
              <li key={step} className={styles.flowBox}>
                <span className={styles.flowStepNumber}>{i + 1}</span>
                <span className={styles.flowStepText}>{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <p className={styles.secondaryLinkRow}>
          <Link href="/notes" className={styles.secondaryLink}>
            この地図ができるまで
          </Link>
        </p>
      </main>
    </div>
  );
}
