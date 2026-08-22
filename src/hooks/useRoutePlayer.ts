"use client";

import { useEffect, useRef, useState } from "react";
import { interpolateAlongRoute, type InterpolatedPoint } from "@/lib/routeGeometry";
import type { RawWalkingRoute } from "@/data/rawTypes";

export type PlaybackSpeed = "slow" | "normal";

// 通常速度でルート全体を約38秒（30〜45秒の範囲内）で再生する。ゆっくり速度はその約1.6倍の時間。
const NORMAL_DURATION_S = 38;
const SLOW_DURATION_S = 60;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface RoutePlayer {
  progress: number;
  playing: boolean;
  speed: PlaybackSpeed;
  reducedMotion: boolean;
  current: InterpolatedPoint;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  seek: (progress: number) => void;
  setSpeed: (speed: PlaybackSpeed) => void;
}

/**
 * 3Dジオラマ・平面図・断面図で共有する再生状態（progress 0〜1）を管理するフック。
 *
 * 再生位置は「距離基準」で算出する：現在の速度（m/秒。ルート全長÷再生時間から算出）に
 * 経過時間を掛けて「起点からの距離」を求め、そこから progress = 距離 ÷ 全長 を計算する。
 * 配列のインデックスを一定速度で進める方式は使わない
 * （ルートの地点間隔は不均一――例：坂の途中では地点間が短く、面影橋停留場までの
 * 直線区間では長い――ため、インデックス基準だと区間ごとに見た目の速度がガタつく）。
 */
export function useRoutePlayer(route: RawWalkingRoute): RoutePlayer {
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>("normal");
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  // 再生中（かつ動きの軽減設定が無効）のときだけRAFで progress を進める
  useEffect(() => {
    if (!playing || reducedMotion) return undefined;

    const durationS = speed === "slow" ? SLOW_DURATION_S : NORMAL_DURATION_S;
    const speedMetersPerSecond = route.totalDistanceM / durationS;
    const startDistanceM = progress * route.totalDistanceM;
    let startTime: number | null = null;

    const step = (timestamp: number) => {
      if (startTime === null) startTime = timestamp;
      const elapsedS = (timestamp - startTime) / 1000;
      const distanceM = startDistanceM + elapsedS * speedMetersPerSecond;
      const next = distanceM / route.totalDistanceM;
      if (next >= 1) {
        setProgress(1);
        setPlaying(false);
        return;
      }
      setProgress(next);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
    // 再生開始（またはスピード変更）時点のprogressだけを起点にしたいため、progress自体は依存に含めない。
    // speedが依存に含まれているので、再生中に速度を切り替えると、その時点のprogressを起点に
    // 新しい速度で再開する。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, reducedMotion, speed, route.totalDistanceM]);

  const current = interpolateAlongRoute(route, progress);

  const play = () => {
    if (reducedMotion) {
      // 「動きを減らす」設定が有効な場合はアニメーションさせず、終点まで即座に移動して停止する
      setProgress(1);
      return;
    }
    setPlaying(true);
  };

  const pause = () => setPlaying(false);

  const toggle = () => {
    if (playing) {
      pause();
      return;
    }
    play();
  };

  const reset = () => {
    setPlaying(false);
    setProgress(0);
  };

  const seek = (value: number) => {
    setPlaying(false);
    setProgress(Math.min(1, Math.max(0, value)));
  };

  return {
    progress,
    playing,
    speed,
    reducedMotion,
    current,
    play,
    pause,
    toggle,
    reset,
    seek,
    setSpeed,
  };
}
