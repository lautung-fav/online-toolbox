import type { Metadata } from "next";
import { DirectoryClient } from "@/components/directory-client";
import { toolRegistry } from "@/lib/tool-registry";

export const metadata: Metadata = {
  title: "搜索工具",
  description: "搜索工具名称、分类和关键词，快速找到适合当前任务的工具。",
  alternates: { canonical: "/search" },
  openGraph: {
    title: "搜索工具",
    description: "搜索工具名称、分类和关键词，快速找到适合当前任务的工具。",
    type: "website",
    url: "/search",
  },
};

export default function SearchPage() {
  return (
    <DirectoryClient
      description={`按名称、简介、分类和关键词搜索 ${toolRegistry.all().length} 个本地工具。`}
      heading="搜索工具"
      syncQueryFromUrl
      tools={toolRegistry.all()}
    />
  );
}
