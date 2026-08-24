"use client";

import { useCallback, useRef } from "react";

/**
 * 「坂を聴く」の音表現（ElevationAudio）。2026-08-21、トップページ・坂を聴く引き継ぎ資料
 * （claude-code-handoff-top-slope）反映で新規作成。
 *
 * 引き継ぎ資料の音の扱い（そのまま踏襲）：
 * - 地上はピアノ風のドレミ音階を使用する（標高を連続周波数へ単純変換せず、聞き取りやすい音階へ量子化）
 * - 自動再生とは別に、現在地点の音を一音だけ確認できるようにする
 * - 音声はユーザー操作後に開始する（AudioContextの生成・resumeをボタン押下時まで遅らせる）
 * - 音を出せない環境（AudioContext非対応、無音端末等）でも、地図・断面図・数値だけで理解できるようにする
 *   → 呼び出し側はこのフックの戻り値だけに依存させず、音が鳴らせなくても表示は成立する構成にする
 *
 * 同期方針：サンプルHTMLは自前のrequestAnimationFrameループの中で音を鳴らしていたが、
 * このアプリでは「坂を聴く」の自動再生そのものを既存の`useRoutePlayer`（距離ベースの進行管理）が
 * 担っているため、音はそのループを新設せず、`useRoutePlayer`が更新する`progress`の変化を
 * 呼び出し側（SlopePage）で監視し、進行値に応じてこのフックの`playToneForElevation`を呼ぶだけに
 * とどめる（「平面図・断面図の同期はすみれさんの元のプログラムが優れている」というご指摘のとおり、
 * 進行の単一の発生源はuseRoutePlayerのまま変えない）。
 *
 * 【2026-08-21追記】すみれさんのフィードバック「音はピアノの鍵盤が88だったら　88メートルから
 * 0メートルまで表現できる」に沿い、音階の決め方を「標高幅0〜1へ正規化してから8音の長音階へ
 * 量子化する」方式から、「起点からの標高差（メートル）を、そのまま半音（セミトーン）の数として
 * 使う」方式へ変更した（1メートル＝1半音、最大88半音＝ピアノの鍵盤の総数までにクランプ）。
 * 呼び出し側（SlopePage）の音を鳴らすタイミングの回数（NOTE_COUNT）も、あわせて増やしている。
 *
 * 【2026-08-24追記（59回目改修：絶対標高への統一）】すみれさんのご指示により、「そのルート自身の
 * 最低地点からの相対値」で鍵盤を決める方式（`elevationM - minElevationM`）を廃止し、標高そのもの
 * （メートル）を鍵盤indexとしてそのまま使う絶対対応に変更した（「同じ標高なら、東京のどの場所でも
 * 同じ音が鳴る」ことを優先する方針）。既存の徒歩・都電・バス3サンプルも含め、すべての呼び出し元で
 * 音の高さが変わることをすみれさんに確認済み。
 *
 * あわせて、基準周波数も中央ハ（C4・261.63Hz）から、実際の88鍵ピアノの最低鍵A0（27.5Hz）に
 * 変更した。標高0m＝鍵盤index 0＝A0、そこから標高1mごとに1半音・1鍵ずつ上げ、標高87m＝
 * index 87＝C8（88鍵ピアノの最高鍵）に達する（27.5Hz × 2^(87/12) ≒ 4186Hz ≒ C8の実際の周波数と
 * 一致する）。これにより、鍵盤indexは「ルートごとの相対的な半音数」ではなく「実在する88鍵ピアノの
 * 鍵盤位置」に対応するようになった。
 */

const MAX_KEY_INDEX = 87; // 88鍵ピアノの鍵盤index（0〜87）。標高87m＝index 87＝最高鍵C8
const BASE_FREQUENCY_HZ = 27.5; // 88鍵ピアノの最低鍵A0。標高0m＝鍵盤index 0のときの音の高さ

export interface ElevationAudio {
  /**
   * 標高（m）を、そのまま88鍵ピアノの鍵盤indexとして鳴らす絶対対応（1m＝1鍵、標高0m＝A0・
   * 標高87m＝C8）。ルートごとの相対変換は行わない（59回目改修で廃止）。
   */
  playToneForElevation: (elevationM: number) => void;
  /** 音を出せる環境かどうか（Web Audio APIの有無のみを見る簡易判定。実際に鳴るかは端末のミュート状態等に依存するため断定はしない） */
  isSupported: () => boolean;
}

export function useElevationAudio(): ElevationAudio {
  const audioContextRef = useRef<AudioContext | null>(null);

  const isSupported = useCallback(() => {
    if (typeof window === "undefined") return false;
    return Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextClass();
    }
    if (audioContextRef.current.state === "suspended") {
      // ユーザー操作（ボタン押下）由来の呼び出しでのみresumeする前提（自動再生はしない）
      void audioContextRef.current.resume();
    }
    return audioContextRef.current;
  }, []);

  const playToneForElevation = useCallback(
    (elevationM: number) => {
      const ctx = ensureAudioContext();
      if (!ctx) return;

      // 標高（メートル）を、そのまま88鍵ピアノの鍵盤indexとして使う絶対対応（1メートル＝1鍵、
      // 0〜87にクランプ。呼び出し側は再生可否の判定〔isSlopeRoutePlayable等〕で事前に
      // 0〜87mの範囲内であることを確認している前提だが、念のためここでもクランプしておく）。
      const keyIndex = Math.max(0, Math.min(MAX_KEY_INDEX, Math.round(elevationM)));
      const frequency = BASE_FREQUENCY_HZ * Math.pow(2, keyIndex / 12);

      const start = ctx.currentTime;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.28);
    },
    [ensureAudioContext]
  );

  return { playToneForElevation, isSupported };
}
