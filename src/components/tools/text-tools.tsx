"use client";

import { useMemo, useState } from "react";
import { decodeBase64, encodeBase64 } from "@/lib/tool-utils";
import { CopyButton, ToolError, ToolLabel } from "./shared";

export function TextTools({ toolId }: { toolId: string }) {
  if (toolId === "base64") return <Base64Tool />;
  return null;
}

function Base64Tool() {
  const [input, setInput] = useState("工具箱 · browser-local");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  // ticket #19：URL-safe 变体选项 + 输出字节数（对齐本地版 base64.html）；解码自动容错 URL-safe 字符与缺失填充。
  const [urlSafe, setUrlSafe] = useState(false);
  const resultBytes = useMemo(() => (result ? new TextEncoder().encode(result).length : 0), [result]);
  const run = (nextMode: "encode" | "decode") => {
    try {
      setResult(nextMode === "encode" ? encodeBase64(input, urlSafe) : decodeBase64(input));
      setError("");
    } catch {
      setResult("");
      setError(nextMode === "decode" ? "这不是有效的 Base64 字符串，请检查输入。" : "文本编码失败，请重试。 ");
    }
  };
  return <div className="tool-workspace-grid">
    <div className="tool-panel"><ToolLabel htmlFor="base64-input">输入文本或 Base64</ToolLabel><textarea className="tool-textarea" id="base64-input" onChange={(event) => setInput(event.target.value)} value={input} /><ToolLabel htmlFor="base64-variant">变体</ToolLabel><select className="tool-select" id="base64-variant" onChange={(event) => setUrlSafe(event.target.value === "url-safe")} value={urlSafe ? "url-safe" : "standard"}><option value="standard">标准（+ / =）</option><option value="url-safe">URL-safe（- _ 去 =）</option></select><div className="tool-actions"><button className="primary-button" onClick={() => run("encode")} type="button">编码为 Base64</button><button className="secondary-button" onClick={() => run("decode")} type="button">解码 Base64</button></div>{error && <ToolError>{error}</ToolError>}</div>
    <div className="tool-panel"><ToolLabel>处理结果</ToolLabel><pre className={`result-box ${result ? "" : "muted"}`}>{result || "结果会显示在这里。"}</pre><div className="stats-grid">{result && <div className="stat-box"><strong>{resultBytes}</strong><span>输出字节数（UTF-8）</span></div>}</div><div className="tool-actions"><CopyButton text={result} /></div></div>
  </div>;
}
