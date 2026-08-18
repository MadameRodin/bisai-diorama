import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "./page.module.css";
import { findCourse } from "@/data/courses";
import { mejiroSlopeRoute } from "@/data";

export default async function CoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const course = findCourse(id);

  if (!course) {
    notFound();
  }

  // フェーズ0時点でルートデータが接続されているのはコースDのみ（暫定データ、routeDataNote参照）
  const showRouteTable = course.hasConnectedRouteData;

  return (
    <div className={styles.page}>
      <Link href="/" className={styles.backLink}>
        ← コース選択に戻る
      </Link>

      <h1 className={styles.title}>{course.name}</h1>

      <table className={styles.metaTable}>
        <tbody>
          <tr>
            <th>種別</th>
            <td>{course.kind}</td>
          </tr>
          <tr>
            <th>移動手段</th>
            <td>{course.primaryModes.join(" / ")}</td>
          </tr>
          <tr>
            <th>高さの転換</th>
            <td>{course.heightTransition}</td>
          </tr>
          <tr>
            <th>到着地</th>
            <td>{course.destination}</td>
          </tr>
          <tr>
            <th>学習の焦点</th>
            <td>{course.learningFocus}</td>
          </tr>
        </tbody>
      </table>

      {course.routeDataNote && (
        <div className={styles.noticeBox} role="note">
          {course.routeDataNote}
        </div>
      )}

      {showRouteTable ? (
        <table className={styles.routeTable}>
          <caption>
            経路データ（{mejiroSlopeRoute.name} / 全長{" "}
            {mejiroSlopeRoute.totalDistanceM}m・高低差{" "}
            {mejiroSlopeRoute.totalElevationChangeM}m）
          </caption>
          <thead>
            <tr>
              <th>地点</th>
              <th>累積距離(m)</th>
              <th>標高(m)</th>
              <th>区分</th>
            </tr>
          </thead>
          <tbody>
            {mejiroSlopeRoute.routePoints.map((p) => (
              <tr key={p.sequence}>
                <td>{p.label}</td>
                <td>{p.distanceM.toFixed(1)}</td>
                <td>{p.elevationM.toFixed(1)}</td>
                <td>
                  <span className={styles.confidenceBadge}>{p.confidence}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={styles.placeholderBox}>
          このコースの3Dジオラマ・断面図・音表現はまだ実装されていません。
          <br />
          （フェーズ0の実装順は チーム共有サマリー §5・§12 を参照）
        </div>
      )}

      <div className={styles.placeholderBox} style={{ marginTop: "1.5rem" }}>
        3Dジオラマ・平面図・断面図の同期表示、高低差の音表現、アンダーパス警告、
        災害学習カードは、この雛形の次のステップとして実装予定です。
      </div>
    </div>
  );
}
