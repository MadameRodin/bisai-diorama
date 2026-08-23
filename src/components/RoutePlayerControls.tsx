"use client";

import type { RoutePlayer } from "@/hooks/useRoutePlayer";
import styles from "./RoutePlayerControls.module.css";

/**
 * 3画面共通の再生コントロール（道をたどる／一時停止・最初に戻る・速度切替・進捗スライダー）。
 * キーボード操作可能な標準の<button>/<input type="range">を使い、
 * 再生状態はボタンのラベル文言とaria-pressedの両方で示す。
 *
 * 【2026-08-22追記（29回目改修）】すみれさんから3画面比較のフィードバックを受け、次を変更した。
 * - ボタン文言・アイコンの整理：「街を歩く」→「音でたどる」（主役は移動に伴う連続音であることが
 *   伝わるように）、「最初に戻る」のアイコンを⟲→↺に統一、「音オン／オフ」→「連続音 オン／オフ」
 *   （「この地点の音」との役割の重なりを解消するため）。
 * 【2026-08-22さらに追記（29回目・つづき）】すみれさんのフィードバックを受け、「音でたどる」を
 * 「道をたどる」に文言変更した（徒歩・都電・バス共通）。
 * - 「この地点の音」ボタンを削除した。すみれさんのご提案「地点カードを押したときに一音鳴らせるなら、
 *   独立ボタンを削ってよい」を採用し、代わりに地点カード（PointStrip）を押したときにその地点の
 *   一音を鳴らす方式にした（呼び出し側のRouteExperienceView参照）。
 * - 「始点と終点を入れ替える」→「進む向きを入れ替える」に文言変更（アイコン⇄は維持）。
 * - 現在地点の表示を「現在地点｜地点名｜起点から◯m｜標高◯m」の共通形式に統一し、終点に到達した
 *   ときは「終点に到着しました」を追加表示するようにした（player.progressが1に達したかで判定）。
 *   あわせて、断面図の下に別枠であった現在地表示（旧.selectedLine、地点名＋標高のみで距離の表示が
 *   なかった）はこの操作部直下の表示に一本化し、重複表示をやめた（呼び出し側参照）。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`6.3が「連続音 オンは使わない。
 * 音を流すの方が結果を想像しやすい。」と明示していたため、音量トグルの表記を
 * 「連続音 オン／オフ」から「音を流す／音を止める」に変更した（挙動・aria-pressedの扱いは
 * 変更していない）。
 */
export default function RoutePlayerControls({
  player,
  soundEnabled,
  onToggleSound,
  onToggleReversed,
}: {
  player: RoutePlayer;
  /**
   * 連続音のオン・オフ切り替え（2026-08-21さらに追記、すみれさんのご指示「音も一緒に出してほしい
   * （オフにできる）」で追加。29回目改修で文言を「音オン／オフ」→「連続音 オン／オフ」に変更）。
   * soundEnabledとonToggleSoundが両方渡された場合のみ切り替えボタンを表示する。
   */
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  /**
   * 始点・終点の入れ替え（2026-08-21さらに追記・23回目改修）。渡された場合のみボタンを表示する。
   */
  onToggleReversed?: () => void;
}) {
  const arrived = player.progress >= 0.999;

  return (
    <div className={styles.wrapper}>
      <div className={styles.buttons}>
        <button
          type="button"
          className={`${styles.button} ${styles.primary} tap-target`}
          onClick={player.toggle}
          aria-pressed={player.playing}
        >
          <span aria-hidden="true">{player.playing ? "⏸" : "▶"}</span>
          <span>{player.playing ? "一時停止" : "道をたどる"}</span>
        </button>

        <button type="button" className={`${styles.button} tap-target`} onClick={player.reset}>
          <span aria-hidden="true">↺</span>
          <span>最初に戻る</span>
        </button>

        {onToggleSound && (
          <button
            type="button"
            className={`${styles.soundToggle} tap-target`}
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
          >
            <span aria-hidden="true">{soundEnabled ? "🔊" : "🔇"}</span>
            <span>{soundEnabled ? "音を止める" : "音を流す"}</span>
          </button>
        )}

        {onToggleReversed && (
          <button type="button" className={`${styles.button} tap-target`} onClick={onToggleReversed}>
            <span aria-hidden="true">⇄</span>
            <span>進む向きを入れ替える</span>
          </button>
        )}

        <div className={styles.speedToggle} role="group" aria-label="再生速度">
          <button
            type="button"
            className={`${styles.speedButton} tap-target`}
            aria-pressed={player.speed === "slow"}
            onClick={() => player.setSpeed("slow")}
          >
            ゆっくり
          </button>
          <button
            type="button"
            className={`${styles.speedButton} tap-target`}
            aria-pressed={player.speed === "normal"}
            onClick={() => player.setSpeed("normal")}
          >
            ふつう
          </button>
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={1}
        step={0.001}
        value={player.progress}
        onChange={(e) => player.seek(Number(e.target.value))}
        aria-label={`ルート上の位置。起点から約${player.current.distanceM.toFixed(0)}メートル、標高${player.current.elevationM.toFixed(1)}メートル`}
        className={styles.slider}
      />

      <p className={styles.readout}>
        <strong className={styles.readoutLabel}>現在地点　</strong>
        <span className={styles.readoutName}>{player.current.nearestLabel}</span>
        <span className={styles.readoutSep} aria-hidden="true">
          ｜
        </span>
        <span>起点から{player.current.distanceM.toFixed(0)}m</span>
        <span className={styles.readoutSep} aria-hidden="true">
          ｜
        </span>
        <span>標高{player.current.elevationM.toFixed(1)}m</span>
      </p>
      {arrived && <p className={styles.arrivedNote}>終点に到着しました</p>}

      {player.reducedMotion && (
        <p className={styles.reducedMotionNote}>
          「動きを減らす」設定が有効なため、自動再生アニメーションは行わず終点まで移動して停止します。
        </p>
      )}
    </div>
  );
}
