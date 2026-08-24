"use client";

import { useEffect, useRef } from "react";
import { Map as MaplibreMap, Marker, NavigationControl, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { RoutePoint } from "@/types/routeBuilder";
import styles from "./CustomRouteMap.module.css";

const NS = "http://www.w3.org/2000/svg";

/** 既存の「坂を聴く」徒歩ルート（RouteMap.tsx）と同じ配色（白ケーシング＋橙色の本線） */
const ROUTE_LINE_COLOR = "#e07b12";
const ROUTE_CASING_COLOR = "#ffffff";

/** 初期表示範囲（対象地域＝新宿区・豊島区・文京区周辺。RouteMap.tsxのroute未指定時の既定値と同じ） */
const DEFAULT_BOUNDS: LngLatBoundsLike = [
  [139.7, 35.69],
  [139.74, 35.74],
];

interface Props {
  /** 現在登録済みの地点（始点・経由点・終点）。指定順のまま渡す。 */
  points: RoutePoint[];
  /** 生成済みの道路に沿ったルート座標列。未生成の場合はnull。 */
  routeCoordinates: { lat: number; lng: number }[] | null;
  /** 地図をクリック／タップしたときに呼ばれる。緯度・経度をそのまま渡す（道路へのスナップはAPI側で行う）。 */
  onMapClick: (lat: number, lng: number) => void;
  /** 地図クリックで地点を追加できる状態かどうか（ルート生成中・完了後は無効にする）。 */
  clickEnabled: boolean;
  /** 地図の読み上げ用ラベル（現在の操作段階を反映する）。 */
  ariaLabel: string;
  /**
   * 【第3段階追加】「道をたどる」再生中の現在地点マーカー。既存のRouteMap.tsxと同じ見た目
   * （白い円の縁取り＋進行方向を示す橙色の矢印）にしている。再生していない・ルート未生成の
   * 間はnullにして、マーカー自体を表示しない。
   */
  currentPosition?: { lat: number; lng: number } | null;
  /** 現在地マーカーの向き（真北0度、時計回り）。currentPositionがある場合のみ使う。 */
  bearingDeg?: number;
  /**
   * 【57回目改修】経由点の丸印マーカーをタップしたときに呼ばれる（`points`配列の中でのindex
   * を渡す）。始点・終点のマーカーには付けない（この2つは既存の「1つ戻す」「やり直す」で
   * 管理する）。地点同士の距離を制限する代わりに、道草に気づいたらその場で経由点だけを
   * 削除して直せるようにするための仕組み（すみれさんとの相談結果）。
   */
  onPointDelete?: (index: number) => void;
}

/**
 * 「坂を聴く」自分で道を指定する機能（第1段階）専用の地図。
 *
 * 既存のRouteMap.tsx（駅・河川・ハザードマップ・町丁目等、多数のレイヤーを持つ大きなコンポーネント）
 * には手を入れず、このモード専用の軽量な地図として別コンポーネントにした（既存画面を壊さない方針。
 * 実装指示書§1「現在の画面はできるだけ壊さない」）。背景タイルは既存と同じ国土地理院「地理院タイル」
 * 淡色地図を使い、見た目の一貫性を保っている。
 *
 * 鉄道路線・等高線等の重ね描画は行わず、この機能に必要な最小限（背景地図・地点マーカー・
 * 道路に沿ったルート線）だけを描く。ルート線の描画方式（地図の投影座標をSVG pathとして描く）は
 * RouteMap.tsxと同じ考え方を踏襲している（WebGLのvector lineレイヤーがすみれさんの実機で
 * 描画されない不具合が過去に確認されているため）。
 */
export default function CustomRouteMap({
  points,
  routeCoordinates,
  onMapClick,
  clickEnabled,
  ariaLabel,
  currentPosition = null,
  bearingDeg = 0,
  onPointDelete,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const svgOverlayRef = useRef<SVGSVGElement | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const routePathRef = useRef<{ casing: SVGPathElement; line: SVGPathElement } | null>(null);
  const currentMarkerRef = useRef<Marker | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const clickEnabledRef = useRef(clickEnabled);
  const onPointDeleteRef = useRef(onPointDelete);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    onPointDeleteRef.current = onPointDelete;
  }, [onPointDelete]);

  useEffect(() => {
    clickEnabledRef.current = clickEnabled;
  }, [clickEnabled]);

  // 地図本体の初期化（マウント時に1回だけ）。以後はpoints・routeCoordinatesの変更のたびに
  // 地図を作り直すのではなく、マーカー・ルート線だけを更新する（ユーザーが地図を動かしていても
  // 表示範囲が勝手にリセットされないようにするため）。
  useEffect(() => {
    if (!containerRef.current) return;

    const map = new MaplibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          "gsi-pale": {
            type: "raster",
            tiles: ["https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 18,
            attribution: "地理院タイル（淡色地図）｜国土地理院",
          },
        },
        layers: [
          { id: "background", type: "background", paint: { "background-color": "#fbf8f2" } },
          {
            id: "gsi-pale-layer",
            type: "raster",
            source: "gsi-pale",
            paint: {
              "raster-opacity": 0.6,
              "raster-saturation": -0.6,
              "raster-contrast": -0.15,
            },
          },
        ],
      },
      bounds: DEFAULT_BOUNDS,
      fitBoundsOptions: { padding: 30 },
      attributionControl: { compact: true },
      // 地理院タイルはCORSヘッダーを返さずfetch()経由だと読み込みに失敗するため、
      // <img>要素を使う読み込み経路を強制する（既存RouteMap.tsxと同じ設定）。
      refreshExpiredTiles: false,
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("click", (e) => {
      if (!clickEnabledRef.current) return;
      onMapClickRef.current(e.lngLat.lat, e.lngLat.lng);
    });

    map.on("load", () => {
      map.resize();
    });

    map.on("error", (e) => {
      const message = e.error instanceof Error ? e.error.message : String(e.error ?? "");
      if (message.includes("Could not load image") && message.includes("SVGs are not supported")) {
        return;
      }
      console.error("[CustomRouteMap] MapLibreエラー:", e.error);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = [];
      routePathRef.current = null;
      currentMarkerRef.current = null;
    };
  }, []);

  // 地点マーカー（始点=S、経由点=1〜10、終点=G）。地点が増減するたびに作り直す
  // （最大12個程度のため、都度作り直してもパフォーマンス上の問題はない）。
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    points.forEach((p, index) => {
      const el = document.createElement("div");
      let label = String(p.order);
      let variantClass = styles.pointMarkerVia;
      if (p.type === "start") {
        label = "S";
        variantClass = styles.pointMarkerStart;
      } else if (p.type === "end") {
        label = "G";
        variantClass = styles.pointMarkerEnd;
      }
      el.className = `${styles.pointMarker} ${variantClass}`;
      el.textContent = label;

      if (p.type === "via") {
        // 【57回目改修】経由点は丸印をタップすると、その地点だけを削除できる（地点同士の
        // 距離を制限する代わりの仕組み。すみれさんとの相談結果）。始点・終点は対象外
        // （既存の「1つ戻す」「やり直す」で管理する）。
        el.setAttribute("role", "button");
        el.title = "タップして経由点を削除";
        el.setAttribute("aria-label", `経由点${p.order}（タップして削除）`);
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onPointDeleteRef.current?.(index);
        });
      } else {
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", p.type === "start" ? "始点" : "終点");
      }

      const marker = new Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
      markersRef.current.push(marker);
    });
  }, [points]);

  // 道路に沿ったルート線（白ケーシング＋橙色の本線。既存の「坂を聴く」徒歩ルートと同じ配色）。
  useEffect(() => {
    const map = mapRef.current;
    const svg = svgOverlayRef.current;
    if (!map || !svg) return;

    if (routePathRef.current) {
      routePathRef.current.casing.remove();
      routePathRef.current.line.remove();
      routePathRef.current = null;
    }

    if (!routeCoordinates || routeCoordinates.length < 2) return;

    function makeLinePath(color: string, width: number) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", color);
      path.setAttribute("stroke-width", String(width));
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      return path;
    }

    const casing = makeLinePath(ROUTE_CASING_COLOR, 9);
    const line = makeLinePath(ROUTE_LINE_COLOR, 5);
    svg.appendChild(casing);
    svg.appendChild(line);
    routePathRef.current = { casing, line };

    const coordsSnapshot = routeCoordinates;

    const update = () => {
      if (!routePathRef.current) return;
      const d = coordsSnapshot
        .map((c, i) => {
          const { x, y } = map.project([c.lng, c.lat]);
          return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");
      routePathRef.current.casing.setAttribute("d", d);
      routePathRef.current.line.setAttribute("d", d);
    };

    update();
    map.on("move", update);
    map.on("resize", update);
    return () => {
      map.off("move", update);
      map.off("resize", update);
    };
  }, [routeCoordinates]);

  // 【第3段階追加】「道をたどる」再生中の現在地点マーカー。既存のRouteMap.tsxの現在地マーカー
  // （白い円の縁取り＋進行方向を示す橙色の矢印）と同じ見た目にしている。currentPositionがnull
  // （未再生・ルート未生成）の間はマーカーを作らない／消す。
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!currentPosition) {
      currentMarkerRef.current?.remove();
      currentMarkerRef.current = null;
      return;
    }

    if (!currentMarkerRef.current) {
      const arrowWrap = document.createElement("div");
      arrowWrap.setAttribute("aria-hidden", "true");
      arrowWrap.style.width = "30px";
      arrowWrap.style.height = "30px";
      arrowWrap.style.display = "flex";
      arrowWrap.style.alignItems = "center";
      arrowWrap.style.justifyContent = "center";
      arrowWrap.style.borderRadius = "50%";
      arrowWrap.style.background = "rgba(255,255,255,0.94)";
      arrowWrap.style.boxShadow = "0 2px 6px rgba(0,0,0,0.35)";

      const arrowEl = document.createElement("div");
      arrowEl.style.width = "0";
      arrowEl.style.height = "0";
      arrowEl.style.borderLeft = "7px solid transparent";
      arrowEl.style.borderRight = "7px solid transparent";
      arrowEl.style.borderBottom = "13px solid #a6440c";
      arrowWrap.appendChild(arrowEl);

      currentMarkerRef.current = new Marker({
        element: arrowWrap,
        rotationAlignment: "map",
        rotation: bearingDeg,
      })
        .setLngLat([currentPosition.lng, currentPosition.lat])
        .addTo(map);
      return;
    }

    currentMarkerRef.current.setLngLat([currentPosition.lng, currentPosition.lat]);
    currentMarkerRef.current.setRotation(bearingDeg);
  }, [currentPosition, bearingDeg]);

  // 表示範囲：地点や生成済みルートが増えるたびに、それらが収まるように地図を寄せる。
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const coords: [number, number][] = [
      ...points.map((p): [number, number] => [p.lng, p.lat]),
      ...(routeCoordinates ?? []).map((c): [number, number] => [c.lng, c.lat]),
    ];
    if (coords.length === 0) return;
    const lngs = coords.map((c) => c[0]);
    const lats = coords.map((c) => c[1]);
    const bounds: LngLatBoundsLike = [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ];
    map.fitBounds(bounds, { padding: 60, maxZoom: 18, duration: 300 });
    // points自体は毎回新しい配列になるため、件数（増減）だけを依存にする。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points.length, routeCoordinates]);

  return (
    <div className={styles.mapWrapper}>
      <div ref={containerRef} role="application" aria-label={ariaLabel} className={styles.mapContainer} />
      <svg ref={svgOverlayRef} className={styles.lineOverlay} aria-hidden="true" />
    </div>
  );
}
