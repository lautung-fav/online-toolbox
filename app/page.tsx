import type { Metadata } from "next";
import { HomeClient } from "@/components/home-client";
import { POPULARITY_TOP_LIMIT, POPULARITY_WINDOW_DAYS } from "@/lib/popular-tools";
import type { PopularityIndex } from "@/lib/popular-tools";

export const metadata: Metadata = {
  title: "在线工具箱",
  description: "快速启动 JSON、图片、PDF、开发和生活计算工具，浏览器本地处理。",
  alternates: { canonical: "/" },
};

const REVALIDATE_SECONDS = 3600;

type TopResponse = { top?: { slug?: unknown; count?: unknown }[] };

// Aggregate popularity comes from the stats worker (docs/adr/0002). Any
// failure or missing configuration returns null and the home page falls
// back to the catalog order.
async function fetchPopularity(): Promise<PopularityIndex | null> {
  const statsUrl = process.env.NEXT_PUBLIC_STATS_URL;
  if (!statsUrl) return null;
  try {
    const response = await fetch(`${statsUrl}/top?days=${POPULARITY_WINDOW_DAYS}&limit=${POPULARITY_TOP_LIMIT}`, { next: { revalidate: REVALIDATE_SECONDS } });
    if (!response.ok) {
      console.error(`[popular-tools] /top responded ${response.status}; falling back to catalog order`);
      return null;
    }
    const data = (await response.json()) as TopResponse;
    if (!Array.isArray(data.top)) {
      console.error("[popular-tools] /top response shape unexpected; falling back to catalog order");
      return null;
    }
    const popularity: Record<string, number> = {};
    for (const entry of data.top) {
      if (typeof entry?.slug === "string" && typeof entry?.count === "number" && Number.isFinite(entry.count)) {
        popularity[entry.slug] = entry.count;
      }
    }
    return popularity;
  } catch (error) {
    console.error("[popular-tools] /top fetch failed:", error);
    return null;
  }
}

export default async function HomePage() {
  const popularity = await fetchPopularity();
  return <HomeClient popularity={popularity} />;
}
