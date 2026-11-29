import type { Metadata } from "next";
import { HomeClient } from "@/components/home-client";
import { fetchPopularity } from "@/lib/popular-tools";

export const metadata: Metadata = {
  title: "在线工具箱",
  description: "快速启动 JSON、图片、PDF、开发和生活计算工具，浏览器本地处理。",
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const popularity = await fetchPopularity();
  return <HomeClient popularity={popularity} />;
}
