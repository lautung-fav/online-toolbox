"use client";

import { useMemo, useState } from "react";
import { DownloadSimple, Eraser } from "@phosphor-icons/react";
import type { ToolExecutorId } from "@/data/types";
import { compactJson, countText, decodeBase64, encodeBase64, formatJson } from "@/lib/tool-utils";
import { CopyButton, downloadBlob, ToolError, ToolLabel, ToolSuccess } from "./shared";

export function TextTools({ executor }: { executor: Extract<ToolExecutorId, "json-formatter" | "base64" | "word-count"> }) {
  if (executor === "json-formatter") return <JsonFormatter />;
  if (executor === "base64") return <Base64Tool />;
  return <WordCount />;
}

function JsonFormatter() {
  const [input, setInput] = useState('{"name":"工具箱","local":true,"items":["JSON","Base64"]}');
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const run = (mode: "format" | "compact" | "validate") => {
    try {
      if (mode === "validate") {
        JSON.parse(input);
        setError("");
        setStatus("JSON 格式有效，可以继续使用。");
        return;
      }
      setResult(mode === "format" ? formatJson(input) : compactJson(input));
      setError("");
      setStatus(mode === "format" ? "已格式化 JSON。" : "已压缩 JSON。 ");
    } catch (cause) {
      setResult("");
      setStatus("");
      setError(cause instanceof Error ? `JSON 无法解析：${cause.message}` : "JSON 无法解析，请检查括号和引号。 ");
    }
  };

  return <div className="tool-workspace-grid">
    <div className="tool-panel">
      <ToolLabel htmlFor="json-input">输入 JSON</ToolLabel>
      <textarea className="tool-textarea" id="json-input" onChange={(event) => { setInput(event.target.value); setStatus(""); }} value={input} />
      <div className="tool-actions"><button className="primary-button" onClick={() => run("format")} type="button">格式化</button><button className="secondary-button" onClick={() => run("compact")} type="button">压缩</button><button className="secondary-button" onClick={() => run("validate")} type="button">校验</button><button aria-label="清空 JSON" className="secondary-button" onClick={() => { setInput(""); setResult(""); setError(""); setStatus(""); }} type="button"><Eraser size={15} /> 清空</button></div>
      {error && <ToolError>{error}</ToolError>}
      {status && <ToolSuccess>{status}</ToolSuccess>}
    </div>
    <div className="tool-panel">
      <ToolLabel>处理结果</ToolLabel>
      <pre className={`result-box ${result ? "" : "muted"}`}>{result || "格式化或压缩后的 JSON 会显示在这里。"}</pre>
      <div className="tool-actions"><CopyButton onDone={() => setStatus("结果已复制到剪贴板。 ")} text={result} /><button className="secondary-button" disabled={!result} onClick={() => result && downloadBlob(new Blob([result], { type: "application/json;charset=utf-8" }), "formatted.json")} type="button"><DownloadSimple size={16} /> 下载 JSON</button></div>
    </div>
  </div>;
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

function WordCount() {
  const [input, setInput] = useState("在浏览器内统计你的文本内容。\n不会上传原始文字。");
  const stats = useMemo(() => countText(input), [input]);
  const values = [[stats.characters, "字符"], [stats.nonWhitespace, "非空白"], [stats.chineseCharacters, "中文"], [stats.words, "词语"], [stats.lines, "行数"]] as const;
  return <div className="tool-panel"><ToolLabel htmlFor="word-count-input">输入文本</ToolLabel><textarea className="tool-textarea" id="word-count-input" onChange={(event) => setInput(event.target.value)} value={input} /><div className="stats-grid">{values.map(([value, label]) => <div className="stat-box" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div><div className="tool-actions"><CopyButton text={input} /></div></div>;
}
