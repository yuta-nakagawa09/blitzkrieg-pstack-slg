import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "電撃戦線 1939 — アドバンスド大戦略風ヘックスSLG",
  description:
    "メガドライブ『アドバンスド大戦略 ドイツ電撃作戦』風の本格WWIIヘックスウォーシミュレーションゲーム（Next.js + Vercel + pstack Software Factory）",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
