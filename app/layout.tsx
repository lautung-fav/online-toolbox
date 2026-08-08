import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://online-toolbox-rosy.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "工具箱 · 快速启动常用工具",
    template: "%s | 工具箱",
  },
  description: "无需登录、优先浏览器本地处理的中文在线工具箱。",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    siteName: "工具箱",
    title: "工具箱 · 快速启动常用工具",
    description: "文本、图片、开发、PDF 和生活计算工具，浏览器本地处理。",
    url: siteUrl,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1266f5",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
