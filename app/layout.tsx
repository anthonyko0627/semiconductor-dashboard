import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "반도체 공정 대시보드",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="bg-page text-ink">{children}</body>
    </html>
  );
}
