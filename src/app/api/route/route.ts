import { NextResponse } from "next/server";

/**
 * 「坂を聴く」自分で道を指定する機能（第1段階）用の徒歩ルート生成API。
 *
 * 出典：ハッカソン運営から共有された実装指示書
 * 「『坂を聴く』第1段階 実装指示書 自分で道を指定して、道路に沿ったルートを地図上に表示する」
 * （2026-08-24、すみれさんより）§9〜§11。
 *
 * クライアントから直接外部ルーティングAPIを呼ばず、ここ（Next.jsのAPI Route）を介して
 * 外部の徒歩ルーティングエンジンへ中継する。ユーザーがタップした地点をそのまま直線で結ばず、
 * ルーティングエンジン側で最寄りの歩行可能道路へスナップしたうえで、指定順（始点→経由点→終点）
 * を必ず通る徒歩ルートを生成する（指示書§7・§8。最短経路だけを勝手に選ばない）。
 *
 * 【2026-08-24（52回目改修）】当初はValhalla公開デモインスタンス（valhalla1.openstreetmap.de）
 * のみを使っていたが、すみれさんの実機検証（curl -vでTCP・TLS・121バイトのリクエスト送信は
 * すべて成功するのに、その後応答が一切返らないことを確認）により、このデモインスタンスの
 * ルーティング計算バックエンド自体が停止していることが判明した。無料の単一コミュニティ運用
 * インスタンスであり復旧の見通しが立たないため、二段構成に変更した：
 *   1. `ORS_API_KEY`環境変数が設定されていれば、まずOpenRouteService（ORS。ヘイデルベルク大学
 *      関連のHeiGITが運用、無料APIキーで1日2000リクエスト・最大50地点まで対応）を試す。
 *   2. ORSが未設定、またはORSでの取得に失敗した場合は、OSRM系の公開デモにフォールバックする。
 * OSRM系の公開デモも無料の単一コミュニティ運用インスタンスであり稼働保証はない（1秒に1リクエストを
 * 超えないこと、との利用規約あり）ため、あくまで「ORSキー未設定時の応急的な代替」という位置づけ。
 * 本番運用する場合は、いずれも自前ホストへの切り替えを検討すること。
 *
 * 【2026-08-24追記（70回目改修：OSRM公開デモのエンドポイントを徒歩専用バックエンドへ切り替え）】
 * すみれさんの実機報告（直線約42mの2地点間で、実際の道のりが222m〜656mと問い合わせのたびに
 * 変動する大回りルートが返る。線路を渡ってUターンするような不自然な形）を受けて調査した結果、
 * それまで使っていた`router.project-osrm.org/route/v1/foot`は、URLに`foot`とあっても実際に
 * 徒歩用に最適化されたルーティングプロファイルが使われているとは限らない（OSRMでは実際の
 * プロファイルはサーバー側で事前生成されたグラフによって決まり、URLの文字列は単なる慣習的な
 * パス名にすぎない）との、すみれさんからのご指摘があった。恒久的なコード変更をする前に、
 * 同じ2地点（S→1・7→G）で`router.project-osrm.org/route/v1/foot`と、徒歩専用バックエンドで
 * あることが明示されている`routing.openstreetmap.de/routed-foot`（OpenStreetMap Germanyが
 * 運用。URLパス上は`/route/v1/driving/...`となっているが、これはOSRMの共通API形式上の名残で、
 * 実体は`routed-foot`というサーバーインスタンス自体が徒歩専用プロファイルで構築されているため、
 * `driving`という文字列に実態は引っ張られない）の2つで比較した。問題のない区間（S→1、直線・
 * 実際の道のりとも約5m）では両者とも同じ結果だったが、問題の区間（7→G）では
 * `router.project-osrm.org`が222.4m（直線42mに対して大きく迂回、かつ問い合わせのたびに数値が
 * 変動）を返したのに対し、`routing.openstreetmap.de/routed-foot`は42.2m（ほぼ直線）を安定して
 * 返した。この結果を踏まえ、OSRM側のエンドポイントを`routing.openstreetmap.de/routed-foot`へ
 * 切り替えた。
 */

const OSRM_ROUTE_ENDPOINT = "https://routing.openstreetmap.de/routed-foot/route/v1/driving";
const ORS_ROUTE_ENDPOINT = "https://api.openrouteservice.org/v2/directions/foot-walking/geojson";
/** 各プロバイダへの1回の試行にかける最大時間。2段構成のため、Valhalla単体だった頃より短めにしてある。 */
const PROVIDER_TIMEOUT_MS = 12000;

/**
 * 無料の公開デモ・APIを利用する際は、運用者が問い合わせ・異常検知しやすいよう、呼び出し元を
 * 識別できるヘッダーを付けるのが望ましい（Nominatim等、多くのOSM系公開サービスの利用ポリシーで
 * 推奨・要求されている一般的な作法）。`X-Client-Id`とUser-Agentの両方にアプリ名を入れておく。
 */
const CLIENT_ID = "bisai-sanpo";
const CLIENT_IDENTIFICATION_HEADERS: Record<string, string> = {
  "X-Client-Id": CLIENT_ID,
  "User-Agent": `${CLIENT_ID}/1.0 (+https://bisai-diorama.vercel.app/; hackathon demo)`,
};

interface RoutePointInput {
  lat: number;
  lng: number;
}

interface NormalizedRoute {
  coordinates: { lat: number; lng: number }[];
  distanceMeters: number;
  /**
   * 【2026-08-24追記（61回目改修）】指定した地点（始点→経由点→終点）の、隣り合う2地点間ごとの
   * 実際の道のり（メートル）。配列の長さは`points.length - 1`で、`legDistances[i]`が
   * 「並べ替え後のpoints[i]→points[i+1]」間の道のりに対応する。クライアント側で、この実測値と
   * 直線距離を比べて「大回りをしている可能性がある区間」を目立たせるために使う（指示書ではなく、
   * すみれさんの実機報告「終点で道草食う」「始点間の最短の道を選んでいないように見える」への
   * 対応として新規追加）。OSRMは`routes[0].legs[].distance`、ORSは
   * `features[0].properties.segments[].distance`にそれぞれ同じ情報を持つ。
   */
  legDistances: number[];
  /** 【2026-08-24追記（65回目改修）】実際にルートを生成したプロバイダ。 */
  provider: "ors" | "osrm";
  /**
   * 【2026-08-24追記（66回目改修）】送信した各地点（始点→経由点→終点、指定順）について、
   * 経路探索エンジンが実際にどの道路上へスナップしたか（クリックした位置からのズレ、メートル）。
   * OSRMは応答の`waypoints[]`にこの情報をそのまま持つ。ORSの`/directions/.../geojson`
   * エンドポイントには同等の情報が標準では含まれないため、ORSで生成した場合は空配列になる
   * （クライアント側は空配列を「この情報はOSRMのときだけ表示できる」として扱う）。
   * すみれさんの実機報告（S→1のように、直線距離が短いのに実際の道のりが大きく迂回する区間が
   * 続く件）の原因切り分け用：区間の迂回距離だけでは「始点・終点のどちらのスナップ位置が
   * 原因か」まで分からないため、地点単位でも確認できるようにした。
   */
  waypointSnaps: { snapDistanceM: number; snappedLat: number; snappedLng: number }[];
}

type RoutingErrorKind = "no_route" | "unreachable" | "upstream_error";

/** 個々のルーティングプロバイダ呼び出しの失敗を表す内部エラー。ユーザー向け文言への変換は呼び出し側で行う。 */
class RoutingProviderError extends Error {
  kind: RoutingErrorKind;
  provider: "ors" | "osrm";

  constructor(provider: "ors" | "osrm", kind: RoutingErrorKind, message: string) {
    super(message);
    this.kind = kind;
    this.provider = provider;
  }
}

function isValidPoint(p: unknown): p is RoutePointInput {
  if (typeof p !== "object" || p === null) return false;
  const candidate = p as Record<string, unknown>;
  return (
    typeof candidate.lat === "number" &&
    typeof candidate.lng === "number" &&
    Number.isFinite(candidate.lat) &&
    Number.isFinite(candidate.lng)
  );
}

interface OsrmRouteResponse {
  code?: string;
  routes?: {
    distance?: number;
    geometry?: { coordinates?: [number, number][] };
    /** 隣り合う2地点（waypoint）ごとの区間（leg）。61回目改修で区間ごとの道のりを取り出すために参照する。 */
    legs?: { distance?: number }[];
  }[];
  /**
   * 送信した各地点（順番はリクエストと同じ）について、実際にスナップした道路上の位置と、
   * クリックした位置からのズレ（メートル）。66回目改修で参照する。
   */
  waypoints?: { distance?: number; location?: [number, number] }[];
}

/**
 * OSRM系の公開デモ（70回目改修以降：`routing.openstreetmap.de/routed-foot`、徒歩専用バックエンド）
 * へのリクエスト。`geometries=geojson`を指定し、座標をGeoJSON（[lng, lat]の配列）で直接受け取る
 * （独自のポリラインデコード処理を増やさないため）。OSRMは指定した地点の並び順をそのまま通る
 * ルートを返す（並び替えは行わない）。
 */
async function requestFromOsrm(points: RoutePointInput[]): Promise<NormalizedRoute> {
  const coordinatePath = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const url = `${OSRM_ROUTE_ENDPOINT}/${coordinatePath}?geometries=geojson&overview=full`;

  let response: Response;
  try {
    response = await fetch(url, {
      headers: CLIENT_IDENTIFICATION_HEADERS,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch (err) {
    throw new RoutingProviderError("osrm", "unreachable", `OSRMへの接続に失敗: ${String(err)}`);
  }

  if (!response.ok) {
    throw new RoutingProviderError("osrm", "upstream_error", `OSRMがエラーを返しました（status=${response.status}）`);
  }

  let data: OsrmRouteResponse;
  try {
    data = (await response.json()) as OsrmRouteResponse;
  } catch (err) {
    throw new RoutingProviderError("osrm", "upstream_error", `OSRM応答の解析に失敗: ${String(err)}`);
  }

  if (data.code !== "Ok" || !data.routes || data.routes.length === 0) {
    throw new RoutingProviderError("osrm", "no_route", `OSRMがルートを返しませんでした（code=${data.code}）`);
  }

  const route = data.routes[0];
  const rawCoordinates = route.geometry?.coordinates ?? [];
  if (rawCoordinates.length < 2) {
    throw new RoutingProviderError("osrm", "no_route", "OSRMの座標列が短すぎます");
  }

  return {
    coordinates: rawCoordinates.map(([lng, lat]) => ({ lat, lng })),
    distanceMeters: Math.round(route.distance ?? 0),
    legDistances: (route.legs ?? []).map((leg) => Math.round(leg.distance ?? 0)),
    provider: "osrm",
    waypointSnaps: (data.waypoints ?? []).map((w) => ({
      snapDistanceM: Math.round(w.distance ?? 0),
      snappedLat: w.location?.[1] ?? 0,
      snappedLng: w.location?.[0] ?? 0,
    })),
  };
}

interface OrsFeatureCollection {
  features?: {
    properties?: {
      summary?: { distance?: number };
      /** 隣り合う2地点ごとの区間。61回目改修で区間ごとの道のりを取り出すために参照する。 */
      segments?: { distance?: number }[];
    };
    geometry?: { coordinates?: [number, number][] };
  }[];
}

/**
 * OpenRouteService（ORS）へのリクエスト。GeoJSON版エンドポイント（`/geojson`）を使い、
 * こちらも独自ポリラインデコードを増やさずに座標を直接受け取る。
 * APIキーは`Authorization`ヘッダーにそのまま（"Bearer "等のプレフィックスなしで）渡す
 * （ORSの仕様どおり）。
 */
async function requestFromOrs(points: RoutePointInput[], apiKey: string): Promise<NormalizedRoute> {
  let response: Response;
  try {
    response = await fetch(ORS_ROUTE_ENDPOINT, {
      method: "POST",
      headers: {
        ...CLIENT_IDENTIFICATION_HEADERS,
        "Content-Type": "application/json",
        Authorization: apiKey,
      },
      body: JSON.stringify({
        coordinates: points.map((p) => [p.lng, p.lat]),
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch (err) {
    throw new RoutingProviderError("ors", "unreachable", `ORSへの接続に失敗: ${String(err)}`);
  }

  if (!response.ok) {
    let detail = "";
    try {
      detail = JSON.stringify(await response.json());
    } catch {
      // 応答がJSONでない場合はdetailなしのまま
    }
    // ORSは地点間に道が見つからない場合等に400番台を返す。個別のエラーコードまでは判定せず、
    // 400/404系は「この地点を通る道が見つからない」寄りとして扱う（既存のno_route分岐と同じ方針）。
    if (response.status === 400 || response.status === 404) {
      throw new RoutingProviderError("ors", "no_route", `ORSがルートを見つけられませんでした: ${detail}`);
    }
    throw new RoutingProviderError(
      "ors",
      "upstream_error",
      `ORSがエラーを返しました（status=${response.status}）: ${detail}`
    );
  }

  let data: OrsFeatureCollection;
  try {
    data = (await response.json()) as OrsFeatureCollection;
  } catch (err) {
    throw new RoutingProviderError("ors", "upstream_error", `ORS応答の解析に失敗: ${String(err)}`);
  }

  const feature = data.features?.[0];
  const rawCoordinates = feature?.geometry?.coordinates ?? [];
  if (rawCoordinates.length < 2) {
    throw new RoutingProviderError("ors", "no_route", "ORSの座標列が短すぎます");
  }

  return {
    coordinates: rawCoordinates.map(([lng, lat]) => ({ lat, lng })),
    distanceMeters: Math.round(feature?.properties?.summary?.distance ?? 0),
    legDistances: (feature?.properties?.segments ?? []).map((s) => Math.round(s.distance ?? 0)),
    provider: "ors",
    // ORSの/directions/.../geojsonエンドポイントには、OSRMのwaypoints[].distanceに相当する
    // 「地点ごとのスナップ距離」が標準では含まれないため、空配列にしておく（クライアント側は
    // 空配列を「この情報はOSRMのときだけ表示できる」として扱う）。
    waypointSnaps: [],
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_request", message: "リクエストの形式が正しくありません。" },
      { status: 400 }
    );
  }

  const points = (body as { points?: unknown } | null)?.points;
  if (!Array.isArray(points) || points.length < 2 || !points.every(isValidPoint)) {
    return NextResponse.json(
      {
        error: "invalid_request",
        message: "地点（points）は緯度経度を持つ配列で、2地点以上指定してください。",
      },
      { status: 400 }
    );
  }

  const typedPoints = points as RoutePointInput[];

  /**
   * 【2026-08-24追記（65回目改修）】通常はORS優先→OSRMフォールバックだが、「大回りの可能性がある
   * 区間だけ、今は使っていない方のプロバイダに問い合わせてみる」機能（CustomRouteBuilder.tsxの
   * 「別の経路も試す」ボタン）のために、`onlyProvider`が指定されたときはそのプロバイダだけを試し、
   * フォールバックはしない（フォールバックすると「別のプロバイダを試した」結果にならないため）。
   */
  const onlyProvider = (body as { onlyProvider?: unknown } | null)?.onlyProvider;
  const orsApiKey = process.env.ORS_API_KEY;

  if (onlyProvider === "ors" || onlyProvider === "osrm") {
    if (onlyProvider === "ors" && !orsApiKey) {
      return NextResponse.json(
        {
          error: "provider_unavailable",
          message: "OpenRouteService（ORS）のAPIキーが設定されていないため、この区間では試せません。",
        },
        { status: 409 }
      );
    }
    try {
      const result =
        onlyProvider === "ors" ? await requestFromOrs(typedPoints, orsApiKey as string) : await requestFromOsrm(typedPoints);
      if (result.coordinates.length < 2) {
        return NextResponse.json(
          {
            error: "no_route",
            message: "この地点を通る徒歩ルートを作れませんでした。地点を少しずらしてお試しください。",
          },
          { status: 422 }
        );
      }
      return NextResponse.json(result);
    } catch (err) {
      const providerErr =
        err instanceof RoutingProviderError ? err : new RoutingProviderError(onlyProvider, "upstream_error", String(err));
      console.error(`[api/route] onlyProvider=${onlyProvider}でのルート生成に失敗:`, providerErr.message);
      if (providerErr.kind === "no_route") {
        return NextResponse.json(
          {
            error: "no_route",
            message: "この地点を通る徒歩ルートを作れませんでした。地点を少しずらしてお試しください。",
          },
          { status: 422 }
        );
      }
      return NextResponse.json(
        { error: "upstream_unreachable", message: "ルートを作成できませんでした。もう一度お試しください。" },
        { status: 502 }
      );
    }
  }

  // ORS_API_KEYが設定されていればORSを優先し、失敗時のみOSRM公開デモにフォールバックする。
  // 未設定の場合は最初からOSRM公開デモを使う（登録不要のため）。
  let result: NormalizedRoute | null = null;
  let orsError: RoutingProviderError | null = null;

  if (orsApiKey) {
    try {
      result = await requestFromOrs(typedPoints, orsApiKey);
    } catch (err) {
      orsError =
        err instanceof RoutingProviderError
          ? err
          : new RoutingProviderError("ors", "upstream_error", String(err));
      console.error("[api/route] ORSでのルート生成に失敗。OSRM公開デモへフォールバックします:", orsError.message);
    }
  }

  let osrmError: RoutingProviderError | null = null;
  if (!result) {
    try {
      result = await requestFromOsrm(typedPoints);
    } catch (err) {
      osrmError =
        err instanceof RoutingProviderError
          ? err
          : new RoutingProviderError("osrm", "upstream_error", String(err));
      console.error("[api/route] OSRM公開デモでのルート生成にも失敗:", osrmError.message);
    }
  }

  if (!result) {
    // 両方失敗した場合、いずれかが「地点を通る道が見つからない」であれば、地点そのものに起因する
    // 可能性が高いと判断し、そのメッセージを優先してユーザーに返す。
    const noRouteError = [orsError, osrmError].find((e) => e?.kind === "no_route");
    if (noRouteError) {
      return NextResponse.json(
        {
          error: "no_route",
          message: "この地点を通る徒歩ルートを作れませんでした。地点を少しずらしてお試しください。",
        },
        { status: 422 }
      );
    }
    return NextResponse.json(
      { error: "upstream_unreachable", message: "ルートを作成できませんでした。もう一度お試しください。" },
      { status: 502 }
    );
  }

  if (result.coordinates.length < 2) {
    return NextResponse.json(
      {
        error: "no_route",
        message: "この地点を通る徒歩ルートを作れませんでした。地点を少しずらしてお試しください。",
      },
      { status: 422 }
    );
  }

  return NextResponse.json({
    coordinates: result.coordinates,
    distanceMeters: result.distanceMeters,
    legDistances: result.legDistances,
    provider: result.provider,
    waypointSnaps: result.waypointSnaps,
  });
}
