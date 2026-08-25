import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "京都·东京 七日 — 2026.11.25–12.1",
  description: "阪进东出 · 京都东京七日行程规划(私人版)",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full">
      <body className="min-h-full bg-paper text-ink">{children}</body>
    </html>
  );
}
