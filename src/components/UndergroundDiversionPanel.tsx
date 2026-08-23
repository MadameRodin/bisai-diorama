"use client";

import styles from "./UndergroundDiversionPanel.module.css";

/**
 * 「地下・高田馬場分水路」パネル（2026-08-22、34回目改修で新規追加）。
 *
 * 経緯：すみれさんから、水を学ぶページに新しい視点と体験を追加してほしいという依頼と、詳細な実装
 * 指示書（`claudecode_water_routes_page_spec_v2.md`）をいただいた。指示書の中心テーマは「見えている
 * 川だけが水の道ではなく、地下にも街を守る水の道（高田馬場分水路）がある」という発見体験。
 *
 * データの確からしさについて：東京都建設局の公式資料（下記`OFFICIAL_URL`）から、高田馬場分水路の
 * 事実（位置・区間・延長・完成年度・断面構造・役割）を確認できた。一方、指示書が前提としている
 * 「地図上に地下の水の道を破線で描く」表現に必要な、分水路の経路そのもの（GeoJSONの線形データ）は、
 * 今回の調査では確認できなかった（文京区・新宿区・豊島区の公式サイトの一部ページが今回の環境からは
 * 取得できず、国土地理院・OSMの住所/経路検索APIも今回の環境からは応答が得られなかった）。指示書
 * 4.2「正確な中心線を公式GIS等で取得できていない場合」の方針（架空の座標を作らず、事実として
 * 確認できたことだけを示す）に沿い、今回は地図上に線を描かず、この詳細パネル（事実・確認できた区間の
 * 説明・公式資料へのリンク）として実装した。経路のGeoJSONまたは新堀橋・高戸橋の座標を頂ければ、
 * 次回、地図上の破線表示を追加する。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`8.3・9.4の指示に沿い、画面本文の注記
 * （mapNote）から「今回の調査では」「GeoJSON」等の開発者向けの言い回しを削除し、利用者向けの
 * 短い言い方に差し替えた。
 */

const OFFICIAL_URL = "https://www.kensetsu.metro.tokyo.lg.jp/documents/d/kensetsu/000047320";
const OFFICIAL_LABEL = "東京都建設局「高田馬場分水路」を開く";
const RELATED_URL = "https://www.kensetsu.metro.tokyo.lg.jp/river/chusho_seibi/ike";
const RELATED_LABEL = "東京都の調節池・分水路の一覧を見る";

const FACTS: { label: string; value: string }[] = [
  { label: "種類", value: "地下分水路" },
  { label: "位置", value: "豊島区高田三丁目～新宿区下落合一丁目" },
  { label: "区間", value: "高戸橋上流～新堀橋上流" },
  { label: "延長", value: "約1,460m" },
  { label: "完成", value: "昭和57年度（昭和43年度から新目白通りの築造とあわせて整備）" },
  { label: "構造", value: "矩形断面（ボックスカルバート）。新目白通り（都道8号線）の地下に全区間が配置されている" },
  { label: "管理・情報元", value: "東京都建設局" },
];

const PERSPECTIVES: { key: string; title: string; lead: string; body: string }[] = [
  {
    key: "flow",
    title: "流れ",
    lead: "どこから来て、どこへ流れる？",
    body:
      "新目白通りの地下を通り、妙正寺川と神田川本川の高水（大雨で増えた水）の一部を受け止め、高戸橋の上流で再び神田川本川へ合流します。地上の川と違い、ふだんは水が流れていない区間もあります。",
  },
  {
    key: "protect",
    title: "守る",
    lead: "大雨をどこで受け止める？",
    body:
      "建物が集まる市街地では川幅を広げることが難しいため、地下に別の水の道をつくり、大雨時の水を分けて流すことで神田川中流部の治水安全度を高めています。",
  },
  {
    key: "change",
    title: "変化",
    lead: "この分水路自体の水位・流量は？",
    body:
      "この分水路単体の水位・流量を示す公開情報は、今回の調査では確認できませんでした。神田川本川の水位・雨量は、東京都の公式サービスで確認できます（下の「もし、この川の水が増えたら」参照）。",
  },
];

export default function UndergroundDiversionPanel() {
  return (
    <section className={styles.panel} aria-label="地下・高田馬場分水路">
      <span className={styles.kind}>地下の水の道</span>
      <h3 className={styles.title}>地下・高田馬場分水路</h3>
      <p className={styles.lead}>地上からは見えない、街を守るもう一本の水の道。</p>
      <p className={styles.body}>
        川幅を広げることが難しい市街地で、大雨時の水を地下へ流すためにつくられました。新目白通りの
        地下を通り、神田川と妙正寺川の高水の一部を受けて、神田川本川へ戻します。
      </p>

      <dl className={styles.factList}>
        {FACTS.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>

      <div className={styles.perspectiveGrid}>
        {PERSPECTIVES.map((p) => (
          <div key={p.key} className={styles.perspectiveTile}>
            <p className={styles.perspectiveTitle}>{p.title}</p>
            <p className={styles.perspectiveLead}>{p.lead}</p>
            <p className={styles.perspectiveBody}>{p.body}</p>
          </div>
        ))}
      </div>

      <p className={styles.mapNote}>
        この分水路の正確な経路は、地図に示せる資料がまだ確認できていません。位置関係を知るための
        概略線は、確認でき次第追加します。上記の事実は、東京都建設局の公式資料で確認できたものです。
      </p>

      <div className={styles.linkRow}>
        <a href={OFFICIAL_URL} target="_blank" rel="noopener noreferrer" className={`${styles.officialLink} tap-target`}>
          {OFFICIAL_LABEL}
          <span aria-hidden="true">↗</span>
        </a>
        <a href={RELATED_URL} target="_blank" rel="noopener noreferrer" className={`${styles.officialLink} tap-target`}>
          {RELATED_LABEL}
          <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>
  );
}
