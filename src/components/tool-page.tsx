import Link from "next/link";
import type { ToolDefinition } from "@/data/types";
import { ToolIcon } from "./icon";
import { ToolPageActions } from "./tool-page-actions";
import { ToolWorkspace } from "./tool-workspace";

// 工具页正文（issue #34 决策 3）：内联 header 取消，顶栏/侧边栏由共享
// 外壳提供；收藏按钮保留在工具页头部（标题行右侧）。
export function ToolPage({ tool, relatedTools }: { tool: ToolDefinition; relatedTools: readonly ToolDefinition[] }) {
  return (
    <div className="tool-page-main">
      <div className="tool-breadcrumb"><Link href="/">首页</Link><ToolIcon icon="arrow-right" size={13} /><Link href={`/category/${tool.category}`}>{tool.categoryLabel}</Link><ToolIcon icon="arrow-right" size={13} /><span>{tool.title}</span></div>
      <section className="tool-page-heading">
        <div className="tool-page-title-row">
          <h1>{tool.title}</h1>
          <ToolPageActions toolId={tool.id} toolTitle={tool.title} />
        </div>
        <p>{tool.description}</p>
        <div className="tool-meta-row"><span className="tool-meta-chip">{tool.categoryLabel}</span><span className="tool-meta-chip local">浏览器本地处理</span><span className="tool-meta-chip">{tool.coverage === "full" ? "专用工作区已接入" : tool.coverage === "partial" ? "部分能力已接入" : "目录已收录，执行器接入中"}</span></div>
      </section>
      <ToolWorkspace category={tool.category} description={tool.description} executor={tool.executor} title={tool.title} toolId={tool.slug} />
      <p className="tool-note"><ToolIcon icon="shield" size={16} /> {tool.privacyNote} 原始输入、文件和处理结果不会写入服务端日志。</p>
      {relatedTools.length > 0 && <section className="related-tools"><div className="panel-header"><h2>相关工具</h2><Link className="refresh-button" href={`/category/${tool.category}`}>查看分类 <ToolIcon icon="arrow-right" size={14} /></Link></div><div className="directory-grid">{relatedTools.map((related) => <Link className="directory-card" href={`/tools/${related.slug}`} key={related.id}><span className="icon-box" style={{ "--icon-color": related.color } as React.CSSProperties}><ToolIcon color={related.color} icon={related.icon} size={22} /></span><span className="directory-card-copy"><strong>{related.title}</strong><span>{related.description}</span></span></Link>)}</div></section>}
      <div className="tool-footer"><Link className="refresh-button" href="/"><ToolIcon icon="arrow-left" size={14} /> 返回工具箱首页</Link></div>
    </div>
  );
}
