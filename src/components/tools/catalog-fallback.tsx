"use client";

import { useState } from "react";
import { CopyButton, FilePicker, ToolError, ToolLabel } from "./shared";

export function CatalogFallback({ title, category }: { title: string; category: string }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const isFileCategory = ["image", "media", "pdf"].includes(category);
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="tool-capability-notice"><strong>{title} 的专用执行器正在接入</strong><span>目录、路由和本地隐私边界已就绪；这个页面不会伪造处理结果，也不会上传你的输入。</span></div>{isFileCategory ? <FilePicker label="选择本地文件查看能力边界" onChange={(files) => setFileName(files[0]?.name ?? "")} /> : <><ToolLabel htmlFor="catalog-input">本地输入</ToolLabel><textarea className="tool-textarea" id="catalog-input" onChange={(event) => setText(event.target.value)} placeholder="可以先在这里准备输入；当前不会执行未接入的专用算法。" value={text} /></>}{fileName && <p className="tool-success" role="status">已选择：{fileName}（文件仍只在浏览器内）</p>}</div><div className="tool-panel"><ToolLabel>当前能力状态</ToolLabel><div className="result-box muted">{isFileCategory ? "文件选择与隐私提示已可用；格式转换、编码或导出需等待对应执行器。" : "输入框与本地复制已可用；专用解析/计算逻辑需等待对应执行器。"}</div>{!isFileCategory && <div className="tool-actions"><CopyButton text={text} /></div>}<ToolError>这是明确的能力边界提示，不代表目标站点的功能已经完成。</ToolError></div></div>;
}
