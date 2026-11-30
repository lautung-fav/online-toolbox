import type { Metadata } from "next";
import Link from "next/link";
import { ToolIcon } from "@/components/icon";
import { categories } from "@/data/categories";
import type { ChangelogInlineNode, ChangelogSectionKind } from "@/lib/changelog";
import { loadChangelog } from "@/lib/changelog-server";
import { toolRegistry } from "@/lib/tool-registry";

export const metadata: Metadata = {
  title: "更新日志",
  description: "查看在线工具箱各对外版本的版本号、发布日期及功能演进记录。",
  alternates: { canonical: "/changelog" },
  openGraph: {
    title: "更新日志",
    description: "查看在线工具箱各对外版本的版本号、发布日期及功能演进记录。",
    type: "website",
    url: "/changelog",
  },
};

const SECTION_CLASS: Record<ChangelogSectionKind, string> = {
  新增: "is-added",
  优化: "is-improved",
  修复: "is-fixed",
};

function renderInlineNodes(nodes: readonly ChangelogInlineNode[]) {
  return nodes.map((node, index) => {
    if (node.type === "code") {
      return (
        <code className="changelog-inline-code" key={index}>
          {node.code}
        </code>
      );
    }
    if (node.type === "link") {
      if (node.href.startsWith("/")) {
        return (
          <Link className="changelog-inline-link" href={node.href} key={index}>
            {node.label}
          </Link>
        );
      }
      return (
        <a
          className="changelog-inline-link"
          href={node.href}
          key={index}
          rel="noopener noreferrer"
          target="_blank"
        >
          {node.label}
        </a>
      );
    }
    return <span key={index}>{node.text}</span>;
  });
}

export default function ChangelogPage() {
  const { version, entries } = loadChangelog();
  const totalTools = toolRegistry.all().length;
  const totalCategories = categories.length;

  return (
    <div className="directory-page changelog-page">
      <div className="directory-header">
        <div className="directory-breadcrumb">
          <Link href="/">首页</Link>
          <ToolIcon icon="arrow-right" size={13} />
          <span>更新日志</span>
        </div>
        <h1>更新日志</h1>
        <p>按版本号倒序记录在线工具箱的功能新增、体验优化与问题修复。</p>
        <div className="tool-meta-row">
          <span className="tool-meta-chip changelog-version-chip">当前版本 v{version}</span>
          <span className="tool-meta-chip local">浏览器本地处理</span>
          <span className="tool-meta-chip">
            {totalCategories} 个分类 · {totalTools} 个工具
          </span>
        </div>
      </div>

      <div className="changelog-list">
        {entries.map((entry, index) => (
          <article
            aria-labelledby={`release-${entry.version}`}
            className={`changelog-card ${index === 0 ? "is-latest" : ""}`}
            key={entry.version}
          >
            <header className="changelog-card-header">
              <div className="changelog-card-title">
                <h2 id={`release-${entry.version}`}>v{entry.version}</h2>
                {index === 0 && <span className="changelog-latest-badge">当前版本</span>}
              </div>
              <time className="changelog-date" dateTime={entry.date}>
                {entry.date}
              </time>
            </header>

            {entry.summary && (
              <p className="changelog-summary">{renderInlineNodes(entry.summary)}</p>
            )}

            <div className="changelog-sections">
              {entry.sections.map((section) => (
                <section className="changelog-section" key={section.kind}>
                  <h3 className={`changelog-section-badge ${SECTION_CLASS[section.kind]}`}>
                    {section.kind}
                  </h3>
                  <ul className="changelog-items">
                    {section.items.map((item, itemIndex) => (
                      <li key={itemIndex}>{renderInlineNodes(item)}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </article>
        ))}
      </div>

      <div className="tool-footer">
        <Link className="refresh-button" href="/">
          <ToolIcon icon="arrow-left" size={14} /> 返回首页
        </Link>
      </div>
    </div>
  );
}
