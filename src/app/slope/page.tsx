"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { MouseEvent } from "react";
import RouteMap from "@/components/RouteMap";
import ElevationProfile from "@/components/ElevationProfile";
import RoutePlayerControls from "@/components/RoutePlayerControls";
import HeightCompareCard from "@/components/HeightCompareCard";
import SlopeQuestionCard, { type SlopeQuestionMode } from "@/components/SlopeQuestionCard";
import SiteFooter from "@/components/SiteFooter";
import HowToGuide from "@/components/HowToGuide";
import CustomRouteBuilder from "@/components/CustomRouteBuilder";
import { useRoutePlayer } from "@/hooks/useRoutePlayer";
import { useElevationAudio } from "@/hooks/useElevationAudio";
import { currentBearing, reverseRoute } from "@/lib/routeGeometry";
import { isElevationKeyPlayable, MAX_PLAYABLE_ELEVATION_KEY } from "@/lib/pianoKeys";
import {
  mejiroSlopeRoute,
  todenWasedaToKishibojinmaeRoute,
  busIke86ToIkebukuroRoute,
  busIke86ToTakadanobabaRoute,
} from "@/data";
import { NEUTRAL_MAP_LAYER_STATE } from "@/components/MapLayerToggle";
import type { LineModeKey } from "@/components/LineModeToggle";
import type { RawWalkingRoute } from "@/data/rawTypes";
import styles from "./page.module.css";

/**
 * 「坂を聴く」ページ（トップダウン方針§4）。
 *
 * 【2026-08-21追記】トップページ・坂を聴く引き継ぎ資料（claude-code-handoff-top-slope）反映。
 * すみれさんとの合意事項：
 * - レイアウトデザイン（徒歩／都電のタブ切替、断面図の隣にコンパクトな高さ物差し、地点ボタンの列、
 *   「もし、ここで大雪が降ったら」1問への一本化）は引き継ぎ資料の新しい提案を採用
 * - 平面図・断面図・数値表示の同期の駆動源（`useRoutePlayer`の距離ベースの進行管理、
 *   `interpolateAlongRoute`）はそのまま維持（サンプルの自前ループより優れているとのご指摘）
 * - 断面図の中身は、情報量の多い既存の`CrossSectionDiorama`ではなく、引き継ぎ資料に近い
 *   シンプルな折れ線チャート（`ElevationProfile`。これまで未使用だった既存コンポーネント）を採用
 * - 音表現（ElevationAudio）は新規に作成。鳴らすタイミングは新設のRAFループではなく、
 *   既存の`useRoutePlayer`が更新する`progress`の変化を監視して決める
 * - 始点・終点の入れ替えは新規ロジック（`reverseRoute`、実測地点はそのまま並び替えのみ）
 * - 都電サンプルは停留場・カーブ・坂の標高が未取得のため、引き続き「データ取得後に追加」の案内のみ
 * - ページ末尾の汎用質問一覧（QuestionList）は削除し、「もし、ここで大雪が降ったら」の1問カードに一本化
 *
 * 【2026-08-21さらに追記】すみれさんのフィードバックに沿い、「基本機能の実装状況」チェックリスト・
 * 地下を含む詳しい断面図（CrossSectionDiorama）＋神田川・面影橋の地点案内カード（WaypointCard）・
 * 「データと表現について」パネル（DataDisclosurePanel）の3箇所をこのページから削除し、地図・高さ比較・
 * 断面グラフ・音表現に体験を絞った。削除した内容の要点は開発ノート（`/notes`）に転記済み。断面図が
 * 説明していた模式表現の注記（副都心線・地下インフラの位置づけ等）自体は、`DataDisclosurePanel`から
 * 削除しておらず、引き続き「駅を観る」「水を学ぶ」ページで参照できる。あわせて、地図に重ねる過去の
 * リソース（新宿・豊島・文京限定の標高の色分け・河川・都電荒川線／副都心線）を配線した
 * （`mapLayers`にhydrologyを追加、`showRailLines`をtrueに変更）。バス路線・出入口座標の調査は
 * 引き続き未着手（バス路線は開発ノートに追加候補ルートとして掲載済み）。
 *
 * 【2026-08-21さらに追記（同日3回目）】すみれさんのご指示「坂道の街を歩くとき　高低図と平面図が
 * 同期して動いてほしい／その時に　音も一緒に出してほしい（オフにできる）」に対応。
 * - 同期について：地図（RouteMapのcurrentPosition）と断面図（ElevationProfileのcurrent）は、
 *   もともと同じ`useRoutePlayer`の`player.current`（distance基準でrequestAnimationFrameが更新する
 *   単一の進行値）から導出しており、実装上は既に同じ発生源で同期して動いていた。ただ、それが
 *   画面上で伝わるように、断面図のすぐ上に「地図の現在地マーカーと同じ位置を指して動く」という
 *   説明文を追加した（syncNoteの追加。新しい同期ロジック自体は追加していない＝発生源は1つのまま）。
 * - 音について：自動再生中に音を鳴らす仕組み自体は既にあったが、オン・オフを切り替えるボタンが
 *   なかったため、新規に「音オン／オフ」トグルボタンを追加した（既定値はオン＝これまでの挙動を
 *   維持）。オフのときは自動再生中の音も、「この地点の音」プレビューボタンも鳴らさない
 *   （プレビューボタン自体もオフ中はdisabledにし、押しても無音であることが分かるようにした）。
 *
 * 【2026-08-21さらに追記（同日4回目）】すみれさんの追加フィードバックに対応。
 * - 見出しまわり：「備災散歩の覗き窓」の目印文と「確認中」バッジを削除し、タイトル「坂を聴く」を
 *   単独で大きく・太く表示するよう変更（strong emphasis）。導入文も「坂の多い東京。〜坂のある生活の
 *   安全を考えるきっかけをつくります。」に差し替えた。
 * - サンプルルート切替：これまでaria-labelのみだった「サンプルルート」の見出しを画面上にも表示し、
 *   徒歩・都電に加えて「バス」タブを新規追加した（`BusView`。停留所名は判明しているが座標・標高
 *   データが未取得のため、`/notes`ページの「バス追加候補」セクションと同じ文言で「データ取得後に
 *   追加します」と案内するのみで、架空の座標・ルート線は作っていない）。
 * - 断面図の現在地マーカー：`ElevationProfile.tsx`側で、橙色で薄く見えづらかった点を赤・小さめの
 *   円に変更（詳細は同コンポーネントのコメント参照）。
 * - 音を鳴らす頻度・音階：`NOTE_COUNT`を28→60に増やし（すみれさんの例「586mの距離で60回」に
 *   合わせた）、`useElevationAudio.ts`側の音階の決め方も、8音の長音階への量子化から「起点からの
 *   標高差（メートル）をそのまま半音の数として使う」方式に変更した（詳細は同フックのコメント参照）。
 *
 * 【2026-08-21さらに追記（同日5回目）】すみれさんのフィードバック「まだ音階わかりにくいね
 * 水平距離５メートル単位で高度の音符をならしてみたらどうかな」に対応。ルート全体を固定の
 * 音数（NOTE_COUNT）で等分する方式は、ルートの総距離によって1回あたりの間隔がまちまちになり、
 * 「何メートル進んだら音が変わるか」の感覚がつかみにくかった。そこで、進行割合（progress）ではなく
 * `player.current.distanceM`（起点からの実際の水平距離）を直接見て、`NOTE_DISTANCE_M`（5m）ごとに
 * 1回鳴らす方式に変更した。ルートが変わっても「5m進むごとに音が変わる」という感覚が一定になる。
 *
 * 【2026-08-21さらに追記（26回目改修）】すみれさんから、都電荒川線・早稲田〜鬼子母神前間の
 * 地表標高データ（`toden_surface_elevations.json`。座標：Google Maps手動確認、標高：国土地理院
 * 標高取得プログラム）の提供を受け、これまで「路線図のみ・高低差や音は未対応」だった都電サンプルを、
 * 徒歩ルートと同じ体験（地図・断面図・音・地点ボタン）に拡張した。共通ロジックは
 * `RouteExperienceView`に切り出し、`WalkView`・`TramView`はそれぞれのルートデータ・表示ラベルを
 * 渡すだけの薄いラッパーにした。「◯mって、どのくらい？」比較カード（HeightCompareCard）は、
 * すみれさんが用意した21m専用のイラストをそのまま使う実装（25回目改修）のため、高低差が異なる
 * 都電ルート（約19.3m）では表示しない（誤った数値のイラストを見せないための判断）。
 *
 * 【2026-08-21さらに追記（27回目改修）】すみれさんから都営バス池86系統（高田馬場二丁目⇄池袋駅東口）の
 * 地表標高データ（`bus_ike86_surface_elevations.json`）の提供を受け（本文でのご指示はなかったが、
 * 都電と同じデータ形式・出典方法で提供いただいたこと、「バス」タブが既にこのデータを待つ
 * プレースホルダーだったことから、同じ拡張が意図と判断した）、「データ取得後に追加します」の
 * 案内のみだったバスサンプルも地図・断面図・音・地点ボタンの体験に拡張した。都電と異なり、
 * バスは往復（池袋駅東口方面／渋谷駅東口方面）で元データの座標自体が別（道路の反対側に停留所が
 * あるため）なので、reverseRouteによる機械的な逆順ではなく、2つの実データセットをBusView自身の
 * 状態で切り替える方式にした（詳細はBusViewのコメント参照）。
 *
 * 【2026-08-22追記（28回目改修）】すみれさんから、「もし、この坂で大雪になったら」カード
 * （SlopeQuestionCard）の文面を、移動手段（徒歩・都電・バス）ごとに変える詳細なご指定があった。
 * 見出し・締めの文・注意書きは3手段共通、問い（バスのみ補足の一文つき）・確認事項4項目は手段ごとに
 * 異なる内容にした。`RouteExperienceView`に新規の`questionMode`propを追加し、WalkView/TramView/
 * BusViewからそれぞれ"walk"/"tram"/"bus"を渡すことで、`SlopeQuestionCard`側で文面を出し分けている
 * （内容そのものはすみれさんが指定した文面をそのまま使用）。あわせて、ページ見出し下の導入文も
 * すみれさんの新しい文面に差し替えた。
 *
 * 【2026-08-22追記（29回目改修）】すみれさんから、徒歩・都電・バスの3画面を比較したうえでの
 * 詳細なフィードバックがあり、次の不揃いを修正した。
 * - 「◯mって、どのくらい？」比較カード（HeightCompareCard）を、徒歩専用（`showHeightCompareCard`
 *   propで出し分け）から3ルート共通のコンポーネントに変更した。propごと削除し、常に表示する。
 *   カード内部の表示内容（21m専用イラスト／動的な都バス積み上げ比較）は、実測値が21m付近かどうかで
 *   HeightCompareCard自身が判断する（詳細は同コンポーネントのコメント参照）。
 * - 地点カード（PointStrip）を押した際に、これまでの「その地点までシークするだけ」から「シーク
 *   した上でその地点の一音を鳴らす」に変更した。これに伴い、操作エリアの「この地点の音」ボタンは
 *   削除した（すみれさんのご提案採用）。
 * - 断面図の下にあった現在地表示（旧`.selectedLine`。地点名と標高のみで、起点からの距離が
 *   含まれていなかった）は削除し、操作エリア（RoutePlayerControls）直下の現在地点表示
 *   （「現在地点｜地点名｜起点から◯m｜標高◯m」の共通形式、終点到達時は「終点に到着しました」を
 *   追加表示）に一本化した。
 * - `PointStrip`のカード幅・高さを固定し、地点数によってカードの見た目の大きさが変わらないように
 *   した（画面に収まらない分は横スクロール）。起点・終点のカードだけ枠を太く・橙色にした。
 * - 操作エリアのボタン文言・アイコンを整理した（詳細はRoutePlayerControls.tsxのコメント参照）。
 * - 断面図（ElevationProfile）に軸ラベル「標高(m)」「起点からの距離(m)」を追記した。
 *
 * 【2026-08-22追記（35回目改修：全ページ文章の利用者向け書き直し）】
 * `claudecode_user_facing_copy_and_development_story.md`の指示に沿い、次を変更した。
 * - 導入文（pageLead）を指示書6.1の文面に差し替えた。
 * - 主操作（サンプルルート切替・地図）の直前に、指示書6.2の「どう楽しむ？」開閉ガイド
 *   （`HowToGuide`、35回目改修で新規追加した4ページ共通部品）を追加した。
 * - 地図と断面図の同期説明（syncNote）を、指示書6.4の短い文面に差し替えた。
 * - 連続再生の音量トグルの表記を「連続音 オン／オフ」から、指示書6.3が明示的に指定した
 *   「音を流す／音を止める」に変更した（詳細はRoutePlayerControls.tsxのコメント参照）。
 *
 * 【2026-08-24追記（44回目改修）】すみれさんから見た目に関する4件のご依頼があった。
 * - 「どう楽しむ？」（HowToGuide）を、主操作の直前（ページ上部）から、サンプル体験
 *   （SlopeExperience）の直後・ページ下部へ移動した。
 * - 地図の下にあった「標高を確認する地点」の横並びカード（PointStrip、起点・中間地点・終点の
 *   最大6枚）を削除した。あわせて、カードを押すとその地点までシークしつつ一音鳴らしていた
 *   `handleSelectPoint`（RouteExperienceView内）も、呼び出し元がなくなったため削除した。
 * - ページタイトル「坂を聴く」と同じ高さに、オレンジ色・下線付き・太字のリンク「もし、この坂で」を
 *   新設した。押すと、現在表示中の「もし、この坂で大雪になったら」カード（MoshiCard、
 *   id="slope-moshi-card"）を開いた状態にして画面内へスクロールする（`handleJumpToMoshi`）。
 *   MoshiCard自身の開閉状態は内部のReact stateのままのため、外から強制的に開くために、
 *   カード内の開閉ボタン（DOM上は1つだけ）を`button.click()`で押す方式にした（他の3ページの
 *   MoshiCardの見た目・挙動には影響しない）。展開直後は高さがまだ反映されていないため、
 *   2フレーム分`requestAnimationFrame`で待ってからスクロールし、展開後の全体が画面下に
 *   きちんと収まるようにしている。
 *
 * 【2026-08-24追記（自分で道を指定・第1段階）】ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第1段階 実装指示書 自分で道を指定して、道路に沿ったルートを地図上に表示する」に
 * 沿い、既存の「サンプルルート」切替の上に「サンプル／自分で道を指定」の切替を新設した
 * （`SlopeExperience`内の`experienceMode`）。初期表示はこれまでどおり「サンプル」で、既存の
 * サンプルルート表示・再生機能・断面図・音・「もし、この坂で」カード等はいずれも変更していない。
 * 「自分で道を指定」を選んだときだけ、新規コンポーネント`CustomRouteBuilder`（地図上で始点・
 * 経由点（最大10か所）・終点を指定すると、指定順を必ず通る徒歩ルートを道路に沿って表示する。
 * 標高取得・音階化・再生等は指示書§15により第2段階以降）を表示する。既存の大きな地図コンポーネント
 * （RouteMap.tsx）には手を入れず、このモード専用の軽量な地図（CustomRouteMap.tsx）を新設して
 * 実装した（既存画面を壊さない方針）。
 *
 * 【2026-08-24追記（60回目改修：絶対標高への統一）】すみれさんのご指示により、徒歩・都電・バスの
 * 3サンプルも、自分で道を指定した道と同じ「標高そのものを鍵盤indexとして使う絶対対応」
 * （`src/lib/pianoKeys.ts`参照）へ統一した。以前の「そのルート自身の最低地点からの相対値
 * （`elevationM - stats.minM`）」による変換は廃止し、既存3サンプルの音の高さが変わることは
 * すみれさんに確認済み。あわせて、各ルートの最高地点・最低地点をそれぞれ鍵盤indexに丸めたとき、
 * どちらも0〜87に収まらない場合は「道をたどる」を表示せず、自分で道を指定した道と同じ注記
 * （`.playbackLimitNote`）を表示する（地図・断面図・数値はそのまま表示する）。
 */

/** 「もし、この坂で大雪になったら」カード（MoshiCard）のスクロール先id。徒歩・都電・バスの
 * いずれのタブでも、表示中のRouteExperienceViewが同じidを使う（同時に1つしか描画されないため
 * 衝突しない）。 */
const SLOPE_MOSHI_CARD_ID = "slope-moshi-card";

/**
 * タイトル脇の「もし、この坂で」リンクのクリックハンドラ（44回目改修で新規追加）。
 * MoshiCardの開閉状態は内部のReact stateで管理されており、外部からpropで強制する仕組みは
 * 他の3ページ（駅・工事・水）のMoshiCardには影響を与えたくないため追加していない。代わりに、
 * カード内の開閉ボタン（`MoshiCard`が描画するボタンはカード内に1つだけ）をDOM経由で見つけて
 * クリックすることで開く。すでに開いている場合は何もしない（二重に押して閉じてしまわないため）。
 */
function handleJumpToMoshi(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const card = document.getElementById(SLOPE_MOSHI_CARD_ID);
  if (!card) return;
  const toggleButton = card.querySelector("button");
  if (toggleButton && toggleButton.getAttribute("aria-expanded") === "false") {
    toggleButton.click();
  }
  // 展開によるカードの高さの変化がレイアウトに反映されるのを待ってからスクロールする
  // （展開直後にscrollIntoViewを呼ぶと、展開前の低い高さの位置を基準にスクロールしてしまい、
  // 展開後の下部が画面からはみ出すことがあるため）。
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      card.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

const TODEN_LINE_KEY = "toden-arakawa";
/** 水平距離が何メートル進むごとに音を1回鳴らすか（すみれさんのご指定：5m単位） */
const NOTE_DISTANCE_M = 5;

/**
 * 徒歩ルート（WalkView）・都電ルート（TramView）で共通の「地図＋断面図＋音＋地点ボタン」体験。
 * 26回目改修で、都電ルートにも実測標高データが揃ったため、WalkView専用だったこのロジックを
 * ルートデータ・表示ラベル・強調する路線・比較カードの要否を渡せる形に切り出した。
 */
function RouteExperienceView({
  baseRoute,
  reversed,
  onToggleReversed,
  forwardLabel,
  reversedLabel,
  highlightLine,
  questionMode,
}: {
  baseRoute: RawWalkingRoute;
  reversed: boolean;
  onToggleReversed: () => void;
  forwardLabel: string;
  reversedLabel: string;
  highlightLine: LineModeKey;
  questionMode: SlopeQuestionMode;
}) {
  const route = useMemo(
    () => (reversed ? reverseRoute(baseRoute) : baseRoute),
    [baseRoute, reversed]
  );
  const player = useRoutePlayer(route);
  const bearingDeg = currentBearing(route, player.progress);
  const audio = useElevationAudio();
  const lastNoteStepRef = useRef(-1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  // isSupported()はwindow（AudioContext）の有無を見るため、サーバー側の初回レンダリングと
  // クライアント側で結果が食い違い、そのままJSXの分岐条件に使うとハイドレーション不一致
  // （React error #418）を起こす。useEffect内でsetStateする方式はcascading renderを招くため
  // （react-hooks/set-state-in-effect）、代わりにuseSyncExternalStoreでサーバー用スナップショット
  // （常にfalse＝注記を出さない）とクライアント用スナップショットを分け、ハイドレーション後の
  // 1回の再レンダリングだけで実際の対応状況を反映する。値はマウント後に変化しないため
  // subscribe側は何もしない購読で構わない。
  const audioUnsupported = useSyncExternalStore(
    () => () => {},
    () => !audio.isSupported(),
    () => false
  );

  const stats = useMemo(() => {
    const elevations = baseRoute.routePoints.map((p) => p.elevationM);
    return {
      maxM: Math.max(...elevations),
      minM: Math.min(...elevations),
      diffM: Math.max(...elevations) - Math.min(...elevations),
    };
  }, [baseRoute]);

  // 【60回目改修：絶対標高への統一】このルートの最高地点・最低地点をそれぞれ鍵盤indexに丸めたとき、
  // どちらも0〜87に収まっているか（自分で道を指定した道のisSlopeRoutePlayableと同じ判定基準）。
  // 収まらない場合は「道をたどる」自体を表示しない（地図・断面図・数値は変更なく表示する）。
  const playable = useMemo(
    () => isElevationKeyPlayable(stats.maxM) && isElevationKeyPlayable(stats.minM),
    [stats.maxM, stats.minM]
  );

  // 自動再生中、進行値（progress）の変化を見て音を鳴らす。新設のRAFループは作らず、
  // useRoutePlayerが更新するprogressを監視するだけにとどめる（同期の発生源を1つに保つ）。
  // 【2026-08-21変更（同日5回目）】音を鳴らすタイミングは、ルートを固定回数で等分するのではなく、
  // 起点からの水平距離（distanceM）がNOTE_DISTANCE_M（5m）を跨ぐたびに1回、に変更した。
  // 【2026-08-24変更（60回目改修）】標高→鍵盤indexの変換を絶対対応にしたのに伴い、引数から
  // stats.minM（相対変換用）を外した。あわせて、playableでない（0〜87鍵の範囲外を含む）ルートでは
  // 再生UI自体を表示しないため、念のためここでも鳴らさないようにガードしている。
  useEffect(() => {
    if (!player.playing || !soundEnabled || !playable) {
      lastNoteStepRef.current = -1;
      return;
    }
    const noteStep = Math.floor(player.current.distanceM / NOTE_DISTANCE_M);
    if (noteStep !== lastNoteStepRef.current) {
      lastNoteStepRef.current = noteStep;
      audio.playToneForElevation(player.current.elevationM);
    }
    // player.currentはprogressから導出される値のため、progressの変化だけを監視すれば十分
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.playing, player.progress, soundEnabled, playable]);

  return (
    <div className={styles.sampleBlock}>
      {/*
        【2026-08-21追記（23回目改修）】すみれさんのフィードバック「徒歩←いらない／入れ替える←
        操作エリアに移動」に沿い、ここにあった常時選択済み（disabled）の「徒歩」タブ表示と、
        「⇄ 始点と終点を入れ替える」ボタンを削除した。「徒歩」タブは、そもそも上位の
        「サンプルルート」タブ（SlopeExperience側）で選択済みであることが分かるため冗長だった。
        入れ替えボタンは、下の操作エリア（RoutePlayerControls、onToggleReversedプロパティ）に
        移設した。
      */}

      <p className={styles.routeCaption}>
        <strong>{reversed ? reversedLabel : forwardLabel}</strong>
        <span className={styles.routeCaptionMeta}>
          約{baseRoute.totalDistanceM.toFixed(0)}m／高低差{stats.diffM.toFixed(1)}m
        </span>
      </p>

      <div className={styles.statsRow}>
        <span className={styles.statItem}>最高地点：約{stats.maxM.toFixed(1)}m</span>
        <span className={styles.statItem}>最低地点：約{stats.minM.toFixed(1)}m</span>
        <span className={styles.statItem}>高低差：約{stats.diffM.toFixed(1)}m</span>
      </div>

      <section className={styles.mapSection} aria-label="平面図">
        <RouteMap
          route={route}
          currentPosition={{ longitude: player.current.longitude, latitude: player.current.latitude }}
          bearingDeg={bearingDeg}
          highlightLine={highlightLine}
          mapLayers={{ ...NEUTRAL_MAP_LAYER_STATE, elevationBands: true, hydrology: true }}
          showRailLines
          stationBadgeFilter="none"
        />
      </section>

      {/*
        【2026-08-24削除（44回目改修）】ここにあった地図直下の「標高を確認する地点」横並びカード
        （PointStrip、最大6枚）はすみれさんのご依頼により削除した。コンポーネント自体
        （src/components/PointStrip.tsx）は他ページから参照されない未使用ファイルとして残している。
      */}

      {/*
        【2026-08-21変更（23回目改修）】すみれさんのフィードバック「高低差図の左横のものさしは消す／
        代わりに下に「21ってどのくらい」を入れる」に沿い、断面図の左に置いていたコンパクトな物差し
        （HeightRuler）は削除し、2カラムのグリッド（.profileLayout）も1カラムに戻した。代わりに、
        この断面図ブロックの下にHeightCompareCard（「◯mって、どのくらい？」）を新設した。
        【2026-08-22変更（29回目改修）】断面図の下にあった現在地表示（旧.selectedLine）は、地点名と
        標高のみで起点からの距離が含まれておらずRoutePlayerControls直下の表示と重複していたため削除。
        現在地の表示はRoutePlayerControls側の共通形式（現在地点｜地点名｜起点から◯m｜標高◯m）に
        一本化した。
      */}
      <div className={styles.profileColumn}>
        <p className={styles.syncNote}>
          地図の矢印、高低図の点、音は、同じ場所を一緒にたどります。
        </p>
        <ElevationProfile route={route} current={player.current} />
        {playable ? (
          <>
            <RoutePlayerControls
              player={player}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((v) => !v)}
              onToggleReversed={onToggleReversed}
            />
            {audioUnsupported && (
              <p className={styles.audioFallbackNote}>
                この端末・ブラウザでは音を再生できないため、地図・断面図・数値のみで確認できます。
              </p>
            )}
          </>
        ) : (
          <p className={styles.playbackLimitNote} role="note">
            このルートには標高{MAX_PLAYABLE_ELEVATION_KEY}mを超える地点があるため、現在のバージョンでは音声再生できません。
          </p>
        )}
      </div>

      {/* 【2026-08-22変更（29回目改修）】すみれさんのご指摘「比較図は徒歩の付属機能ではなく、
          ページの魅力である高低差を実感する共通機能にした方がよい」を受け、showHeightCompareCard
          propによる出し分けをやめ、3ルート共通で常に表示するようにした。 */}
      <HeightCompareCard compareMeters={stats.diffM} />

      <SlopeQuestionCard mode={questionMode} id={SLOPE_MOSHI_CARD_ID} />
    </div>
  );
}

function WalkView({
  reversed,
  onToggleReversed,
}: {
  reversed: boolean;
  onToggleReversed: () => void;
}) {
  return (
    <RouteExperienceView
      baseRoute={mejiroSlopeRoute}
      reversed={reversed}
      onToggleReversed={onToggleReversed}
      forwardLabel="目白通り坂上 → 面影橋"
      reversedLabel="面影橋 → 目白通り坂上"
      highlightLine="all"
      questionMode="walk"
    />
  );
}

/**
 * 都電荒川線（東京さくらトラム）早稲田〜鬼子母神前間のサンプル（26回目改修で新規追加）。
 * すみれさんが提供した地表標高データにより、これまでの「路線図のみ」から、徒歩ルートと同じ
 * 地図・断面図・音・地点ボタンの体験に拡張した。
 *
 * 【2026-08-22変更（29回目改修）】「◯mって、どのくらい？」比較カードは、以前は21m専用イラスト
 * （HeightCompareCard、25回目改修）を流用すると誤った数値を見せることになるため、このルート
 * （高低差約19.3m）では非表示にしていたが、すみれさんのご指摘により3ルート共通表示に変更した。
 * HeightCompareCard自身が実測値（約19.3m）に応じて動的な比較表示（HeightRuler）を選ぶため、
 * このコンポーネント側での出し分けは不要になった。
 */
function TramView({
  reversed,
  onToggleReversed,
}: {
  reversed: boolean;
  onToggleReversed: () => void;
}) {
  return (
    <RouteExperienceView
      baseRoute={todenWasedaToKishibojinmaeRoute}
      reversed={reversed}
      onToggleReversed={onToggleReversed}
      forwardLabel="早稲田停留場 → 鬼子母神前停留場"
      reversedLabel="鬼子母神前停留場 → 早稲田停留場"
      highlightLine={TODEN_LINE_KEY}
      questionMode="tram"
    />
  );
}

/**
 * 都営バス池86系統（高田馬場二丁目⇄池袋駅東口）のサンプル（27回目改修で新規追加）。
 * すみれさんが提供した地表標高データにより、「データ取得後に追加します」の案内のみだった状態から、
 * 徒歩・都電と同じ地図・断面図・音・地点ボタンの体験に拡張した。
 *
 * 都電（同じルートをreverseRouteで単純に逆順にして両方向を表現）と異なり、バスは方向ごとに
 * 元データの座標そのものが異なる（道路の反対側に停留所があるため）。そのためRouteExperienceView
 * には常にreversed=falseで正しい方向のルートデータをそのまま渡し、どちらの方向かは
 * このコンポーネント側の状態（busDirection）で管理し、baseRouteの選択・キャプション文言に反映する。
 *
 * 【2026-08-22変更（29回目改修）】「◯mって、どのくらい？」比較カードは、都電と同じ理由（21m専用
 * イラストの流用を避けるため）で以前は非表示にしていたが、すみれさんのご指摘により3ルート共通表示に
 * 変更した。このルートの実測高低差（約21.0m）は21mイラストの表示条件（±0.5m）に収まるため、
 * HeightCompareCardは徒歩ルートと同じイラストを表示する。
 */
function BusView() {
  const [busDirection, setBusDirection] = useState<"toIkebukuro" | "toTakadanobaba">(
    "toIkebukuro"
  );
  const baseRoute =
    busDirection === "toIkebukuro" ? busIke86ToIkebukuroRoute : busIke86ToTakadanobabaRoute;
  const label =
    busDirection === "toIkebukuro"
      ? "高田馬場二丁目 → 池袋駅東口（池86・池袋駅東口方面）"
      : "池袋駅東口 → 高田馬場二丁目（池86・渋谷駅東口方面）";

  return (
    <RouteExperienceView
      baseRoute={baseRoute}
      reversed={false}
      onToggleReversed={() =>
        setBusDirection((v) => (v === "toIkebukuro" ? "toTakadanobaba" : "toIkebukuro"))
      }
      forwardLabel={label}
      reversedLabel={label}
      highlightLine="all"
      questionMode="bus"
    />
  );
}

function SlopeExperience() {
  /**
   * 【2026-08-24追記（自分で道を指定・第1段階）】サンプルルート／自分で道を指定、の切替。
   * 初期表示はこれまでどおり「サンプル」（実装指示書§1）。
   */
  const [experienceMode, setExperienceMode] = useState<"sample" | "custom">("sample");
  const [routeKind, setRouteKind] = useState<"walk" | "tram" | "bus">("walk");
  // 26回目改修：都電にも入れ替えボタンが付いたため、徒歩・都電で別々に始点・終点の向きを覚えておく
  // （タブを切り替えても、もう一方のルートの向きに巻き込まれないようにするため）。
  const [walkReversed, setWalkReversed] = useState(false);
  const [tramReversed, setTramReversed] = useState(false);

  return (
    <>
      <p className={styles.modeSwitchLabel}>ルートの選び方</p>
      <div className={styles.modeSwitch} role="group" aria-label="ルートの選び方">
        <button
          type="button"
          className={`${styles.modeButton} ${experienceMode === "sample" ? styles.modeButtonActive : ""} tap-target`}
          aria-pressed={experienceMode === "sample"}
          onClick={() => setExperienceMode("sample")}
        >
          サンプル
        </button>
        <button
          type="button"
          className={`${styles.modeButton} ${experienceMode === "custom" ? styles.modeButtonActive : ""} tap-target`}
          aria-pressed={experienceMode === "custom"}
          onClick={() => setExperienceMode("custom")}
        >
          自分で道を指定
        </button>
      </div>

      {experienceMode === "sample" && (
        <>
          <p className={styles.modeSwitchLabel}>サンプルルート</p>
          <div className={styles.modeSwitch} role="group" aria-label="サンプルルート">
            <button
              type="button"
              className={`${styles.modeButton} ${routeKind === "walk" ? styles.modeButtonActive : ""} tap-target`}
              aria-pressed={routeKind === "walk"}
              onClick={() => setRouteKind("walk")}
            >
              徒歩
            </button>
            <button
              type="button"
              className={`${styles.modeButton} ${routeKind === "tram" ? styles.modeButtonActive : ""} tap-target`}
              aria-pressed={routeKind === "tram"}
              onClick={() => setRouteKind("tram")}
            >
              都電
            </button>
            <button
              type="button"
              className={`${styles.modeButton} ${routeKind === "bus" ? styles.modeButtonActive : ""} tap-target`}
              aria-pressed={routeKind === "bus"}
              onClick={() => setRouteKind("bus")}
            >
              バス
            </button>
          </div>

          {routeKind === "walk" && (
            <WalkView reversed={walkReversed} onToggleReversed={() => setWalkReversed((v) => !v)} />
          )}
          {routeKind === "tram" && (
            <TramView reversed={tramReversed} onToggleReversed={() => setTramReversed((v) => !v)} />
          )}
          {routeKind === "bus" && <BusView />}
        </>
      )}

      {experienceMode === "custom" && <CustomRouteBuilder />}
    </>
  );
}

export default function SlopePage() {
  return (
    <div className={styles.page}>
      <main>
        <header className={styles.intro}>
          <h1 className={styles.pageTitle}>坂を聴く</h1>
          {/*
            【2026-08-24追記（44回目改修）】タイトルと同じ高さに、下の「もし、この坂で大雪になったら」
            カードへのショートカットリンクを新設した（すみれさんのご依頼）。押すとカードを開いた状態で
            画面内へスクロールする（handleJumpToMoshi、ファイル冒頭参照）。
          */}
          <a href={`#${SLOPE_MOSHI_CARD_ID}`} className={styles.moshiJumpLink} onClick={handleJumpToMoshi}>
            もし、この坂で
          </a>
        </header>
        {/*
          【2026-08-22変更（31回目改修）】すみれさんから坂・駅・工事・水の4ページを比較した
          フィードバックがあり、「各ページの導入文を2〜3行程度に揃えてください」という共通デザイン
          方針を受け、4ページとも指定いただいた文面に差し替えた（このページも対象。従来の文面
          〔28回目改修で反映したもの〕から変更）。
        */}
        <p className={styles.pageLead}>
          東京には、気づかないほどの小さな坂も、息が切れる坂もあります。
          <br />
          地図と高低図をたどりながら、街の高さを音で聴いてみます。
          <br />
          いつもの道を歩く前に、坂の変化と、もしものときを考えてみましょう。
        </p>

        <SlopeExperience />

        {/*
          【2026-08-24変更（44回目改修）】「どう楽しむ？」は、すみれさんのご依頼によりページ上部
          （主操作の直前）からここ（サンプル体験の直後・ページ下部）へ移動した。中身は変更していない。
        */}
        <HowToGuide
          title="どう楽しむ？"
          steps={[
            "徒歩・都電・バスを選ぶ",
            <>
              <strong>道をたどる</strong>を押す
            </>,
            "地図の矢印、高低図の点、音が一緒に動く",
            "気になる地点で止めて、標高を確かめる",
          ]}
        />

        <SiteFooter />
      </main>
    </div>
  );
}
