import SiteFooter from "@/components/SiteFooter";
import styles from "./page.module.css";

/**
 * 「この地図ができるまで」ページ（旧「開発ノート」）。
 *
 * （中略：34回目改修までの経緯は本ログ・チーム共有サマリー参照。）
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * ページ名を「開発ノート」から「この地図ができるまで」へ変更し、構成を丸ごと物語形式に作り直した。
 *
 * 【2026-08-24追記（45回目改修：すみれさんご本人の文章への差し替え）】
 * すみれさんから届いた完成原稿（はじまり／4つの気づき／困ったこと・決めたこと／今回、実装しなかった
 * こと／これから、および「使用データ・実装方法・残課題」欄の全文）に、主画面・技術資料の開閉欄とも
 * 全面的に差し替えた。旧IMPLEMENTED/DIFFICULTIES/TRADEOFFS/DATA_METHODOLOGY/MISSING_DATA/
 * NOT_IMPLEMENTED_FOR_ACCURACY/FUTURE_NEEDS/REFERENCES（URL付き参考文献一覧）/BUS_ROUTE
 * （バスタブの停留所紹介）の各配列は、すみれさんの新しい原稿が同じ役割の内容をより簡潔な文章として
 * 含んでいるため、今回の差し替えで削除した（旧文面はgit履歴・本ログに残る）。
 * 「主な参考情報」は、当初いただいたメッセージの末尾に「ページフッダーに」という指示があったが、
 * その後「制作：MmeRodinをフッターに」という独立した指示を追加でいただいたため、フッター
 * （`SiteFooter.tsx`、全5ページ共通）に入れるのはこの「制作：MmeRodin」のクレジット表記のみとし、
 * 「主な参考情報」自体はこのページの技術資料欄内に文章として残した（フッターは全ページ共通の
 * ため、このページ固有の参考情報一覧を载せるとの誤読を避けた）。ご意図と異なる場合は差し戻しを
 * お願いしたい。
 *
 * 【2026-08-24追記（68回目改修：改訂稿への差し替え）】
 * すみれさんから届いた改訂稿に沿い、45回目改修以降に追加された「坂を聴く」の自分で道を指定する
 * 機能（49〜67回目改修）を踏まえた更新を反映した。「4つの気づき」の坂を聴く欄に、自分で道を
 * 指定して音でたどれる機能の説明を2段落目として追加。「これから」に、現在はピアノで坂を聴く
 * ところから始めており、将来多摩地域・島しょ地域へ対象を広げる場合はより標高の高い地形も表現
 * できる音の仕組みを検討する旨の段落を追加。技術資料欄では、主な使用データのOpenStreetMapの
 * 説明を「河川・池などの補助的な地理情報」から「道路・河川・池などの地理情報」に更新（道路
 * ルーティングにOSMのデータを使うようになったため）、新たに「主な実装方法」（OSRMによる道路
 * ルート生成・国土地理院標高データとの照合・音への変換）と「現在の制限事項」（ピアノ88鍵の
 * 音域による制限、道路ルートが実際に歩きたい道と異なる場合があること）の2欄を追加し、
 * 「今後の課題」に道路ルート生成・標高・音表現についても実際に歩いて確かめながら改善していく
 * 旨の一文を追加した。
 *
 * 【2026-08-24追記（69回目改修：現在の制限事項の数字を確定）】
 * 68回目改修で追加した「現在の制限事項」の文章は、公開ページに間違った仕様を書かないよう、
 * すみれさんのご指示で先に実コード（`src/hooks/useElevationAudio.ts`・`src/lib/pianoKeys.ts`・
 * `src/app/slope/page.tsx`・`src/components/CustomRoutePlayer.tsx`・
 * `src/lib/slopeRoutePlayback.ts`、すみれさんの実機ファイルと一致することも確認済み）を調べて
 * 数字を確定させてから反映した。確認した事実：(1)59〜60回目改修で「そのルート自身の最低地点
 * からの相対値」による変換はすでに廃止済みで、サンプル（徒歩・都電・バス）・自分で道を指定した
 * 道の4つとも、標高（m）をそのまま鍵盤indexとして使う絶対対応になっている。(2)88鍵は0〜87の
 * indexで扱われており（1〜88ではない）、標高0m＝index0＝A0、標高87m＝index87＝C8に対応する。
 * これらの確定事実に基づき、「現在の制限事項」の該当2段落を、具体的な数字（0m〜87m、A0〜C8）と
 * 「サンプル・自分で道を指定した道のどちらも共通」という一文を含む表現に書き直した。
 */

const INSIGHTS: { title: string; body: string[] }[] = [
  {
    title: "坂を聴く",
    body: [
      "「標高差21m」と言われても、坂の実感にはなかなかつながりません。そこで、地図、高低図、音、身近なものとの比較を重ねて、坂の高低差を感じられないか試しました。",
      "さらに、用意された坂を見るだけではなく、自分で始点・経由点・終点を指定して、いつもの道の高低差を調べ、音でたどれる機能を加えました。道路に沿ったルートの標高を調べ、標高1mの変化をピアノの鍵盤1つ分の変化として音にします。地図を目でたどるだけでなく、耳からも街の起伏に気づくことを目指しています。",
    ],
  },
  {
    title: "水を学ぶ",
    body: [
      "地図を見ると、神田川が二手に分かれている場所がありました。調べてみると、高戸橋付近から地下へ水を分ける「高田馬場分水路」でした。普段歩いている街の下にも、増えた水をためたり、分けたり、流したりする仕組みがあります。",
    ],
  },
  {
    title: "工事を覗く",
    body: [
      "道路、下水道、水道、電気、鉄道。街の工事情報は、それぞれの事業者から公開されています。ただ、「どこで工事をしているのか」から「その工事が街の何を守るのか」までを、一続きで知ることは簡単ではありませんでした。",
    ],
  },
  {
    title: "駅を観る",
    body: [
      "池袋駅には複数の鉄道会社が乗り入れています。構内図も、安全への取り組みも、それぞれの事業者が公開しています。それらを作り直すのではなく、各社の公式情報へたどり着くための入口を一つに集めることにしました。",
    ],
  },
];

const STRUGGLES: { problem: string; decision: string }[] = [
  { problem: "地下施設の正確な位置が公開されていない", decision: "分からないものは推測せず、「概念表示」と明記する" },
  { problem: "工事情報に緯度・経度がない", decision: "町丁目など公開されている情報から探し、位置精度を分けて示す" },
  { problem: "駅構内を自作すると正確さを保てない", decision: "各事業者の公式構内図へ案内する" },
  { problem: "防災情報を重ねすぎると見づらい", decision: "「坂を聴く」「水を学ぶ」「工事を覗く」「駅を観る」の4つに分ける" },
  { problem: "緊急時の安全な経路を断定できない", decision: "平時に現地と公式情報を確かめるためのサービスにする" },
];

const DATA_SOURCES = [
  "国土地理院：地図・標高",
  "国土交通省：鉄道データ・ハザードマップ",
  "東京都：河川・治水施設・工事情報",
  "鉄道事業者：駅・構内図・安全情報",
  "新宿区・豊島区・文京区：地域の防災情報",
  "OpenStreetMap：道路・河川・池などの地理情報",
];

export default function NotesPage() {
  return (
    <div className={styles.page}>
      <main>
        <header className={styles.intro}>
          <h1 className={styles.pageTitle}>この地図ができるまで</h1>
          <p className={styles.pageLead}>いつもの道で感じた「なぜ？」から、備災散歩が生まれました。</p>
        </header>

        <section className={styles.storySection} aria-label="はじまり">
          <p className={styles.storyParagraph}>
            大雪の日、坂を下るのが怖くて、手すりのある階段を選んで帰りました。
            <br />
            後日、その階段が工事中になっていました。
          </p>
          <p className={styles.storyParagraph}>
            新目白通りでは歩道が通れず、「何のための工事だろう」と思いました。大雨の後には、マンホールの
            多い道と、低い場所にある裏口のどちらが安心なのか、家族で話しました。
          </p>
          <p className={styles.storyParagraph}>
            災害について、「想定を超えた」という言葉を耳にすることがあります。一方で、私たちには
            「命を守る行動」が求められます。そのとき、自分は何を見て、どう考え、どう動けばいいのだろう。
          </p>
          <p className={styles.storyParagraph}>
            災害が起きてから答えを探すのではなく、何も起きていない日に、まず街で何が想定され、どんな
            備えがあるのかを知っておきたい。そして、いつもの街を歩き、自分の目でも確かめておきたい。
          </p>
          <p className={styles.storyParagraph}>
            <strong>想定を知って、想定外に備える。</strong>
            <br />
            そんな考えから「備災散歩」をつくり始めました。
          </p>
        </section>

        <section className={styles.section} aria-label="4つの気づき">
          <h2 className={styles.blockHeading}>4つの気づき</h2>
          <div className={styles.insightGrid}>
            {INSIGHTS.map((insight) => (
              <div key={insight.title} className={styles.insightCard}>
                <h3 className={styles.insightTitle}>{insight.title}</h3>
                {insight.body.map((paragraph, index) => (
                  <p key={index} className={styles.insightBody}>
                    {paragraph}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </section>

        <section className={styles.section} aria-label="困ったことと、決めたこと">
          <h2 className={styles.blockHeading}>困ったことと、決めたこと</h2>
          <div className={styles.struggleTableWrap}>
            <table className={styles.struggleTable}>
              <thead>
                <tr>
                  <th>困ったこと</th>
                  <th>決めたこと</th>
                </tr>
              </thead>
              <tbody>
                {STRUGGLES.map((s) => (
                  <tr key={s.problem}>
                    <td>{s.problem}</td>
                    <td>{s.decision}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.section} aria-label="今回、実装しなかったこと">
          <h2 className={styles.blockHeading}>今回、実装しなかったこと</h2>
          <p className={styles.sectionLead}>
            浸水シミュレーション、地下施設の正確な3D表示、すべての工事の位置表示、避難経路の提案は、今回の
            アプリには実装していません。正確なデータ、継続的に更新する仕組み、専門家による確認などが必要
            だからです。
          </p>
          <p className={styles.sectionLead}>
            分からないことを推測で埋めるのではなく、<strong>「分かっていること」と「まだ分からないこと」を
            分けて示す</strong>ことも、この地図では大切にしています。
          </p>
        </section>

        <section className={styles.section} aria-label="これから">
          <h2 className={styles.blockHeading}>これから</h2>
          <p className={styles.sectionLead}>
            まずは、身近な街から。
            <br />
            公開データと、実際に歩いて確かめたことを少しずつ結びながら、
            <strong>散歩するほど街の備えが見えてくる地図</strong>へ育てたいと考えています。
          </p>
          <p className={styles.sectionLead}>
            「坂を聴く」も、現在は街の坂をピアノで聴くところから始めています。将来、対象を多摩地域や
            島しょ地域へ広げる場合には、より標高の高い地形も表現できる音の仕組みを検討していきます。
          </p>
          <p className={styles.sectionLead}>
            私が困った場所や、分からなかったことが、誰かが自分の街を歩き、自分の目で確かめてみるきっかけに
            なればうれしいです。
          </p>
        </section>

        <details className={styles.techDetails}>
          <summary className={styles.techSummary}>使用データ・実装方法・残課題</summary>
          <div className={styles.techBody}>
            <p className={styles.sectionLead}>
              備災散歩では、国土地理院、国土交通省、東京都、鉄道事業者、各自治体などが公開する情報を中心に
              利用しています。
            </p>
            <p className={styles.sectionLead}>
              できるだけ一次情報を優先し、正確な位置や深さを確認できないものは、推測で補わず、概念表示と
              するか地図への表示を見送っています。
            </p>

            <section className={styles.techSection} aria-label="主な使用データ">
              <h3 className={styles.techHeading}>主な使用データ</h3>
              <ul className={styles.list}>
                {DATA_SOURCES.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>

            <section className={styles.techSection} aria-label="主な実装方法">
              <h3 className={styles.techHeading}>主な実装方法</h3>
              <p className={styles.sectionLead}>
                <strong>坂を聴く</strong>では、ユーザーが地図上で始点・経由点・終点を指定すると、
                OpenStreetMapの道路データをもとにOSRMで道路に沿ったルートを生成します。
              </p>
              <p className={styles.sectionLead}>
                生成したルートを細かくたどり、国土地理院の標高データを参照して、高低差と断面図を表示します。
              </p>
              <p className={styles.sectionLead}>
                取得した標高は音の高さにも変換し、地図上の位置と同期させながら再生します。
              </p>
            </section>

            <section className={styles.techSection} aria-label="現在の制限事項">
              <h3 className={styles.techHeading}>現在の制限事項</h3>
              <p className={styles.sectionLead}>
                「坂を聴く」の音による表現には、現在ピアノ88鍵（A0〜C8）を使用しています。標高0m〜87mを
                鍵盤にそのまま対応させる絶対的な音階（標高1mの変化＝鍵盤1つ分の変化）で、あらかじめ
                用意したサンプル（徒歩・都電・バス）と、自分で道を指定した道のどちらも共通の仕組みです。
              </p>
              <p className={styles.sectionLead}>
                そのため、ルートの最高地点・最低地点のどちらかが標高0m〜87mの範囲を外れる場合は、地図・
                断面図・標高の数値はそのまま表示されますが、音による「道をたどる」の再生は表示されません。
              </p>
              <p className={styles.sectionLead}>
                標高データそのものは音の範囲に合わせて切り捨てず、取得した値を保持します。将来、多摩地域や
                島しょ地域など、より標高の高い地域へ対象を広げる際には、シンセサイザーなどを利用した音表現
                への拡張を検討します。
              </p>
              <p className={styles.sectionLead}>
                また、道路ルートは公開されている道路データとルーティング処理をもとに生成するため、実際に
                歩きたい道と異なる経路が選ばれる場合があります。表示されたルートは、現地の道路状況や通行
                可否を保証するものではありません。
              </p>
            </section>

            <section className={styles.techSection} aria-label="今後の課題">
              <h3 className={styles.techHeading}>今後の課題</h3>
              <p className={styles.sectionLead}>
                地下施設の位置や深さ、工事の正確な位置・期間・種類など、現在公開されている情報だけでは十分に
                確認できないものがあります。より正確で、継続して更新できる地図にするためには、行政や交通
                事業者などが持つデータや、専門家との連携も必要だと考えています。
              </p>
              <p className={styles.sectionLead}>
                また、「坂を聴く」の道路ルート生成や標高・音の表現についても、実際に歩いて確かめながら
                改善していきます。
              </p>
            </section>
          </div>
        </details>

        <SiteFooter />
      </main>
    </div>
  );
}
