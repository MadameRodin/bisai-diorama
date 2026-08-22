"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Billboard, OrbitControls, Text } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import type { RawWalkingRoute } from "@/data/rawTypes";
import type { InterpolatedPoint } from "@/lib/routeGeometry";
import { projectToLocalMeters } from "@/lib/routeGeometry";
import { findTodenStopByName } from "@/data";
import { MEJIRO_SLOPE_WAYPOINTS } from "@/lib/waypoints";
import styles from "./ThreeDioramaView.module.css";

interface Props {
  route: RawWalkingRoute;
  current: InterpolatedPoint;
}

/**
 * 標高差をそのまま3Dに表示すると平坦に見えてしまうため、視覚的にわかりやすくする目的で誇張している。
 * 実際の高低差そのものではない（体験用の模式表現）。1.5〜2倍の範囲に収めている。
 */
const ELEVATION_EXAGGERATION = 1.8;
const FOV_DEG = 45;

/** 「精密な都市模型」を意識した配色（仕様書§3の指定に対応） */
const PALETTE = {
  sky: "#cfe4ee",
  ground: "#e4ddc7",
  buildings: ["#f7f5f0", "#efece3", "#e6e2d4", "#f2efe6"],
  roofs: ["#c98f6a", "#b98a72", "#8c8b86", "#a99a7c"],
  foliage: ["#7fa06a", "#8fae74", "#6f9a63"],
  trunk: "#8a6a4f",
  ao: "#2a2620",
  river: "#3f8f8a",
  bridge: "#9a958a",
  tram: "#1d5f4a",
  route: "#e07b12",
  current: "#a6440c",
  markerDot: "#4a4a4a",
};

const BUILDING_COUNT = 22;
const TREE_COUNT = 26;
/** 常に同じ配置になるように固定シードを使う（Math.random()だとSSR/CSRで表示がずれるため） */
const BUILDING_SEED = 42;
const TREE_SEED = 7;

interface Point3D {
  position: THREE.Vector3;
  label: string;
  elevationM: number;
}

interface DecorativeBuilding {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  roofColor: string;
  roofHeight: number;
  /** 建物の縁取り（接地感を出すための、地面に落とす薄い模式的な影）の半径 */
  aoRadius: number;
}

interface DecorativeTree {
  position: [number, number, number];
  trunkHeight: number;
  foliageRadius: number;
  foliageColor: string;
}

function buildPoints3D(route: RawWalkingRoute): Point3D[] {
  const refLat = route.routePoints[0].latitude;
  const refLon = route.routePoints[0].longitude;
  return route.routePoints.map((p) => {
    const { x, z } = projectToLocalMeters(p.latitude, p.longitude, refLat, refLon);
    return {
      position: new THREE.Vector3(x, p.elevationM * ELEVATION_EXAGGERATION, z),
      label: p.label,
      elevationM: p.elevationM,
    };
  });
}

/** シード付き擬似乱数生成器（mulberry32）。Math.random()を使うとSSRと初回クライアント描画で
 *  結果が食い違い、Reactのハイドレーションエラーの原因になるため、決定的な生成器を使う。 */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 街並みの雰囲気を出すための装飾用の建物ブロックを、経路の左右にランダムに配置する。
 * 各建物のY座標は、その位置に最も近い経路の高さ（curve上の高さ）に合わせているため、
 * 地形の起伏に沿って自然に並ぶ。
 *
 * ⚠️これは実在の建物の位置・形状・高さを一切表していない。あくまで「ジオラマらしい雰囲気」を
 * 出すための模式的な装飾であり、公開資料に基づくものではない（DataConfidence: schematic相当）。
 */
function buildDecorativeBuildings(curve: THREE.CatmullRomCurve3, radius: number): DecorativeBuilding[] {
  const rng = mulberry32(BUILDING_SEED);
  const buildings: DecorativeBuilding[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < BUILDING_COUNT; i += 1) {
    const t = Math.min(0.995, Math.max(0.005, rng()));
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).clone();
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 0, 1);
    tangent.normalize();
    const side = new THREE.Vector3().crossVectors(up, tangent).normalize();
    const dir = rng() < 0.5 ? -1 : 1;
    // 経路のすぐ横には置かず、少し離れた場所に配置する（経路・地点マーカーと重ならないように）
    const offset = radius * (0.09 + rng() * 0.2);
    const width = radius * (0.02 + rng() * 0.03);
    const depth = radius * (0.02 + rng() * 0.03);
    const height = radius * (0.05 + rng() * 0.14);

    const basePosition = point.clone().addScaledVector(side, dir * offset);

    buildings.push({
      position: [basePosition.x, point.y + height / 2, basePosition.z],
      size: [width, height, depth],
      color: PALETTE.buildings[Math.floor(rng() * PALETTE.buildings.length)],
      roofColor: PALETTE.roofs[Math.floor(rng() * PALETTE.roofs.length)],
      roofHeight: Math.max(width, depth) * (0.35 + rng() * 0.25),
      aoRadius: Math.max(width, depth) * 0.9,
    });
  }

  return buildings;
}

/**
 * 建物の隙間を埋める、雰囲気づけの街路樹（模式的な装飾。実在の樹木データではない）。
 * 建物と同じ考え方で、経路の左右にランダムに、地形の高さに沿って配置する。
 */
function buildDecorativeTrees(curve: THREE.CatmullRomCurve3, radius: number): DecorativeTree[] {
  const rng = mulberry32(TREE_SEED);
  const trees: DecorativeTree[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < TREE_COUNT; i += 1) {
    const t = Math.min(0.995, Math.max(0.005, rng()));
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).clone();
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 0, 1);
    tangent.normalize();
    const side = new THREE.Vector3().crossVectors(up, tangent).normalize();
    const dir = rng() < 0.5 ? -1 : 1;
    // 建物よりルートに近い側にも配置してよいが、経路そのものとは重ならない距離を確保する
    const offset = radius * (0.05 + rng() * 0.22);
    const trunkHeight = radius * (0.02 + rng() * 0.02);
    const foliageRadius = radius * (0.018 + rng() * 0.02);

    const basePosition = point.clone().addScaledVector(side, dir * offset);

    trees.push({
      position: [basePosition.x, point.y, basePosition.z],
      trunkHeight,
      foliageRadius,
      foliageColor: PALETTE.foliage[Math.floor(rng() * PALETTE.foliage.length)],
    });
  }

  return trees;
}

/**
 * 神田川・面影橋（模式）の位置・向き・長さを、既存の地点案内ゾーン（waypoints.ts）の距離範囲から求める。
 * 正確な川幅・護岸形状のデータではないため、位置関係を伝えるための模式的な板として表示するのみ。
 */
function computeRiverPlacement(curve: THREE.CatmullRomCurve3, route: RawWalkingRoute) {
  const riverZone = MEJIRO_SLOPE_WAYPOINTS.find((z) => z.id === "river")!;
  const startD = riverZone.minDistanceM + (riverZone.maxDistanceM - riverZone.minDistanceM) * 0.55;
  const endD = riverZone.minDistanceM + (riverZone.maxDistanceM - riverZone.minDistanceM) * 0.85;
  const tStart = Math.min(0.999, Math.max(0.001, startD / route.totalDistanceM));
  const tEnd = Math.min(0.999, Math.max(0.001, endD / route.totalDistanceM));
  const tMid = (tStart + tEnd) / 2;

  const center = curve.getPointAt(tMid);
  const tangent = curve.getTangentAt(tMid).clone();
  tangent.y = 0;
  if (tangent.lengthSq() < 1e-8) tangent.set(0, 0, 1);
  tangent.normalize();

  const lengthAlong = curve.getPointAt(tEnd).distanceTo(curve.getPointAt(tStart));
  const angleY = Math.atan2(tangent.x, tangent.z);

  return { center, angleY, lengthAlong };
}

/**
 * 都電荒川線 面影橋停留場付近の軌道（実データ：国土数値情報N02の駅LineString2点）を
 * ローカル座標へ投影する。水平位置は実データだが、標高は個別に測量したものではなく、
 * ルート終点付近の地表標高を流用した近似値（模式表現）である。
 */
function computeTramSegment(route: RawWalkingRoute) {
  const refLat = route.routePoints[0].latitude;
  const refLon = route.routePoints[0].longitude;
  const stop = findTodenStopByName("面影橋");
  if (!stop) return null;

  const coords = stop.originalGeometry.coordinates as [number, number][];
  if (!Array.isArray(coords) || coords.length < 2) return null;

  const lastPoint = route.routePoints[route.routePoints.length - 1];
  const trackY = lastPoint.elevationM * ELEVATION_EXAGGERATION + 0.4;

  const toVec3 = ([lon, lat]: [number, number]) => {
    const { x, z } = projectToLocalMeters(lat, lon, refLat, refLon);
    return new THREE.Vector3(x, trackY, z);
  };

  const a = toVec3(coords[0]);
  const b = toVec3(coords[coords.length - 1]);
  const midpoint = a.clone().add(b).multiplyScalar(0.5);
  const direction = b.clone().sub(a);
  const length = direction.length();

  return { midpoint, direction, length };
}

interface TerrainOptions {
  halfWidth: number;
  samples: number;
}

/**
 * 経路に沿った連続地形（帯状のリボン）を、手動でBufferGeometryとして構築する。
 * THREE.ExtrudeGeometryのextrudePath（Frenetフレーム）は、経路の向きの変化によって
 * 帯がねじれる不安定さが知られているため使わず、常に「ワールド空間の鉛直上向き」を基準にした
 * 左右オフセットで頂点を求める（左右は同じ高さ＝断面は水平、縦方向のみ標高に沿って起伏する）。
 */
const TERRAIN_COLOR_SEED = 99;

function buildTerrainGeometry(curve: THREE.CatmullRomCurve3, { halfWidth, samples }: TerrainOptions): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const rng = mulberry32(TERRAIN_COLOR_SEED);

  // 地面が単色の板に見えないよう、頂点ごとにごくわずかな明暗のばらつきを加える
  // （実際の地表を測量した色ではなく、見た目のためだけの模式的な質感表現）
  const baseColor = new THREE.Color(PALETTE.ground);

  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const center = curve.getPointAt(Math.min(1, Math.max(0, t)));
    const tangent = curve.getTangentAt(Math.min(0.999, Math.max(0.001, t))).clone();
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 0, 1);
    tangent.normalize();
    const side = new THREE.Vector3().crossVectors(up, tangent).normalize();

    const left = center.clone().addScaledVector(side, halfWidth);
    const right = center.clone().addScaledVector(side, -halfWidth);

    positions.push(left.x, left.y, left.z, right.x, right.y, right.z);

    for (let v = 0; v < 2; v += 1) {
      const shade = 0.92 + rng() * 0.16;
      const c = baseColor.clone().multiplyScalar(shade);
      colors.push(c.r, c.g, c.b);
    }

    if (i < samples) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

interface CameraRigProps {
  targetPosition: THREE.Vector3;
  offset: THREE.Vector3;
  followEnabled: boolean;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}

/**
 * 現在地を「少し後方・斜め上」から追従するカメラ制御。
 *
 * カメラ位置を毎フレーム絶対値でセットするとOrbitControlsの内部球面座標計算と競合し、
 * カクつきや操作不能につながるため、代わりに「現在地の移動量（デルタ）」だけを
 * camera.positionとcontrols.targetの両方に同じだけ加算する方式にしている。
 * これにより、ユーザーが手動回転で視点角度を変えた直後でも、その角度を保ったまま
 * 現在地の移動に追従できる。
 *
 * 追従を(再)開始した最初のフレームだけは、現在地から見て定義済みのオフセット位置へ
 * カメラを瞬間的に合わせる（スナップ）。以後は上記のデルタ移動のみを行う。
 */
function CameraRig({ targetPosition, offset, followEnabled, controlsRef }: CameraRigProps) {
  const { camera } = useThree();
  const prevTargetRef = useRef<THREE.Vector3 | null>(null);
  const wasFollowingRef = useRef(false);

  useLayoutEffect(() => {
    if (!followEnabled) {
      wasFollowingRef.current = false;
      prevTargetRef.current = null;
      return;
    }

    const controls = controlsRef.current;
    if (!controls) return;

    if (!wasFollowingRef.current) {
      camera.position.copy(targetPosition).add(offset);
      controls.target.copy(targetPosition);
      wasFollowingRef.current = true;
    } else if (prevTargetRef.current) {
      const delta = targetPosition.clone().sub(prevTargetRef.current);
      camera.position.add(delta);
      controls.target.add(delta);
    }

    controls.update();
    prevTargetRef.current = targetPosition.clone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetPosition.x, targetPosition.y, targetPosition.z, offset, followEnabled, camera, controlsRef]);

  return null;
}

/**
 * 現在地マーカーの足元で、ゆっくり呼吸するように広がる橙色のリング。
 * 静止画のように止まって見えないよう、再生が止まっている間も
 * 「ここが現在地です」と分かる小さな動きを持たせている（進捗の再生状態とは独立）。
 */
function CurrentMarkerGlow({ position, size, color }: { position: THREE.Vector3; size: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const pulse = 1 + Math.sin(clock.getElapsedTime() * 1.6) * 0.18;
    ref.current.scale.setScalar(pulse);
    const material = ref.current.material as THREE.MeshBasicMaterial;
    material.opacity = 0.32 + Math.sin(clock.getElapsedTime() * 1.6) * 0.1;
  });

  return (
    <mesh ref={ref} position={[position.x, position.y + 0.02, position.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[size * 1.4, size * 2.4, 28]} />
      <meshBasicMaterial color={color} transparent opacity={0.35} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

/**
 * コースの模型風3Dジオラマ。
 *
 * 「精密な都市模型を斜め上から眺め、その上を移動する体験」を目指し、以下で構成する：
 * - 経路の標高から作った連続した地形リボン（実データ、{@link ELEVATION_EXAGGERATION}倍に誇張）
 * - 雰囲気づけの装飾建物（模式表現、実在の建物データではない）
 * - 神田川・面影橋（模式表現、位置関係を示すのみ）
 * - 都電荒川線の軌道（水平位置は実データ、標高は近似）
 * - 現在地を後方・斜め上から追うカメラ（手動回転で一時解除、「視点を戻す」で復帰）
 *
 * カメラ距離・地形の幅・経路の太さは、経路の実際の広がり（バウンディングスフィアの半径）から
 * 相対的に計算している。固定値だと経路の距離（ルートによって数十m〜数百mと幅がある）次第で
 * 見た目のバランスが崩れるため。
 */
export default function ThreeDioramaView({ route, current }: Props) {
  const points3D = useMemo(() => buildPoints3D(route), [route]);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [followEnabled, setFollowEnabled] = useState(true);

  const refLat = route.routePoints[0].latitude;
  const refLon = route.routePoints[0].longitude;
  const { x: curX, z: curZ } = projectToLocalMeters(current.latitude, current.longitude, refLat, refLon);
  const curY = current.elevationM * ELEVATION_EXAGGERATION;
  const currentPosition = useMemo(() => new THREE.Vector3(curX, curY, curZ), [curX, curY, curZ]);

  const curve = useMemo(() => new THREE.CatmullRomCurve3(points3D.map((p) => p.position)), [points3D]);

  const {
    center,
    cameraPosition,
    near,
    far,
    minDistance,
    maxDistance,
    terrainHalfWidth,
    pathRadius,
    markerSize,
    labelSize,
    radius,
    followOffset,
  } = useMemo(() => {
    const box = new THREE.Box3().setFromPoints(points3D.map((p) => p.position));
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const boxCenter = box.getCenter(new THREE.Vector3());
    // 極端に短い経路でもカメラが近づきすぎないよう、半径に下限を設ける
    const radius = Math.max(sphere.radius, 15);

    const fovRad = (FOV_DEG * Math.PI) / 180;
    const direction = new THREE.Vector3(0.45, 0.85, 0.55).normalize();
    const distance = (radius / Math.sin(fovRad / 2)) * 1.05;
    const camPos = boxCenter.clone().addScaledVector(direction, distance);

    // 追従カメラのオフセット（進行方向の始点付近の接線から、後方・斜め上のベクトルを求める）
    const startTangent = curve.getTangentAt(0.03).clone();
    startTangent.y = 0;
    if (startTangent.lengthSq() < 1e-8) startTangent.set(0, 0, 1);
    startTangent.normalize();
    const behind = startTangent.clone().negate().multiplyScalar(radius * 0.42);
    const above = new THREE.Vector3(0, radius * 0.34, 0);
    const followOffset = behind.add(above);

    return {
      center: boxCenter,
      cameraPosition: [camPos.x, camPos.y, camPos.z] as [number, number, number],
      near: Math.max(0.1, distance - radius * 3),
      far: distance + radius * 4,
      minDistance: radius * 0.15,
      maxDistance: distance * 2.5,
      terrainHalfWidth: radius * 0.65,
      pathRadius: Math.max(1.4, radius * 0.018),
      markerSize: Math.max(2, radius * 0.028),
      labelSize: Math.max(5, radius * 0.045),
      radius,
      followOffset,
    };
  }, [points3D, curve]);

  const buildings = useMemo(() => buildDecorativeBuildings(curve, radius), [curve, radius]);
  const trees = useMemo(() => buildDecorativeTrees(curve, radius), [curve, radius]);
  const terrainGeometry = useMemo(
    () => buildTerrainGeometry(curve, { halfWidth: terrainHalfWidth, samples: 48 }),
    [curve, terrainHalfWidth]
  );
  const riverPlacement = useMemo(() => computeRiverPlacement(curve, route), [curve, route]);
  const tramSegment = useMemo(() => computeTramSegment(route), [route]);

  return (
    <div className={styles.wrapper}>
      <Canvas className={styles.canvas} camera={{ position: cameraPosition, fov: FOV_DEG, near, far }}>
        <color attach="background" args={[PALETTE.sky]} />
        <fog attach="fog" args={[PALETTE.sky, radius * 1.1, radius * 6]} />
        <ambientLight intensity={0.85} />
        <directionalLight
          position={[center.x + radius * 0.8, center.y + radius * 1.3, center.z + radius * 0.5]}
          intensity={0.95}
        />

        {/* 連続地形（実データの標高から作った帯。頂点ごとの淡い明暗は質感のための模式表現） */}
        <mesh geometry={terrainGeometry}>
          <meshStandardMaterial vertexColors side={THREE.DoubleSide} />
        </mesh>

        {/* 建物の足元の柔らかい影（模式表現。実際の日照・影の計算ではなく、接地感を出すための装飾） */}
        {buildings.map((b, i) => (
          <mesh key={`ao-${i}`} position={[b.position[0], b.position[1] - b.size[1] / 2 + 0.02, b.position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[b.aoRadius, 16]} />
            <meshBasicMaterial color={PALETTE.ao} transparent opacity={0.16} depthWrite={false} />
          </mesh>
        ))}

        {/* 徒歩ルート（実データ。視認性の高い橙色のチューブ） */}
        <mesh>
          <tubeGeometry args={[curve, 64, pathRadius, 10, false]} />
          <meshStandardMaterial color={PALETTE.route} />
        </mesh>

        {/* 神田川（模式）：正確な川幅・護岸形状ではなく、坂の下に川があるという位置関係を示す表現 */}
        <mesh
          position={[riverPlacement.center.x, riverPlacement.center.y - radius * 0.015, riverPlacement.center.z]}
          rotation={[-Math.PI / 2, 0, riverPlacement.angleY]}
        >
          <planeGeometry args={[terrainHalfWidth * 1.5, Math.max(4, riverPlacement.lengthAlong)]} />
          <meshStandardMaterial color={PALETTE.river} side={THREE.DoubleSide} />
        </mesh>
        <Billboard
          position={[riverPlacement.center.x, riverPlacement.center.y + radius * 0.05, riverPlacement.center.z]}
        >
          <Text fontSize={labelSize * 0.85} color="#2f6b66" anchorX="center" anchorY="bottom" outlineWidth={labelSize * 0.05} outlineColor="#fafaf7">
            神田川（模式）
          </Text>
        </Billboard>

        {/* 面影橋（簡略模型）：川の上を渡る橋面 */}
        <mesh
          position={[riverPlacement.center.x, riverPlacement.center.y + radius * 0.012, riverPlacement.center.z]}
          rotation={[0, riverPlacement.angleY, 0]}
        >
          <boxGeometry args={[terrainHalfWidth * 0.35, radius * 0.012, Math.max(6, riverPlacement.lengthAlong * 1.15)]} />
          <meshStandardMaterial color={PALETTE.bridge} />
        </mesh>

        {/* 都電荒川線 面影橋停留場付近の軌道（水平位置：実データ／標高：近似の模式表現） */}
        {tramSegment && (
          <>
            <mesh
              position={[tramSegment.midpoint.x, tramSegment.midpoint.y, tramSegment.midpoint.z]}
              quaternion={new THREE.Quaternion().setFromUnitVectors(
                new THREE.Vector3(0, 1, 0),
                tramSegment.direction.clone().normalize()
              )}
            >
              <cylinderGeometry args={[pathRadius * 0.6, pathRadius * 0.6, tramSegment.length, 8]} />
              <meshStandardMaterial color={PALETTE.tram} />
            </mesh>
            <Billboard position={[tramSegment.midpoint.x, tramSegment.midpoint.y + radius * 0.05, tramSegment.midpoint.z]}>
              <Text fontSize={labelSize * 0.8} color="#1d5f4a" anchorX="center" anchorY="bottom" outlineWidth={labelSize * 0.05} outlineColor="#fafaf7">
                都電荒川線（軌道位置：実データ）
              </Text>
            </Billboard>
          </>
        )}

        {/* 街並みの雰囲気を出すための装飾用の建物ブロック（実在の建物データではない、模式表現） */}
        {buildings.map((b, i) => (
          <group key={i}>
            <mesh position={b.position}>
              <boxGeometry args={b.size} />
              <meshStandardMaterial color={b.color} />
            </mesh>
            {/* 切妻屋根風の飾り（シルエットに変化をつけるための装飾。実際の屋根形状ではない） */}
            <mesh
              position={[b.position[0], b.position[1] + b.size[1] / 2 + b.roofHeight / 2, b.position[2]]}
              rotation={[0, Math.PI / 4, 0]}
            >
              <coneGeometry args={[Math.max(b.size[0], b.size[2]) * 0.72, b.roofHeight, 4]} />
              <meshStandardMaterial color={b.roofColor} />
            </mesh>
          </group>
        ))}

        {/* 街路樹（模式表現。実在の樹木データではない、雰囲気づけの装飾） */}
        {trees.map((t, i) => (
          <group key={`tree-${i}`} position={t.position}>
            <mesh position={[0, t.trunkHeight / 2, 0]}>
              <cylinderGeometry args={[t.trunkHeight * 0.08, t.trunkHeight * 0.1, t.trunkHeight, 6]} />
              <meshStandardMaterial color={PALETTE.trunk} />
            </mesh>
            <mesh position={[0, t.trunkHeight + t.foliageRadius * 0.7, 0]}>
              <coneGeometry args={[t.foliageRadius, t.foliageRadius * 2.1, 7]} />
              <meshStandardMaterial color={t.foliageColor} />
            </mesh>
          </group>
        ))}

        {/* 各地点のマーカー・ラベル（常にカメラの方を向く） */}
        {points3D.map((p) => (
          <Billboard key={p.label} position={p.position.clone().add(new THREE.Vector3(0, markerSize * 2, 0))}>
            <mesh>
              <circleGeometry args={[markerSize, 20]} />
              <meshBasicMaterial color={PALETTE.markerDot} />
            </mesh>
            <Text
              position={[0, markerSize * 2.2, 0]}
              fontSize={labelSize}
              color="#1a1a1a"
              anchorX="center"
              anchorY="bottom"
              outlineWidth={labelSize * 0.06}
              outlineColor="#fafaf7"
            >
              {p.label}
            </Text>
          </Billboard>
        ))}

        {/* 現在地マーカー（常にカメラの方を向く、地点マーカーより大きく目立つ濃い橙色）＋足元の呼吸するリング */}
        <CurrentMarkerGlow position={currentPosition} size={markerSize} color={PALETTE.current} />
        <Billboard position={[curX, curY + markerSize * 2.6, curZ]}>
          <mesh>
            <circleGeometry args={[markerSize * 1.7, 24]} />
            <meshBasicMaterial color={PALETTE.current} />
          </mesh>
        </Billboard>

        <CameraRig
          targetPosition={currentPosition}
          offset={followOffset}
          followEnabled={followEnabled}
          controlsRef={controlsRef}
        />

        <OrbitControls
          ref={controlsRef}
          maxPolarAngle={Math.PI / 2.05}
          minDistance={minDistance}
          maxDistance={maxDistance}
          onStart={() => setFollowEnabled(false)}
        />
      </Canvas>

      <button
        type="button"
        className={`${styles.resetButton} tap-target`}
        onClick={() => setFollowEnabled(true)}
      >
        視点を戻す
      </button>

      <p className={styles.followStatus} aria-live="polite">
        {followEnabled ? "現在地を追従表示中です。" : "自由に視点を動かせます（「視点を戻す」で現在地の追従に戻ります）。"}
      </p>

      <p className={styles.note}>
        体験用の模式表現：周囲の建物・街路樹・神田川・面影橋の形状は雰囲気づけの模式表現であり、実際の位置・形状・大きさを
        正確に示すものではありません。標高差は{ELEVATION_EXAGGERATION}倍に誇張して表示しています。都電荒川線の軌道は、
        水平位置は国土数値情報N02の実データですが、表示上の標高はルート終点付近の地表標高を流用した近似値です。
      </p>
    </div>
  );
}
