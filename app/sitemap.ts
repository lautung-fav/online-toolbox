import type { MetadataRoute } from "next";
import { categories } from "@/data/categories";
import { resolveSiteUrl } from "@/lib/site-url";
import { toolRegistry } from "@/lib/tool-registry";

export const dynamic = "force-static";

const siteUrl = resolveSiteUrl();

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: siteUrl, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/search`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/changelog`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    ...categories.map((category) => ({ url: `${siteUrl}/category/${category.id}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...toolRegistry.all().map((tool) => ({ url: `${siteUrl}/tools/${tool.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: tool.featured ? 0.8 : 0.6 })),
  ];
}
