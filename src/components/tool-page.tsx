import Link from "next/link";
import type { ToolDefinition } from "@/data/types";
import { ToolIcon } from "./icon";
import { ToolPageActions } from "./tool-page-actions";
import { ToolWorkspace } from "./tool-workspace";

export function ToolPage({ tool, relatedTools }: { tool: ToolDefinition; relatedTools: readonly ToolDefinition[] }) {
  return (
    <div className="tool-page-shell">
      <header className="site-header">
        <Link className="site-header-brand" href="/">
          <span className="brand-mark"><ToolIcon color="#fff" icon="all" size={21} /></span>
          <span>工具箱</span>
        </Link>
        <nav aria-label="工具导航" className="site-header-nav">
          <Link href="/">首页</Link>
          <Link href={`/category/${tool.category}`}>{tool.categoryLabel}</Link>
          <Link href="/search">全部工具</Link>
          <ToolPageActions toolId={tool.id} toolTitle={tool.title} />
        </nav>
      </header>
      <main className="tool-page-main">
        <div className="tool-breadcrumb"><Link href="/">首页</Link><ToolIcon icon="arrow-right" size={13} /><Link href={`/category/${tool.category}`}>{tool.categoryLabel}</Link><ToolIcon icon="arrow-right" size={13} /><span>{tool.title}</span></div>
        <section className="tool-page-heading">
          <h1>{tool.title}</h1>
          <p>{tool.description}</p>
          <div className="tool-meta-row"><span className="tool-meta-chip">{tool.categoryLabel}</span><span className="tool-meta-chip local">浏览器本地处理</span><span className="tool-meta-chip">{tool.coverage === "full" ? "专用工作区已接入" : tool.coverage === "partial" ? "部分能力已接入" : "目录已收录，执行器接入中"}</span></div>
        </section>
        <ToolWorkspace category={tool.category} description={tool.description} executor={tool.executor} title={tool.title} toolId={tool.slug} />
        <p className="tool-note"><ToolIcon icon="shield" size={16} /> {tool.privacyNote} 原始输入、文件和处理结果不会写入服务端日志。</p>
        {relatedTools.length > 0 && <section className="related-tools"><div className="panel-header"><h2>相关工具</h2><Link className="refresh-button" href={`/category/${tool.category}`}>查看分类 <ToolIcon icon="arrow-right" size={14} /></Link></div><div className="directory-grid">{relatedTools.map((related) => <Link className="directory-card" href={`/tools/${related.slug}`} key={related.id}><span className="icon-box" style={{ "--icon-color": related.color } as React.CSSProperties}><ToolIcon color={related.color} icon={related.icon} size={22} /></span><span className="directory-card-copy"><strong>{related.title}</strong><span>{related.description}</span></span></Link>)}</div></section>}
        <div className="tool-footer"><Link className="refresh-button" href="/"><ToolIcon icon="arrow-left" size={14} /> 返回工具箱首页</Link></div>
      </main>
    </div>
  );
}
