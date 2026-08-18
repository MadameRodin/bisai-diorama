import Link from "next/link";
import styles from "./page.module.css";
import { courses } from "@/data/courses";

export default function Home() {
  return (
    <div className={styles.page}>
      <main>
        <h1 className={styles.title}>備災ジオラマ</h1>
        <p className={styles.lead}>
          逃げるときに開くのではなく、逃げる必要がない日に歩いて考える、東京の備災ジオラマ。
          クイズ・採点・恐怖をあおる演出はしません。ログイン不要、位置情報や行動履歴は取得しません。
        </p>

        <div className={styles.noticeBox} role="note">
          これは平時の学習・気づきのためのコンテンツです。実際の災害発生時は、
          気象庁・自治体・防災行政無線など公的機関の最新情報に従ってください。
        </div>

        <h2 style={{ marginTop: "2rem", fontSize: "1.15rem" }}>コースを選ぶ</h2>
        <ul className={styles.courseList}>
          {courses.map((course) => (
            <li key={course.id}>
              <Link
                href={`/course/${course.id}`}
                className={`${styles.courseCard} tap-target`}
              >
                <div className={styles.courseName}>{course.name}</div>
                <div className={styles.courseMeta}>
                  <span className={styles.badge}>{course.kind}</span>
                  <span className={styles.badge}>{course.heightTransition}</span>
                  <span
                    className={`${styles.badge} ${
                      course.hasConnectedRouteData ? styles.badgeReady : styles.badgePending
                    }`}
                  >
                    {course.hasConnectedRouteData ? "経路データあり（仮）" : "経路データ未取得"}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>

        <p className={styles.footerNote}>
          実装フェーズ0の対象範囲：豊島区・新宿区・文京区の一部／神田川・東京さくらトラム沿線。
          MVPの実装優先順位は「claude/備災ジオラマ_チーム共有サマリー.md」§11・§12を参照してください。
        </p>
      </main>
    </div>
  );
}
