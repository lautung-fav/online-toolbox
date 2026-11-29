"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import type { ToolDefinition } from "@/data/types";
import { filterTools } from "@/lib/tool-search";
import { ToolIcon } from "./icon";

function DirectoryQueryParam({ onQuery }: { onQuery: (query: string) => void }) {
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";

  useEffect(() => {
    onQuery(query);
  }, [onQuery, query]);

  return null;
}

// 分类/搜索页正文（issue #34 决策 2）：SiteHeader 取消，顶栏与侧边栏由
// 共享外壳提供，本组件只渲染目录内容。
export function DirectoryClient({
  tools,
  heading,
  description,
  initialQuery = "",
  syncQueryFromUrl = false,
}: {
  tools: readonly ToolDefinition[];
  heading: string;
  description: string;
  initialQuery?: string;
  syncQueryFromUrl?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const filteredTools = useMemo(() => filterTools(tools, query), [query, tools]);

  return (
    <div className="directory-page">
      {syncQueryFromUrl && <Suspense fallback={null}><DirectoryQueryParam onQuery={setQuery} /></Suspense>}
      <div className="directory-header">
        <div className="directory-breadcrumb"><Link href="/">首页</Link><ArrowRight size={13} /><span>{heading}</span></div>
        <h1>{heading}</h1>
        <p>{description}</p>
      </div>
      <form action="/search" aria-label="目录内筛选" className="directory-search" onSubmit={(event) => event.preventDefault()} role="search">
        <label className="visually-hidden" htmlFor="directory-query">搜索工具</label>
        <input id="directory-query" onChange={(event) => setQuery(event.target.value)} placeholder="搜索名称、分类或关键词" value={query} />
        <button className="primary-button" type="submit"><MagnifyingGlass size={16} /> 搜索</button>
      </form>
      <div className="directory-toolbar"><h2>{query ? `“${query}”的搜索结果` : "工具目录"}</h2><span>{filteredTools.length} 个工具</span></div>
      {filteredTools.length > 0 ? <div className="directory-grid">{filteredTools.map((tool) => <Link className="directory-card" href={`/tools/${tool.slug}`} key={tool.id}><span className="icon-box" style={{ "--icon-color": tool.color } as React.CSSProperties}><ToolIcon color={tool.color} icon={tool.icon} size={23} /></span><span className="directory-card-copy"><strong>{tool.title}</strong><span>{tool.description}</span><em>{tool.categoryLabel}</em></span><ArrowRight aria-hidden="true" className="directory-card-arrow" size={17} /></Link>)}</div> : <div className="empty-state-large"><MagnifyingGlass size={28} /><strong>没有找到匹配的工具</strong><span>换一个关键词，或者清除搜索条件后继续浏览。</span><button className="secondary-button" onClick={() => setQuery("")} type="button">清除搜索</button></div>}
      <div className="tool-footer"><Link className="refresh-button" href="/"><ArrowLeft size={14} /> 返回首页</Link></div>
    </div>
  );
}
