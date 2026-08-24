"use client";

import { useState } from "react";
import type { RawStationLayerStation, StationOperatorEntry } from "@/data/rawTypes";
import styles from "./StationOperatorExplorer.module.css";

/**
 * 「電車の顔から事業者を選ぶ」画面（StationOperatorExplorer）。2026-08-21、15回目改修で新規追加。
 *
 * 経緯（すみれさんのご依頼、要約）：池袋駅のように複数事業者が乗り入れる駅について、
 * アプリ独自の統合階層図は作らず、「池袋駅は誰がつくり、誰が守っているのか。その入口を
 * 一か所に集める」というコンセプトで、事業者の「電車の顔」を選ぶと、その事業者の公式サイトへの
 * 2種類のリンク（駅情報・安全への取り組み）を案内する画面にする。
 *
 * 表現ルール（すみれさんの指定、そのまま実装に反映）：
 * - 最初はJR東日本を選択状態にする
 * - 電車アイコンを選択すると、下の情報エリアを同じ画面内で切り替える
 * - 文字だけのボタンにせず「電車の顔」（共通形状・色帯・事業者名・路線名）で表示する
 * - 色だけに依存せず、必ず事業者名と路線名も表示する
 * - 東京メトロの電車には、丸ノ内線・有楽町線・副都心線の3色の帯を入れる
 * - 公式リンクには外部リンクアイコンを付け、新しいタブで開く
 * - 安全情報が駅専用ではなく事業者全体の情報である場合は、その旨を明記する
 * - スマートフォンでは2列、広い画面では4列（CSSのメディアクエリで対応）
 * - 各社の公式ロゴ画像は無断使用しない（共通形状の電車アイコン＋色帯＋テキストのみで表現）
 *
 * この画面は安全な経路を保証する案内図ではなく、「駅を複数事業者が構成していることを知る」
 * 「自分が使う路線を誰が管理しているか知る」「駅の構造・安全対策を公式情報で確認する」の
 * 3点を目的としている。駅構内の詳細な統合案内図はアプリ側では作らず、公式ページへ誘導する。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`7.3が指定する表示順
 * 「1.駅名 2.乗り入れる事業者と路線 3.各社の構内図・周辺地図・安全への取り組み
 * 4.駅工事・計画がある場合はその公式情報 5.もし、この駅で」に合わせ、これまでタイトル直下（駅名の
 * 次）にあった工事・整備計画の注記（constructionNotes）を、事業者情報（項目2・3）の後、
 * 「もし、この駅で」（項目5）の前に移動した。
 */

function TrainFaceIcon({ colors }: { colors: string[] }) {
  const bandWidth = 88 / colors.length;
  return (
    <svg viewBox="0 0 96 64" width="64" height="43" aria-hidden="true" focusable="false" className={styles.trainIcon}>
      <rect x="4" y="6" width="88" height="46" rx="20" fill="#f4f2ea" stroke="#3a3630" strokeWidth="2.5" />
      <circle cx="34" cy="26" r="8.5" fill="#2b2f36" />
      <circle cx="62" cy="26" r="8.5" fill="#2b2f36" />
      <circle cx="34" cy="26" r="2.6" fill="#ffd54a" />
      <circle cx="62" cy="26" r="2.6" fill="#ffd54a" />
      {colors.map((c, i) => (
        <rect
          key={i}
          x={4 + i * bandWidth}
          y="40"
          width={bandWidth}
          height="10"
          fill={c}
          stroke="#3a3630"
          strokeWidth={colors.length > 1 ? 0.75 : 0}
        />
      ))}
    </svg>
  );
}

function OperatorButton({
  operator,
  selected,
  onSelect,
}: {
  operator: StationOperatorEntry;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      data-selected={selected}
      className={`${styles.operatorButton} tap-target`}
      onClick={onSelect}
    >
      <TrainFaceIcon colors={operator.lineColors} />
      <span className={styles.operatorName}>{operator.operatorName}</span>
      <span className={styles.operatorRoutes}>{operator.routeNames.join("・")}</span>
    </button>
  );
}

function StationOperatorExplorer({ station }: { station: RawStationLayerStation }) {
  const explorer = station.operatorExplorer;
  const [selectedKey, setSelectedKey] = useState<string | undefined>(explorer?.operators[0]?.operatorKey);
  const ifHere = explorer?.ifHere;
  const [selectedScenarioIndex, setSelectedScenarioIndex] = useState(0);

  if (!explorer || explorer.operators.length === 0) {
    return null;
  }

  const selected = explorer.operators.find((op) => op.operatorKey === selectedKey) ?? explorer.operators[0];
  const selectedScenario = ifHere?.scenarios[selectedScenarioIndex];

  return (
    <div className={styles.wrapper}>
      <h4 className={styles.title}>{station.displayName}</h4>

      <p className={styles.intro}>{explorer.intro}</p>

      <div className={styles.grid} role="radiogroup" aria-label="鉄道事業者を選ぶ">
        {explorer.operators.map((op) => (
          <OperatorButton
            key={op.operatorKey}
            operator={op}
            selected={op.operatorKey === selected.operatorKey}
            onSelect={() => setSelectedKey(op.operatorKey)}
          />
        ))}
      </div>

      <div className={styles.infoPanel} aria-live="polite">
        <p className={styles.infoPanelLabel}>選んだ事業者</p>
        <h5 className={styles.infoPanelName}>{selected.operatorName}</h5>
        <p className={styles.infoPanelRoutes}>{selected.routeNames.join("・")}</p>
        <p className={styles.infoPanelDescription}>{selected.description}</p>

        <div className={styles.linkSection}>
          <p className={styles.linkSectionHeading}>{station.displayName}を確認</p>
          <a
            href={selected.stationInfoLink.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.linkButton} tap-target`}
          >
            {selected.stationInfoLink.label}
            <span aria-hidden="true" className={styles.externalIcon}>
              ↗
            </span>
            <span className="sr-only">（外部サイト・新しいタブで開きます）</span>
          </a>
        </div>

        <div className={styles.linkSection}>
          <p className={styles.linkSectionHeading}>誰が、どう守っている？</p>
          <a
            href={selected.safetyLink.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.linkButtonSecondary} tap-target`}
          >
            {selected.safetyLink.label}
            <span aria-hidden="true" className={styles.externalIcon}>
              ↗
            </span>
            <span className="sr-only">（外部サイト・新しいタブで開きます）</span>
          </a>
          {selected.safetyScopeNote && <p className={styles.scopeNote}>{selected.safetyScopeNote}</p>}
        </div>
      </div>

      <p className={styles.disclaimer}>{explorer.disclaimer}</p>

      {/*
        【2026-08-21追記（24回目改修）】9駅への展開作業で判明した点への対応。station.constructionNotes
        （levelsベースの階層図側では表示していた、駅周辺の工事・整備計画の注記）は、operatorExplorer
        使用時は早期リターンでlevelsごと描画されず、これまで表示経路がなかった。飯田橋駅・新宿駅・
        後楽園駅／春日駅など、既に確認済みの工事情報が埋もれてしまわないよう、ここに表示を追加した。
        【2026-08-22移動（35回目改修）】指示書7.3の表示順に合わせ、タイトル直下から
        事業者情報・「もし、この駅で」の間（項目4の位置）へ移動した。
      */}
      {station.constructionNotes && station.constructionNotes.length > 0 && (
        <div className={styles.constructionNotice}>
          {station.constructionNotes.map((c, i) => (
            <p key={i}>
              ⚠ {c.note}（確認日：{c.confirmedAt}。変更される場合があります）
            </p>
          ))}
        </div>
      )}

      {/*
        【2026-08-24追記（44回目改修）】id="station-ifhere-section"を付与した。stations/page.tsxの
        タイトル脇「もし、駅で、電車で」リンクが、駅選択済みのときだけ存在するこのセクションを
        document.getElementByIdで見つけてスクロールするために使う（詳細はstations/page.tsxの
        handleJumpToMoshiのコメント参照）。
      */}
      {ifHere && selectedScenario && (
        <div
          className={styles.ifHereSection}
          id="station-ifhere-section"
          aria-label="もし、この駅で"
        >
          {/*
            【2026-08-22追記（32回目改修）】共通の「もし、ここで」カードと見た目をそろえるため、
            旧「もしもの前に」の見出し上テキスト（ifHereEyebrow）は削除し、タイトル1行だけに
            した（他ページの「もし、ここで」カードと同じ構成）。
          */}
          <h5 className={styles.ifHereTitle}>もし、この駅で</h5>
          <p className={styles.ifHereIntro}>{ifHere.intro}</p>

          <div className={styles.scenarioControls} role="group" aria-label="考えるケースを選ぶ">
            {ifHere.scenarios.map((s, i) => (
              <button
                key={s.buttonLabel}
                type="button"
                className={`${styles.scenarioButton} tap-target ${
                  i === selectedScenarioIndex ? styles.scenarioButtonActive : ""
                }`}
                aria-pressed={i === selectedScenarioIndex}
                onClick={() => setSelectedScenarioIndex(i)}
              >
                {s.buttonLabel}
              </button>
            ))}
          </div>

          <div className={styles.scenarioDetail} aria-live="polite">
            <span className={styles.scenarioPlace}>{selectedScenario.place}</span>
            <h6 className={styles.scenarioTitle}>{selectedScenario.title}</h6>
            <p className={styles.scenarioBody}>{selectedScenario.body}</p>
            <p className={styles.scenarioCheck}>
              <strong>今度確認する：</strong>
              {selectedScenario.check}
            </p>
            <div className={styles.scenarioLinks}>
              <a
                href={selected.safetyLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`${styles.linkButton} tap-target`}
              >
                {selected.operatorName}の安全対策
                <span aria-hidden="true" className={styles.externalIcon}>
                  ↗
                </span>
                <span className="sr-only">（外部サイト・新しいタブで開きます）</span>
              </a>
              <a
                href={selectedScenario.publicLink}
                target="_blank"
                rel="noopener noreferrer"
                className={`${styles.linkButtonSecondary} tap-target`}
              >
                {selectedScenario.publicLabel}
                <span aria-hidden="true" className={styles.externalIcon}>
                  ↗
                </span>
                <span className="sr-only">（外部サイト・新しいタブで開きます）</span>
              </a>
            </div>
            <p className={styles.scenarioNote}>
              ここでは行動を断定しません。実際の災害時は、駅係員・鉄道事業者・自治体からの最新情報に従います。
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default StationOperatorExplorer;
