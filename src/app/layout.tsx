import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "備災散歩―覗ける地図めぐり",
  description:
    "もしもの前に。あなたの身近な街を散歩して、覗いて、確認して、考えておこう。想定外が起こるから。" +
    "緊急時に避難経路や安全を保証するサービスではありません。平時に身近な街を散歩しながら、" +
    "街の高低差・駅や交通の構造・水の流れと治水対策・現在と将来の公共工事・過去の災害や事故・" +
    "想定されている安全対策を覗き、「もし、ここで災害が起きたら」を自分や家族で確認し、考えるきっかけをつくります。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <body>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
