import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "備災ジオラマ",
  description:
    "逃げるときに開くのではなく、逃げる必要がない日に歩いて考える、東京の備災ジオラマ（ハッカソン用MVP雛形）",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
