import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Korea AI Intelligence — 대한민국 AI 산업 데이터베이스",
  description: "대한민국 AI 기업, 제품, 에이전트를 탐색하고 비교하는 인텔리전스 플랫폼.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
