import type { Metadata } from "next";
import { HomeClient } from "@/components/home-client";
import { fetchPopularity } from "@/lib/popular-tools-server";

// 保持 1 小时 ISR 刷新间隔（与 POPULARITY_REVALIDATE_SECONDS 一致，见 docs/adr/0003、0004）
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "在线工具箱",
  description: "快速启动 JSON、图片、PDF、开发和生活计算工具，浏览器本地处理。",
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const popularity = await fetchPopularity();
  return <HomeClient popularity={popularity} />;
}
