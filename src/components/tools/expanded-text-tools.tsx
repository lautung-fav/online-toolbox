"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Eraser, Plus } from "@phosphor-icons/react";
import {
  DEFAULT_SNOWFLAKE_EPOCH,
  type CaseConvertMode,
  type HashAlgorithm,
  type RegexHighlightNode,
  type TimestampUnit,
  assertHashFileSize,
  base64ToBytes,
  bytesToBase64,
  chmodInfo,
  convertCase,
  countExpandedText,
  dateToTimestamp,
  decodeJwt,
  decodeMorse,
  decodeSnowflake,
  decodeUnicodeEscapes,
  deduplicateLines,
  detectTimestampUnit,
  diffJsonValues,
  encodeMorse,
  encodeUnicodeEscapes,
  formatJsonDiff,
  formatJsonText,
  formatNdjsonText,
  generateMockData,
  generateUuidV4,
  hashBytes,
  hmacBytes,
  md5Bytes,
  md5Hex,
  jsonHighlightTokens,
  jsonToSchema,
  parseChmodMode,
  parseDelimitedText,
  parseJson,
  parseNdjson,
  parseUrlReference,
  regexHighlightTree,
  relativeTimestamp,
  renderAsciiTable,
  runRegexPro,
  schemaToTypeScript,
  testRegex,
  timestampToDetails,
  transformUrlText,
} from "@/lib/expanded-tool-utils";
import { HTTP_METHOD_REFERENCES, lookupHttpStatus, searchHttpReference } from "@/lib/http-reference";
import { CopyButton, DownloadButton, FilePicker, ToolError, ToolLabel, ToolSuccess, copyText, formatFileName } from "./shared";

export const EXPANDED_TOOL_IDS = [
  "json",
  "ndjson",
  "json-diff",
  "json-to-schema",
  "schema-to-ts",
  "url-encode",
  "url-parse",
  "unicode",
  "wordcount",
  "text-dedup",
  "morse",
  "case-convert",
  "hash",
  "uuid-gen",
  "timestamp",
  "jwt",
  "regex",
  "regex-pro",
  "base64-file",
  "mock-data",
  "ascii-table",
  "chmod-calc",
  "snowflake",
  "http-ref",
] as const;

type ExpandedToolId = (typeof EXPANDED_TOOL_IDS)[number];

function isExpandedToolId(toolId: string): toolId is ExpandedToolId {
  return (EXPANDED_TOOL_IDS as readonly string[]).includes(toolId);
}

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

function makeTextBlob(value: string, mime = "text/plain;charset=utf-8"): Blob | null {
  return typeof Blob === "undefined" || !value ? null : new Blob([value], { type: mime });
}

function ResultActions({ value, filename, mime = "text/plain;charset=utf-8" }: { value: string; filename: string; mime?: string }) {
  const blob = useMemo(() => makeTextBlob(value, mime), [mime, value]);
  return <div className="tool-actions"><CopyButton text={value} /><DownloadButton blob={blob} filename={filename} /></div>;
}

function ResultBox({ value, placeholder = "结果会显示在这里。" }: { value: string; placeholder?: string }) {
  return <pre className={`result-box ${value ? "" : "muted"}`}>{value || placeholder}</pre>;
}

// ticket #21a：JSON 语法高亮视图（对齐本地版 jsonHighlight 五类着色语义），React span 渲染，plain 段不包 span。
function JsonHighlightView({ value, placeholder = "结果会显示在这里。" }: { value: string; placeholder?: string }) {
  const tokens = useMemo(() => jsonHighlightTokens(value), [value]);
  return <pre className={`result-box ${value ? "" : "muted"}`}>{value ? tokens.map(({ text, kind }, index) => kind === "plain" ? <Fragment key={index}>{text}</Fragment> : <span className={`tok-${kind}`} key={index}>{text}</span>) : placeholder}</pre>;
}

function UnsupportedTool({ toolId }: { toolId: string }) {
  return <div className="tool-panel">
    <h3>此独立模块暂未覆盖「{toolId || "空 toolId"}」</h3>
    <ToolError>当前只实现文本与开发工具清单中的能力，没有为未覆盖的 toolId 伪造结果或页面。</ToolError>
    <p>可挂载的 toolId：{EXPANDED_TOOL_IDS.join("、")}。</p>
  </div>;
}

export function ExpandedTextTools({ toolId }: { toolId: string }) {
  if (!isExpandedToolId(toolId)) return <UnsupportedTool toolId={toolId} />;
  switch (toolId) {
    case "json": return <JsonTool />;
    case "ndjson": return <NdjsonTool />;
    case "json-diff": return <JsonDiffTool />;
    case "json-to-schema": return <JsonToSchemaTool />;
    case "schema-to-ts": return <SchemaToTypeScriptTool />;
    case "url-encode": return <UrlEncodeTool />;
    case "url-parse": return <UrlParseTool />;
    case "unicode": return <UnicodeTool />;
    case "wordcount": return <WordCountTool />;
    case "text-dedup": return <TextDedupTool />;
    case "morse": return <MorseTool />;
    case "case-convert": return <CaseConvertTool />;
    case "hash": return <HashTool />;
    case "uuid-gen": return <UuidGeneratorTool />;
    case "timestamp": return <TimestampTool />;
    case "jwt": return <JwtTool />;
    case "regex": return <RegexTool />;
    case "regex-pro": return <RegexProTool />;
    case "base64-file": return <Base64FileTool />;
    case "mock-data": return <MockDataTool />;
    case "ascii-table": return <AsciiTableTool />;
    case "chmod-calc": return <ChmodTool />;
    case "snowflake": return <SnowflakeTool />;
    case "http-ref": return <HttpReferenceTool />;
  }
}

function JsonTool() {
  const [input, setInput] = useState('{"name":"工具箱","local":true,"items":["JSON","NDJSON"]}');
  const [indent, setIndent] = useState<2 | 4>(2);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const inputCharacters = useMemo(() => Array.from(input).length, [input]);

  const run = (mode: "format" | "compact" | "validate") => {
    try {
      if (mode === "validate") {
        parseJson(input);
        setError("");
        setStatus("JSON 格式有效。");
        return;
      }
      // ticket #19：缩进 2/4 可选（对齐本地版 jsonfmt 的 pretty2/pretty4）。
      setResult(formatJsonText(input, mode === "compact", indent));
      setError("");
      setStatus(mode === "compact" ? "已压缩 JSON。" : `已格式化 JSON（缩进 ${indent}）。`);
    } catch (cause) {
      setResult("");
      setStatus("");
      setError(errorMessage(cause, "JSON 无法解析，请检查括号、逗号和引号。"));
    }
  };

  return <div className="tool-workspace-grid">
    <div className="tool-panel">
      <ToolLabel htmlFor="expanded-json-input">输入 JSON</ToolLabel>
      <textarea className="tool-textarea" id="expanded-json-input" onChange={(event) => { setInput(event.target.value); setStatus(""); }} value={input} />
      <ToolLabel htmlFor="expanded-json-indent">格式化缩进</ToolLabel>
      <select className="tool-select" id="expanded-json-indent" onChange={(event) => setIndent(Number(event.target.value) as 2 | 4)} value={indent}><option value={2}>2 空格</option><option value={4}>4 空格</option></select>
      <div className="tool-actions"><button className="primary-button" onClick={() => run("format")} type="button">格式化</button><button className="secondary-button" onClick={() => run("compact")} type="button">压缩</button><button className="secondary-button" onClick={() => run("validate")} type="button">校验</button><button aria-label="清空 JSON" className="secondary-button" onClick={() => { setInput(""); setResult(""); setError(""); setStatus(""); }} type="button"><Eraser size={15} /> 清空</button></div>
      {error && <ToolError>{error}</ToolError>}
      {status && <ToolSuccess>{status}</ToolSuccess>}
    </div>
    <div className="tool-panel"><div className="stats-grid"><div className="stat-box"><strong>{inputCharacters}</strong><span>输入字符数</span></div></div><ToolLabel>处理结果</ToolLabel><JsonHighlightView placeholder="格式化或压缩后的 JSON 会显示在这里。" value={result} /><ResultActions filename="formatted.json" mime="application/json;charset=utf-8" value={result} /></div>
  </div>;
}

function NdjsonTool() {
  const [input, setInput] = useState('{"id":1,"name":"Ada"}\n{"id":2,"name":"Grace"}');
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const run = (mode: "format" | "compact" | "validate") => {
    try {
      const records = parseNdjson(input);
      if (mode === "validate") {
        setResult("");
        setStatus(`校验通过，共 ${records.length} 条记录。`);
      } else {
        setResult(formatNdjsonText(input, mode === "compact"));
        setStatus(mode === "compact" ? `已压缩 ${records.length} 条记录。` : `已格式化 ${records.length} 条记录。`);
      }
      setError("");
    } catch (cause) {
      setResult("");
      setStatus("");
      setError(errorMessage(cause, "NDJSON 无法解析，请检查出错行。"));
    }
  };
  return <div className="tool-workspace-grid">
    <div className="tool-panel"><ToolLabel htmlFor="expanded-ndjson-input">每行一个 JSON 值</ToolLabel><textarea className="tool-textarea" id="expanded-ndjson-input" onChange={(event) => { setInput(event.target.value); setStatus(""); }} value={input} /><div className="tool-actions"><button className="primary-button" onClick={() => run("format")} type="button">格式化每行</button><button className="secondary-button" onClick={() => run("compact")} type="button">压缩每行</button><button className="secondary-button" onClick={() => run("validate")} type="button">校验</button></div>{error && <ToolError>{error}</ToolError>}{status && <ToolSuccess>{status}</ToolSuccess>}</div>
    <div className="tool-panel"><ToolLabel>NDJSON 结果</ToolLabel><ResultBox placeholder="处理结果会显示在这里。" value={result} /><ResultActions filename="result.ndjson" value={result} /></div>
  </div>;
}

function JsonDiffTool() {
  const [left, setLeft] = useState('{"name":"工具箱","items":[1,2]}');
  const [right, setRight] = useState('{"name":"工具箱 2","items":[1,2,3]}');
  const comparison = useMemo(() => {
    try {
      const entries = diffJsonValues(parseJson(left), parseJson(right));
      return { entries, error: "" };
    } catch (cause) {
      return { entries: [], error: errorMessage(cause, "JSON 无法解析。") };
    }
  }, [left, right]);
  const result = comparison.entries.length ? formatJsonDiff(comparison.entries) : "";
  return <div className="tool-workspace-grid">
    <div className="tool-panel"><ToolLabel htmlFor="expanded-json-diff-left">左侧 JSON</ToolLabel><textarea className="tool-textarea" id="expanded-json-diff-left" onChange={(event) => setLeft(event.target.value)} value={left} /></div>
    <div className="tool-panel"><ToolLabel htmlFor="expanded-json-diff-right">右侧 JSON</ToolLabel><textarea className="tool-textarea" id="expanded-json-diff-right" onChange={(event) => setRight(event.target.value)} value={right} /></div>
    <div className="tool-panel"><ToolLabel>差异结果</ToolLabel>{comparison.error ? <ToolError>{comparison.error}</ToolError> : <><p>{comparison.entries.length ? `发现 ${comparison.entries.length} 处差异。` : "两份 JSON 没有差异。"}</p><ResultBox placeholder="输入两份 JSON 后，差异会实时显示。" value={result} /><ResultActions filename="json-diff.txt" value={result} /></>}</div>
  </div>;
}

function JsonToSchemaTool() {
  const [input, setInput] = useState('{"name":"Ada","age":37,"tags":["developer"]}');
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const run = () => {
    try { setResult(jsonToSchema(input)); setError(""); } catch (cause) { setResult(""); setError(errorMessage(cause, "JSON 无法转换成 Schema。")); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-json-schema-input">JSON 示例</ToolLabel><textarea className="tool-textarea" id="expanded-json-schema-input" onChange={(event) => setInput(event.target.value)} value={input} /><div className="tool-actions"><button className="primary-button" onClick={run} type="button">生成 Schema</button></div>{error && <ToolError>{error}</ToolError>}<p>示例中的字段会被视为必填；数组中混合类型会生成 oneOf。</p></div><div className="tool-panel"><ToolLabel>JSON Schema</ToolLabel><ResultBox placeholder="生成后的 JSON Schema 会显示在这里。" value={result} /><ResultActions filename="schema.json" mime="application/schema+json;charset=utf-8" value={result} /></div></div>;
}

function SchemaToTypeScriptTool() {
  const [input, setInput] = useState('{"type":"object","properties":{"name":{"type":"string"},"age":{"type":"integer"}},"required":["name"]}');
  const [rootName, setRootName] = useState("Root");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const run = () => {
    try { setResult(schemaToTypeScript(input, rootName || "Root")); setError(""); } catch (cause) { setResult(""); setError(errorMessage(cause, "Schema 无法转换，请检查 JSON。")); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-schema-input">JSON Schema</ToolLabel><textarea className="tool-textarea" id="expanded-schema-input" onChange={(event) => setInput(event.target.value)} value={input} /><ToolLabel htmlFor="expanded-schema-root">根类型名称</ToolLabel><input className="tool-input" id="expanded-schema-root" onChange={(event) => setRootName(event.target.value)} value={rootName} /><div className="tool-actions"><button className="primary-button" onClick={run} type="button">生成 TypeScript</button></div>{error && <ToolError>{error}</ToolError>}<p>支持 object、array、enum、const、oneOf/anyOf 和常见 definitions。</p></div><div className="tool-panel"><ToolLabel>TypeScript</ToolLabel><ResultBox placeholder="生成的接口或类型会显示在这里。" value={result} /><ResultActions filename="schema-types.ts" value={result} /></div></div>;
}

type UrlMode = "encode-component" | "decode-component" | "encode-uri" | "decode-uri";

function UrlEncodeTool() {
  const [input, setInput] = useState("https://example.com/search?q=工具箱&lang=zh");
  const [mode, setMode] = useState<UrlMode>("encode-component");
  // ticket #19：解码时可选把 + 视为空格（对齐本地版 urlcode；默认原样保留）。
  const [plusAsSpace, setPlusAsSpace] = useState(false);
  const transformed = useMemo(() => {
    try { return { value: transformUrlText(input, mode, plusAsSpace), error: "" }; } catch (cause) { return { value: "", error: errorMessage(cause, "URL 编解码失败。") }; }
  }, [input, mode, plusAsSpace]);
  const decoding = mode.startsWith("decode");
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-url-mode">操作</ToolLabel><select className="tool-select" id="expanded-url-mode" onChange={(event) => setMode(event.target.value as UrlMode)} value={mode}><option value="encode-component">组件编码 encodeURIComponent</option><option value="decode-component">组件解码 decodeURIComponent</option><option value="encode-uri">整段 URI 编码 encodeURI</option><option value="decode-uri">整段 URI 解码 decodeURI</option></select>{decoding && <div className="tool-actions"><label><input checked={plusAsSpace} onChange={(event) => setPlusAsSpace(event.target.checked)} type="checkbox" /> 解码时把 + 视为空格</label></div>}<ToolLabel htmlFor="expanded-url-input">输入</ToolLabel><textarea className="tool-textarea" id="expanded-url-input" onChange={(event) => setInput(event.target.value)} value={input} />{transformed.error && <ToolError>{transformed.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>实时结果</ToolLabel><ResultBox placeholder="编码或解码结果会显示在这里。" value={transformed.value} /><ResultActions filename="url-result.txt" value={transformed.value} />{!transformed.error && <ToolSuccess>使用浏览器原生 URL 编解码，结果实时更新。</ToolSuccess>}</div></div>;
}

function UrlParseTool() {
  const [input, setInput] = useState("https://user:pass@example.com:8443/path?a=1&a=2#section");
  const parsed = useMemo(() => {
    try { return { value: JSON.stringify(parseUrlReference(input), null, 2), error: "" }; } catch (cause) { return { value: "", error: errorMessage(cause, "URL 无法解析。") }; }
  }, [input]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-url-parse-input">URL</ToolLabel><input className="tool-input" id="expanded-url-parse-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>也支持相对路径；相对 URL 的 origin 会留空，避免伪造绝对地址。</p>{parsed.error && <ToolError>{parsed.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>解析结果</ToolLabel><ResultBox placeholder="URL 字段会实时显示在这里。" value={parsed.value} /><ResultActions filename="url-parts.json" mime="application/json;charset=utf-8" value={parsed.value} /></div></div>;
}

function UnicodeTool() {
  const [input, setInput] = useState("工具箱 🙂");
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const result = useMemo(() => {
    try { return { value: mode === "encode" ? encodeUnicodeEscapes(input) : decodeUnicodeEscapes(input), error: "" }; } catch (cause) { return { value: "", error: errorMessage(cause, "Unicode 转换失败。") }; }
  }, [input, mode]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-unicode-mode">方向</ToolLabel><select className="tool-select" id="expanded-unicode-mode" onChange={(event) => setMode(event.target.value as "encode" | "decode")} value={mode}><option value="encode">文本 → Unicode 转义</option><option value="decode">Unicode 转义 → 文本</option></select><ToolLabel htmlFor="expanded-unicode-input">输入</ToolLabel><textarea className="tool-textarea" id="expanded-unicode-input" onChange={(event) => setInput(event.target.value)} value={input} />{result.error && <ToolError>{result.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>实时结果</ToolLabel><ResultBox placeholder="Unicode 结果会显示在这里。" value={result.value} /><ResultActions filename="unicode-result.txt" value={result.value} /></div></div>;
}

function WordCountTool() {
  const [input, setInput] = useState("在浏览器内实时统计你的文本。\n不会上传原始文字。");
  const stats = useMemo(() => countExpandedText(input), [input]);
  const values = [[stats.characters, "字符"], [stats.nonWhitespace, "非空白"], [stats.chineseCharacters, "中文"], [stats.words, "词语"], [stats.lines, "行数"], [stats.paragraphs, "段落"], [stats.bytes, "UTF-8 字节"]] as const;
  return <div className="tool-panel"><ToolLabel htmlFor="expanded-wordcount-input">输入文本</ToolLabel><textarea className="tool-textarea" id="expanded-wordcount-input" onChange={(event) => setInput(event.target.value)} value={input} /><div className="stats-grid">{values.map(([value, label]) => <div className="stat-box" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div><div className="tool-actions"><CopyButton text={input} /><DownloadButton blob={makeTextBlob(input)} filename="text.txt" /></div></div>;
}

function TextDedupTool() {
  const [input, setInput] = useState("工具箱\n工具箱\n JSON \njson\n");
  const [trim, setTrim] = useState(true);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [dropEmpty, setDropEmpty] = useState(true);
  const result = useMemo(() => deduplicateLines(input, { trim, ignoreCase, dropEmpty }), [dropEmpty, ignoreCase, input, trim]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-dedup-input">按行输入</ToolLabel><textarea className="tool-textarea" id="expanded-dedup-input" onChange={(event) => setInput(event.target.value)} value={input} /><div className="tool-actions"><label><input checked={trim} onChange={(event) => setTrim(event.target.checked)} type="checkbox" /> 去首尾空白</label><label><input checked={ignoreCase} onChange={(event) => setIgnoreCase(event.target.checked)} type="checkbox" /> 忽略大小写</label><label><input checked={dropEmpty} onChange={(event) => setDropEmpty(event.target.checked)} type="checkbox" /> 删除空行</label></div><p>共 {result.total} 行，保留 {result.kept} 行，删除 {result.removed} 行。</p></div><div className="tool-panel"><ToolLabel>去重结果</ToolLabel><ResultBox placeholder="去重后的文本会实时显示。" value={result.text} /><ResultActions filename="deduplicated.txt" value={result.text} /></div></div>;
}

function MorseTool() {
  const [input, setInput] = useState("SOS TOOLBOX!");
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const result = useMemo(() => mode === "encode" ? encodeMorse(input) : decodeMorse(input), [input, mode]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-morse-mode">方向</ToolLabel><select className="tool-select" id="expanded-morse-mode" onChange={(event) => setMode(event.target.value as "encode" | "decode")} value={mode}><option value="encode">文本 → 摩斯</option><option value="decode">摩斯 → 文本</option></select><ToolLabel htmlFor="expanded-morse-input">输入</ToolLabel><textarea className="tool-textarea" id="expanded-morse-input" onChange={(event) => setInput(event.target.value)} value={input} />{result.unsupported.length > 0 && <ToolError>未支持的字符/编码：{result.unsupported.join("、")}；对应位置使用 ? 标记，请不要把它当作准确编码。</ToolError>}</div><div className="tool-panel"><ToolLabel>结果</ToolLabel><ResultBox placeholder="摩斯结果会显示在这里。" value={result.value} /><ResultActions filename="morse.txt" value={result.value} /></div></div>;
}

function CaseConvertTool() {
  const [input, setInput] = useState("helloWorld example");
  const [mode, setMode] = useState<CaseConvertMode>("camel");
  const result = useMemo(() => convertCase(input, mode), [input, mode]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-case-mode">转换方式</ToolLabel><select className="tool-select" id="expanded-case-mode" onChange={(event) => setMode(event.target.value as CaseConvertMode)} value={mode}><option value="upper">全部大写</option><option value="lower">全部小写</option><option value="title">标题格式</option><option value="camel">camelCase</option><option value="pascal">PascalCase</option><option value="snake">snake_case</option><option value="kebab">kebab-case</option><option value="constant">CONSTANT_CASE</option></select><ToolLabel htmlFor="expanded-case-input">输入文本</ToolLabel><textarea className="tool-textarea" id="expanded-case-input" onChange={(event) => setInput(event.target.value)} value={input} /></div><div className="tool-panel"><ToolLabel>实时结果</ToolLabel><ResultBox placeholder="转换结果会显示在这里。" value={result} /><ResultActions filename="case-result.txt" value={result} /></div></div>;
}

function HashDigestRow({ algorithm, value }: { algorithm: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await copyText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // 单行复制失败保持静默，主结果区仍可手动选中复制。
    }
  };
  return <div className="match-item" style={{ alignItems: "center", display: "flex", gap: 10, justifyContent: "space-between" }}><strong style={{ flex: "0 0 auto" }}>{algorithm}</strong><code style={{ wordBreak: "break-all" }}>{value}</code><button className="secondary-button" onClick={() => void copy()} type="button">{copied ? "已复制" : "复制"}</button></div>;
}

function HashTool() {
  const [input, setInput] = useState("工具箱 · browser-local");
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>("SHA-256");
  const [hmacKey, setHmacKey] = useState("");
  const [mode, setMode] = useState<"text" | "file">("text");
  const [fileName, setFileName] = useState("");
  const [fileBytes, setFileBytes] = useState<Uint8Array<ArrayBuffer> | null>(null);
  const [fileSize, setFileSize] = useState(0);
  const [reading, setReading] = useState(false);
  const [shaResult, setShaResult] = useState<{ label: string; value: string } | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  // ticket #25：文件模式与文本模式共用算法选择、HMAC 密钥和结果面板；MD5 行两种模式都实时计算。
  const md5Result = useMemo(() => (mode === "file" ? (fileBytes ? md5Bytes(fileBytes) : "") : md5Hex(input)), [fileBytes, input, mode]);
  const sourceBytes = useMemo(() => (mode === "file" ? fileSize : new TextEncoder().encode(input).length), [fileSize, input, mode]);
  const digestLabel = hmacKey ? `HMAC-${algorithm}` : algorithm;
  // ticket #23：HMAC 密钥非空时 SHA 行输出 HMAC（WebCrypto subtle.sign），MD5 行保持普通 MD5（WebCrypto 无 HMAC-MD5）。
  const run = async () => {
    setPending(true);
    try {
      const data = mode === "file" ? fileBytes : new TextEncoder().encode(input);
      if (!data) throw new Error("请先选择要校验的文件。");
      const value = hmacKey ? await hmacBytes(algorithm, hmacKey, data) : await hashBytes(data, algorithm);
      setShaResult({ label: digestLabel, value });
      setError("");
    } catch (cause) { setShaResult(null); setError(errorMessage(cause, "Hash 计算失败。")); } finally { setPending(false); }
  };
  // ticket #25：文件校验入口——100MB 上限内全量读入内存（triage 决策：不做分块/流式），超限拒绝且不产生部分结果。
  const readFile = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileBytes(null);
    setShaResult(null);
    setError("");
    try {
      assertHashFileSize(file.size);
    } catch (cause) {
      setFileName("");
      setFileSize(0);
      setError(errorMessage(cause, "文件校验失败。"));
      return;
    }
    setFileName(file.name);
    setFileSize(file.size);
    setReading(true);
    void file.arrayBuffer().then((buffer) => {
      setFileBytes(new Uint8Array(buffer));
      setReading(false);
    }).catch((cause) => {
      setFileBytes(null);
      setReading(false);
      setError(errorMessage(cause, "无法读取本地文件。"));
    });
  };
  const switchMode = (next: "text" | "file") => {
    if (next === mode) return;
    setMode(next);
    setShaResult(null);
    setError("");
  };
  const combined = `${md5Result}${shaResult ? `\n${shaResult.value}` : ""}`;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-hash-mode">输入方式</ToolLabel><select className="tool-select" id="expanded-hash-mode" onChange={(event) => switchMode(event.target.value as "text" | "file")} value={mode}><option value="text">文本输入</option><option value="file">文件校验</option></select><ToolLabel htmlFor="expanded-hash-algorithm">算法</ToolLabel><select className="tool-select" id="expanded-hash-algorithm" onChange={(event) => setAlgorithm(event.target.value as HashAlgorithm)} value={algorithm}><option>SHA-256</option><option>SHA-1</option><option>SHA-384</option><option>SHA-512</option></select><ToolLabel htmlFor="expanded-hash-hmac-key">HMAC 密钥（可选）</ToolLabel><input className="tool-input" id="expanded-hash-hmac-key" onChange={(event) => setHmacKey(event.target.value)} value={hmacKey} />{mode === "file" ? <><FilePicker accept="*/*" label={fileName ? "重新选择本地文件" : "选择本地文件"} onChange={readFile} />{fileName && <div className="file-info"><strong>{fileName}</strong><span>{fileSize} 字节</span></div>}</> : <><ToolLabel htmlFor="expanded-hash-input">输入文本</ToolLabel><textarea className="tool-textarea" id="expanded-hash-input" onChange={(event) => setInput(event.target.value)} value={input} /></>}<div className="tool-actions"><button className="primary-button" disabled={pending || reading} onClick={() => void run()} type="button">{pending ? "计算中…" : reading ? "文件读取中…" : "计算 Hash"}</button></div>{error && <ToolError>{error}</ToolError>}<p>MD5 由内置纯 JS 实现即时计算；SHA 家族使用浏览器 Web Crypto，浏览器没有 subtle crypto 时仅显示 MD5。填写 HMAC 密钥后，SHA 行改输出 HMAC（key 与消息均按 UTF-8 编码）；MD5 行不受密钥影响——WebCrypto 不支持 HMAC-MD5。文件模式在本地读取所选文件计算（上限 100MB，超限拒绝且不产生部分结果），HMAC 的消息为文件原始字节。</p></div><div className="tool-panel"><div className="stats-grid"><div className="stat-box"><strong>{sourceBytes}</strong><span>{mode === "file" ? "文件字节数" : "输入字节数（UTF-8）"}</span></div></div><ToolLabel>摘要结果（十六进制）</ToolLabel><div className="match-list">{mode === "file" && !fileBytes ? <ResultBox placeholder={`选择本地文件后 MD5 实时显示；点击“计算 Hash”计算 ${digestLabel}。`} value="" /> : <><HashDigestRow algorithm="MD5" value={md5Result} />{shaResult ? <HashDigestRow algorithm={shaResult.label} value={shaResult.value} /> : <ResultBox placeholder={`点击“计算 Hash”计算 ${digestLabel}，MD5 已实时显示。`} value="" />}</>}</div><p>MD5 仅适合做校验/指纹，不应作为安全摘要。</p><ResultActions filename={mode === "file" ? formatFileName(fileName || "file", "hash.txt") : "hash.txt"} value={combined} /></div></div>;
}

function UuidGeneratorTool() {
  const [quantity, setQuantity] = useState(5);
  const [upperCase, setUpperCase] = useState(false);
  const [uuids, setUuids] = useState<string[]>([]);
  const [error, setError] = useState("");
  const generate = () => {
    try { setUuids(generateUuidV4(Math.min(100, Math.max(1, quantity)))); setError(""); } catch (cause) { setUuids([]); setError(errorMessage(cause, "UUID 生成失败。")); }
  };
  // ticket #19：大小写选项（对齐本地版 uuid.html 的大小写下拉；默认小写保持远程现状）。
  const displayed = useMemo(() => uuids.map((uuid) => (upperCase ? uuid.toUpperCase() : uuid)), [upperCase, uuids]);
  const result = displayed.join("\n");
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-uuid-quantity">生成数量</ToolLabel><input className="tool-input" id="expanded-uuid-quantity" max={100} min={1} onChange={(event) => setQuantity(Number(event.target.value))} type="number" value={quantity} /><ToolLabel htmlFor="expanded-uuid-case">大小写</ToolLabel><select className="tool-select" id="expanded-uuid-case" onChange={(event) => setUpperCase(event.target.value === "upper")} value={upperCase ? "upper" : "lower"}><option value="lower">小写</option><option value="upper">大写</option></select><div className="tool-actions"><button className="primary-button" onClick={generate} type="button"><Plus size={16} /> 生成 UUID v4</button></div>{error && <ToolError>{error}</ToolError>}<p>随机性来自当前浏览器的 crypto.randomUUID 或 getRandomValues。</p></div><div className="tool-panel"><ToolLabel>生成结果（{displayed.length}）</ToolLabel>{displayed.length ? <div className="match-list">{displayed.map((uuid) => <code className="match-item" key={uuid}>{uuid}</code>)}</div> : <ResultBox placeholder="点击“生成 UUID”开始。" value="" />}<ResultActions filename="uuids.txt" value={result} /></div></div>;
}

function TimestampTool() {
  const [timestamp, setTimestamp] = useState("0");
  const [dateValue, setDateValue] = useState("1970-01-01T00:00");
  const [unit, setUnit] = useState<"auto" | TimestampUnit>("auto");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const resolveUnit = (value: number): TimestampUnit => (unit === "auto" ? detectTimestampUnit(value) : unit);
  // ticket #19：对齐本地版 timestamp.html——自动识别单位、「填入当前」、本地时间 zh-CN、相对时间、反向输出秒+毫秒+ISO、两侧同填分别显示。
  const run = () => {
    const rows: string[] = [];
    try {
      const raw = timestamp.trim();
      if (raw) {
        const value = Number(raw);
        const details = timestampToDetails(value, resolveUnit(value));
        const localText = new Date(details.milliseconds).toLocaleString("zh-CN", { hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
        rows.push(`本地时间：${localText}`);
        rows.push(`UTC（ISO 8601）：${details.iso}`);
        rows.push(`相对当前：${relativeTimestamp(details.milliseconds)}`);
        rows.push(`毫秒时间戳：${details.milliseconds}`);
      }
    } catch (cause) {
      setResult("");
      setError(errorMessage(cause, "时间戳无效。"));
      return;
    }
    try {
      if (dateValue) {
        const milliseconds = dateToTimestamp(dateValue, "milliseconds");
        rows.push(`日期 → 时间戳（秒）：${dateToTimestamp(dateValue, "seconds")}`);
        rows.push(`日期 → 时间戳（毫秒）：${milliseconds}`);
        rows.push(`日期 → UTC（ISO 8601）：${new Date(milliseconds).toISOString()}`);
      }
    } catch (cause) {
      setResult("");
      setError(errorMessage(cause, "日期时间无效。"));
      return;
    }
    setError("");
    setResult(rows.length ? rows.join("\n") : "输入时间戳或选择日期时间即可换算。");
  };
  const fillNow = () => {
    const seconds = String(Math.floor(Date.now() / 1000));
    setTimestamp(seconds);
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><h3>时间戳 → 日期</h3><ToolLabel htmlFor="expanded-timestamp-value">时间戳</ToolLabel><input className="tool-input" id="expanded-timestamp-value" onChange={(event) => setTimestamp(event.target.value)} type="number" value={timestamp} /><ToolLabel htmlFor="expanded-timestamp-unit">单位</ToolLabel><select className="tool-select" id="expanded-timestamp-unit" onChange={(event) => setUnit(event.target.value as "auto" | TimestampUnit)} value={unit}><option value="auto">自动识别（绝对值 ≥ 1e11 视为毫秒）</option><option value="seconds">秒</option><option value="milliseconds">毫秒</option></select><div className="tool-actions"><button className="primary-button" onClick={run} type="button">转换为日期</button><button className="secondary-button" onClick={fillNow} type="button">填入当前</button></div></div><div className="tool-panel"><h3>日期 → 时间戳</h3><ToolLabel htmlFor="expanded-timestamp-date">本地日期时间</ToolLabel><input className="tool-input" id="expanded-timestamp-date" onChange={(event) => setDateValue(event.target.value)} type="datetime-local" value={dateValue} /><div className="tool-actions"><button className="secondary-button" onClick={run} type="button">转换为时间戳</button></div><p>datetime-local 按当前设备时区解释；两侧同填时结果会分别显示。</p></div><div className="tool-panel"><ToolLabel>结果</ToolLabel><ResultBox placeholder="转换结果会显示在这里。" value={result} />{error && <ToolError>{error}</ToolError>}<ResultActions filename="timestamp-result.txt" value={result} /></div></div>;
}

function JwtTool() {
  const [input, setInput] = useState("");
  const decoded = useMemo(() => {
    if (!input.trim()) return { value: null, error: "" };
    try { return { value: decodeJwt(input), error: "" }; } catch (cause) { return { value: null, error: errorMessage(cause, "JWT 无法解码。") }; }
  }, [input]);
  const output = decoded.value ? JSON.stringify({ header: decoded.value.header, payload: decoded.value.payload }, null, 2) : "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-jwt-input">JWT</ToolLabel><textarea className="tool-textarea" id="expanded-jwt-input" onChange={(event) => setInput(event.target.value)} placeholder="粘贴三段式 JWT，不会离开当前浏览器。" value={input} />{decoded.error && <ToolError>{decoded.error}</ToolError>}<p>此工具只做 Base64URL 解码和 JSON 解析，不验证签名、不代表令牌可信。</p></div><div className="tool-panel"><ToolLabel>Header / Payload</ToolLabel><ResultBox placeholder="粘贴 JWT 后显示解码结果。" value={output} />{decoded.value && <p>{decoded.value.expiresAt === null ? "未发现 exp 字段。" : decoded.value.isExpired ? "exp 已过期（仅按本机时间判断）。" : "exp 尚未过期（仅按本机时间判断）。"}</p>}<ResultActions filename="jwt-decoded.json" mime="application/json;charset=utf-8" value={output} /></div></div>;
}

function RegexMatches({ matches }: { matches: ReturnType<typeof testRegex>["matches"] }) {
  if (!matches.length) return <ResultBox placeholder="没有匹配结果。" value="" />;
  return <div className="match-list">{matches.map((match, index) => <div className="match-item" key={`${match.index}-${index}`}><strong>{match.value || "（空匹配）"}</strong><span> · 位置 {match.index}</span>{match.captures.length > 0 && <small>捕获组：{JSON.stringify(match.captures)}</small>}</div>)}</div>;
}

// ticket #21b：高亮树递归渲染（整匹配 mark + 捕获组按组序号 4 色循环），嵌套组由 DOM 层级自然叠加，未参与匹配的组不产生节点。
function renderRegexHighlightNode(node: RegexHighlightNode, key: string): ReactNode {
  const content = node.children ? node.children.map((child, index) => renderRegexHighlightNode(child, `${key}-${index}`)) : node.text;
  if (node.kind === "plain") return <Fragment key={key}>{node.text}</Fragment>;
  if (node.kind === "match") return <mark className="regex-match-hl" key={key}>{content}</mark>;
  return <span className={`regex-group-hl-${((node.groupIndex ?? 1) - 1) % 4 + 1}`} key={key}>{content}</span>;
}

function RegexHighlightPreview({ nodes }: { nodes: RegexHighlightNode[] }) {
  return <div className="result-box" style={{ wordBreak: "break-all" }}>{nodes.map((node, index) => renderRegexHighlightNode(node, `hl-${index}`))}</div>;
}

function RegexTool() {
  const [pattern, setPattern] = useState("工具(箱|包)");
  const [flags, setFlags] = useState("g");
  const [input, setInput] = useState("欢迎使用工具箱。这个工具包只在浏览器中运行。");
  const tested = useMemo(() => {
    try { return { value: testRegex(pattern, flags, input), error: "" }; } catch (cause) { return { value: null, error: errorMessage(cause, "正则表达式无效。") }; }
  }, [flags, input, pattern]);
  const resultText = tested.value?.matches.map((match) => match.value).join("\n") ?? "";
  // ticket #21b：高亮预览从结果面板移到输入侧（textarea 下方），实时更新；保留 #19 的 2000 条上限行为。
  const highlightTree = useMemo(() => (tested.value ? regexHighlightTree(input, tested.value.matches) : []), [input, tested.value]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><div><ToolLabel htmlFor="expanded-regex-pattern">表达式</ToolLabel><input className="tool-input" id="expanded-regex-pattern" onChange={(event) => setPattern(event.target.value)} value={pattern} /></div><div><ToolLabel htmlFor="expanded-regex-flags">Flags</ToolLabel><input className="tool-input" id="expanded-regex-flags" onChange={(event) => setFlags(event.target.value)} value={flags} /></div></div><ToolLabel htmlFor="expanded-regex-input">测试文本</ToolLabel><textarea className="tool-textarea" id="expanded-regex-input" onChange={(event) => setInput(event.target.value)} value={input} />{!tested.error && input ? <><ToolLabel>匹配高亮</ToolLabel><RegexHighlightPreview nodes={highlightTree} /></> : null}{tested.error && <ToolError>{tested.error}</ToolError>}<p>默认自动加入 g 以展示全部匹配；输入变化后高亮与结果实时更新。</p></div><div className="tool-panel"><ToolLabel>匹配结果（{tested.value?.matches.length ?? 0}{tested.value?.capped ? "，已达上限 2000，超出部分未显示" : ""}）</ToolLabel>{tested.value && <RegexMatches matches={tested.value.matches} />}<ResultActions filename="regex-matches.txt" value={resultText} /></div></div>;
}

function RegexProTool() {
  const [pattern, setPattern] = useState("\\b[A-Z][a-z]+\\b");
  const [flags, setFlags] = useState("g");
  const [input, setInput] = useState("Ada writes TypeScript. Grace reviews Code.");
  const [replacement, setReplacement] = useState("<$&>");
  const tested = useMemo(() => {
    try { return { value: runRegexPro(pattern, flags, input, replacement), error: "" }; } catch (cause) { return { value: null, error: errorMessage(cause, "正则表达式无效。") }; }
  }, [flags, input, pattern, replacement]);
  const matches = tested.value?.matches.map((match) => match.value).join("\n") ?? "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><div><ToolLabel htmlFor="expanded-regex-pro-pattern">表达式</ToolLabel><input className="tool-input" id="expanded-regex-pro-pattern" onChange={(event) => setPattern(event.target.value)} value={pattern} /></div><div><ToolLabel htmlFor="expanded-regex-pro-flags">Flags</ToolLabel><input className="tool-input" id="expanded-regex-pro-flags" onChange={(event) => setFlags(event.target.value)} value={flags} /></div></div><ToolLabel htmlFor="expanded-regex-pro-input">原文本</ToolLabel><textarea className="tool-textarea" id="expanded-regex-pro-input" onChange={(event) => setInput(event.target.value)} value={input} /><ToolLabel htmlFor="expanded-regex-pro-replacement">替换文本</ToolLabel><input className="tool-input" id="expanded-regex-pro-replacement" onChange={(event) => setReplacement(event.target.value)} value={replacement} />{tested.error && <ToolError>{tested.error}</ToolError>}<p>支持 JavaScript String.replace 占位符，如 $&、$1 和 $&lt;name&gt;。</p></div><div className="tool-panel"><ToolLabel>替换预览</ToolLabel><ResultBox placeholder="替换结果会实时显示。" value={tested.value?.replaced ?? ""} /><ToolLabel>匹配项</ToolLabel><ResultBox placeholder="没有匹配项。" value={matches} /><ResultActions filename="regex-replaced.txt" value={tested.value?.replaced ?? ""} /></div></div>;
}

function Base64FileTool() {
  const [fileName, setFileName] = useState("");
  const [fileType, setFileType] = useState("application/octet-stream");
  const [encoded, setEncoded] = useState("");
  const [decodeInput, setDecodeInput] = useState("");
  const [decodeName, setDecodeName] = useState("decoded.bin");
  const [decodeType, setDecodeType] = useState("application/octet-stream");
  const [decodedBlob, setDecodedBlob] = useState<Blob | null>(null);
  const [error, setError] = useState("");

  const readFile = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    void file.arrayBuffer().then((buffer) => {
      setFileName(file.name);
      setFileType(file.type || "application/octet-stream");
      setEncoded(bytesToBase64(new Uint8Array(buffer)));
      setError("");
    }).catch((cause) => setError(errorMessage(cause, "无法读取本地文件。")));
  };
  const decode = () => {
    try {
      const bytes = base64ToBytes(decodeInput);
      setDecodedBlob(new Blob([bytes.buffer as ArrayBuffer], { type: decodeType || "application/octet-stream" }));
      setError("");
    } catch (cause) {
      setDecodedBlob(null);
      setError(errorMessage(cause, "Base64 文件内容无效。"));
    }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><h3>文件 → Base64</h3><FilePicker accept="*/*" label={fileName ? "重新选择本地文件" : "选择本地文件"} onChange={readFile} />{fileName && <div className="file-info"><strong>{fileName}</strong><span>{fileType}</span></div>}<ToolLabel htmlFor="expanded-base64-file-output">Base64 文本</ToolLabel><textarea className="tool-textarea" id="expanded-base64-file-output" onChange={(event) => setEncoded(event.target.value)} value={encoded} />{encoded && <ResultActions filename="file.base64.txt" value={encoded} />}</div><div className="tool-panel"><h3>Base64 → 文件</h3><ToolLabel htmlFor="expanded-base64-file-input">Base64 文本</ToolLabel><textarea className="tool-textarea" id="expanded-base64-file-input" onChange={(event) => { setDecodeInput(event.target.value); setDecodedBlob(null); }} value={decodeInput} /><div className="field-grid"><div><ToolLabel htmlFor="expanded-base64-file-name">文件名</ToolLabel><input className="tool-input" id="expanded-base64-file-name" onChange={(event) => setDecodeName(event.target.value)} value={decodeName} /></div><div><ToolLabel htmlFor="expanded-base64-file-type">MIME 类型</ToolLabel><input className="tool-input" id="expanded-base64-file-type" onChange={(event) => setDecodeType(event.target.value)} value={decodeType} /></div></div><div className="tool-actions"><button className="primary-button" onClick={decode} type="button">解码并准备下载</button></div>{error && <ToolError>{error}</ToolError>}<DownloadButton blob={decodedBlob} filename={decodeName || "decoded.bin"} /></div></div>;
}

function MockDataTool() {
  const [schema, setSchema] = useState('{"type":"object","properties":{"id":{"type":"integer","minimum":1,"maximum":999},"email":{"type":"string","format":"email"},"active":{"type":"boolean"}}}');
  const [quantity, setQuantity] = useState(1);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const run = () => {
    try { const values = generateMockData(schema, Math.min(100, Math.max(1, quantity))); setResult(JSON.stringify(values.length === 1 ? values[0] : values, null, 2)); setError(""); } catch (cause) { setResult(""); setError(errorMessage(cause, "Schema 无法生成 Mock 数据。")); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-mock-schema">JSON Schema</ToolLabel><textarea className="tool-textarea" id="expanded-mock-schema" onChange={(event) => setSchema(event.target.value)} value={schema} /><ToolLabel htmlFor="expanded-mock-quantity">生成数量</ToolLabel><input className="tool-input" id="expanded-mock-quantity" max={100} min={1} onChange={(event) => setQuantity(Number(event.target.value))} type="number" value={quantity} /><div className="tool-actions"><button className="primary-button" onClick={run} type="button"><Plus size={16} /> 生成 Mock JSON</button></div>{error && <ToolError>{error}</ToolError>}<p>支持常见 type、enum、const、examples、oneOf/anyOf、数组边界和常见字符串 format。</p></div><div className="tool-panel"><ToolLabel>Mock 结果</ToolLabel><ResultBox placeholder="生成的示例 JSON 会显示在这里。" value={result} /><ResultActions filename="mock-data.json" mime="application/json;charset=utf-8" value={result} /></div></div>;
}

function AsciiTableTool() {
  const [input, setInput] = useState("Name,Role\nAda,Developer\nGrace,Reviewer");
  const [delimiter, setDelimiter] = useState(",");
  const [hasHeader, setHasHeader] = useState(true);
  const result = useMemo(() => {
    try { return { value: renderAsciiTable(parseDelimitedText(input, delimiter), hasHeader), error: "" }; } catch (cause) { return { value: "", error: errorMessage(cause, "表格无法解析。") }; }
  }, [delimiter, hasHeader, input]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-ascii-delimiter">分隔符</ToolLabel><select className="tool-select" id="expanded-ascii-delimiter" onChange={(event) => setDelimiter(event.target.value)} value={delimiter}><option value=",">逗号 CSV</option><option value="\t">Tab TSV</option><option value="|">竖线</option><option value=";">分号</option></select><ToolLabel htmlFor="expanded-ascii-input">表格数据</ToolLabel><textarea className="tool-textarea" id="expanded-ascii-input" onChange={(event) => setInput(event.target.value)} value={input} /><label><input checked={hasHeader} onChange={(event) => setHasHeader(event.target.checked)} type="checkbox" /> 第一行是表头</label>{result.error && <ToolError>{result.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>ASCII 表格</ToolLabel><ResultBox placeholder="表格结果会实时显示。" value={result.value} /><ResultActions filename="table.txt" value={result.value} /></div></div>;
}

function ChmodTool() {
  const [input, setInput] = useState("755");
  const result = useMemo(() => {
    try { return { value: chmodInfo(parseChmodMode(input)), error: "" }; } catch (cause) { return { value: null, error: errorMessage(cause, "权限格式无效。") }; }
  }, [input]);
  const output = result.value ? JSON.stringify(result.value, null, 2) : "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-chmod-input">八进制或符号权限</ToolLabel><input className="tool-input" id="expanded-chmod-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>例如 755、0755、rwxr-xr-x 或带 setuid/sticky 的 4755。</p>{result.error && <ToolError>{result.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>权限解析</ToolLabel><ResultBox placeholder="权限结果会实时显示。" value={output} /><ResultActions filename="chmod-result.json" mime="application/json;charset=utf-8" value={output} /></div></div>;
}

function SnowflakeTool() {
  const [input, setInput] = useState("1457098189516036100");
  const [epoch, setEpoch] = useState(String(DEFAULT_SNOWFLAKE_EPOCH));
  const result = useMemo(() => {
    try { return { value: decodeSnowflake(input, Number(epoch)), error: "" }; } catch (cause) { return { value: null, error: errorMessage(cause, "Snowflake ID 无法解析。") }; }
  }, [epoch, input]);
  const output = result.value ? JSON.stringify(result.value, null, 2) : "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-snowflake-input">Snowflake ID</ToolLabel><input className="tool-input" id="expanded-snowflake-input" onChange={(event) => setInput(event.target.value)} value={input} /><ToolLabel htmlFor="expanded-snowflake-epoch">Epoch（毫秒）</ToolLabel><input className="tool-input" id="expanded-snowflake-epoch" onChange={(event) => setEpoch(event.target.value)} type="number" value={epoch} /><p>默认使用 Twitter Snowflake epoch；可替换为你的系统 epoch。</p>{result.error && <ToolError>{result.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>字段解析</ToolLabel><ResultBox placeholder="Snowflake 字段会实时显示。" value={output} /><ResultActions filename="snowflake.json" mime="application/json;charset=utf-8" value={output} /></div></div>;
}

function HttpReferenceTool() {
  const [query, setQuery] = useState("");
  const [statusCode, setStatusCode] = useState("404");
  const [method, setMethod] = useState("GET");
  const results = useMemo(() => searchHttpReference(query), [query]);
  const status = lookupHttpStatus(Number(statusCode));
  const methodInfo = HTTP_METHOD_REFERENCES.find((entry) => entry.method === method);
  const summary = status ? `${status.code} ${status.phrase}\n${status.description}` : "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expanded-http-query">搜索状态码或方法</ToolLabel><input className="tool-input" id="expanded-http-query" onChange={(event) => setQuery(event.target.value)} placeholder="例如 429、Not Found、GET" value={query} /><ToolLabel htmlFor="expanded-http-status">状态码查询</ToolLabel><input className="tool-input" id="expanded-http-status" max={599} min={100} onChange={(event) => setStatusCode(event.target.value)} type="number" value={statusCode} />{status ? <div className="file-info"><strong>{status.code} {status.phrase}</strong><span>{status.category}</span></div> : <ToolError>没有这个常见状态码的本地参考条目。</ToolError>}<ToolLabel htmlFor="expanded-http-method">方法参考</ToolLabel><select className="tool-select" id="expanded-http-method" onChange={(event) => setMethod(event.target.value)} value={method}>{HTTP_METHOD_REFERENCES.map((entry) => <option key={entry.method} value={entry.method}>{entry.method}</option>)}</select>{methodInfo && <p>{methodInfo.description} 安全：{methodInfo.safe ? "是" : "否"}；幂等：{methodInfo.idempotent ? "是" : "否"}。</p>}</div><div className="tool-panel"><ToolLabel>匹配状态码（{results.statuses.length}）</ToolLabel>{results.statuses.length ? <div className="match-list">{results.statuses.map((entry) => <div className="match-item" key={entry.code}><strong>{entry.code} {entry.phrase}</strong><span> · {entry.description}</span></div>)}</div> : <ResultBox placeholder="没有匹配的状态码。" value="" />}<ToolLabel>匹配方法（{results.methods.length}）</ToolLabel>{results.methods.length ? <div className="match-list">{results.methods.map((entry) => <div className="match-item" key={entry.method}><strong>{entry.method}</strong><span> · 安全 {entry.safe ? "是" : "否"} · 幂等 {entry.idempotent ? "是" : "否"}</span></div>)}</div> : <ResultBox placeholder="没有匹配的方法。" value="" />}<ResultActions filename="http-reference.txt" value={summary} /></div></div>;
}
