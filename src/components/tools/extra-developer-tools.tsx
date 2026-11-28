"use client";

import { useMemo, useState } from "react";
import { Code, MagnifyingGlass, WarningCircle } from "@phosphor-icons/react";
import {
  analyzeIp,
  cronNextOccurrences,
  describeCron,
  diffLines,
  dockerComposeYaml,
  dockerRunCommand,
  estimateLlmTokens,
  formatCode,
  formatXml,
  generateGitignore,
  hexToTextLenient,
  markdownToWechat,
  parseUserAgent,
  searchEmoji,
  textToHex,
  tokenizeRegex,
  validateJsonSchema,
  validateXml,
} from "@/lib/extra-developer-utils";
import { CopyButton, ToolError, ToolLabel, ToolSuccess } from "./shared";

const panelClass = "tool-workspace-grid";

export function ExtraDeveloperTools({ toolId }: { toolId: string }) {
  switch (toolId) {
    case "diff": return <DiffTool />;
    case "schema-validator": return <SchemaValidatorTool />;
    case "cron": return <CronTool />;
    case "regex-railroad": return <RegexRailroadTool />;
    case "md2wechat":
    case "md-editor": return <MarkdownTool />;
    case "code-format": return <CodeFormatTool />;
    case "hex-text": return <HexTextTool />;
    case "llm-token": return <LlmTokenTool />;
    case "xml": return <XmlTool />;
    case "ua-parse": return <UserAgentTool />;
    case "ip-tools": return <IpTool />;
    case "og-preview": return <OgPreviewTool />;
    case "emoji-search": return <EmojiTool />;
    case "gitignore": return <GitignoreTool />;
    case "docker-run-compose": return <DockerTool />;
    default: return <ToolError>此开发者工具尚未在 ExtraDeveloperTools 中覆盖：{toolId}</ToolError>;
  }
}

function DiffTool() {
  const [left, setLeft] = useState("const answer = 41;\nconsole.log(answer);");
  const [right, setRight] = useState("const answer = 42;\nconsole.log(answer);\nconsole.log('done');");
  const leftLines = useMemo(() => left.replace(/\r\n?/gu, "\n").split("\n").length, [left]);
  const rightLines = useMemo(() => right.replace(/\r\n?/gu, "\n").split("\n").length, [right]);
  // ticket #19：对齐本地版 textdiff——单侧 >1200 行暂停、统计新增/删除/相同、视图上限 400 行。
  const paused = leftLines > 1200 || rightLines > 1200;
  const result = useMemo(() => (paused ? [] : diffLines(left, right)), [left, paused, right]);
  const stats = {
    added: result.filter((line) => line.kind === "added").length,
    removed: result.filter((line) => line.kind === "removed").length,
    same: result.filter((line) => line.kind === "same").length,
  };
  const VIEW_LIMIT = 400;
  const visible = result.slice(0, VIEW_LIMIT);
  const copy = result.map((line) => `${line.kind === "added" ? "+" : line.kind === "removed" ? "-" : " "}${line.text}`).join("\n");
  return <div className={panelClass}>
    <div className="tool-panel"><ToolLabel htmlFor="extra-diff-left">原文本</ToolLabel><textarea className="tool-textarea" id="extra-diff-left" onChange={(event) => setLeft(event.target.value)} value={left} /></div>
    <div className="tool-panel"><ToolLabel htmlFor="extra-diff-right">新文本</ToolLabel><textarea className="tool-textarea" id="extra-diff-right" onChange={(event) => setRight(event.target.value)} value={right} /></div>
    <div className="tool-panel tool-panel-wide">{paused ? <ToolError>单侧超过 1200 行，已暂停对比；请精简文本后再试。</ToolError> : <><div className="stats-grid"><div className="stat-box"><strong>{stats.added}</strong><span>新增行</span></div><div className="stat-box"><strong>{stats.removed}</strong><span>删除行</span></div><div className="stat-box"><strong>{stats.same}</strong><span>相同行</span></div></div><ToolLabel>行级差异{result.length > visible.length ? `（显示前 ${VIEW_LIMIT} 行，共 ${result.length} 行）` : ""}</ToolLabel><div className="diff-result">{visible.map((line, index) => <div className={`diff-line ${line.kind}`} key={`${line.kind}-${index}-${line.text}`}><span>{line.kind === "added" ? "+" : line.kind === "removed" ? "−" : " "}</span><code>{line.text || " "}</code></div>)}</div></>}<div className="tool-actions"><CopyButton text={paused ? "" : copy} /></div></div>
  </div>;
}

function SchemaValidatorTool() {
  const [input, setInput] = useState('{"name":"Ada","age":36}');
  const [schema, setSchema] = useState('{"type":"object","required":["name"],"properties":{"name":{"type":"string"},"age":{"type":"integer","minimum":0}}}');
  const issues = useMemo(() => validateJsonSchema(input, schema), [input, schema]);
  return <div className={panelClass}><div className="tool-panel"><ToolLabel htmlFor="extra-schema-input">待校验 JSON</ToolLabel><textarea className="tool-textarea" id="extra-schema-input" onChange={(event) => setInput(event.target.value)} value={input} /></div><div className="tool-panel"><ToolLabel htmlFor="extra-schema-schema">JSON Schema（常用子集）</ToolLabel><textarea className="tool-textarea" id="extra-schema-schema" onChange={(event) => setSchema(event.target.value)} value={schema} /></div><div className="tool-panel tool-panel-wide"><ToolLabel>校验结果</ToolLabel>{issues.length ? <div className="match-list">{issues.map((issue, index) => <div className="match-item" key={`${issue.path}-${index}`}><strong>{issue.path}</strong>：{issue.message}</div>)}</div> : <ToolSuccess>校验通过，输入符合当前 schema 支持的规则。</ToolSuccess>}</div></div>;
}

function CronTool() {
  const [expression, setExpression] = useState("*/5 * * * *");
  const result = useMemo(() => {
    try { return { description: describeCron(expression), occurrences: cronNextOccurrences(expression) }; } catch (error) { return { description: "", error: error instanceof Error ? error.message : "cron 表达式无效" }; }
  }, [expression]);
  return <div className={panelClass}><div className="tool-panel"><ToolLabel htmlFor="extra-cron">五段 cron 表达式</ToolLabel><input className="tool-input" id="extra-cron" onChange={(event) => setExpression(event.target.value)} value={expression} /><p>格式：分 时 日 月 周；按本机时区计算下一次执行时间。</p>{result.error ? <ToolError>{result.error}</ToolError> : <ToolSuccess>{result.description}</ToolSuccess>}</div><div className="tool-panel"><ToolLabel>未来执行时间</ToolLabel>{result.occurrences?.map((occurrence) => <div className="match-item" key={occurrence.date.toISOString()}>{occurrence.text}</div>) ?? <div className="result-box muted">修正表达式后显示。</div>}</div></div>;
}

function RegexRailroadTool() {
  const [pattern, setPattern] = useState("^(foo|bar)+\\d{2}$");
  const tokens = useMemo(() => tokenizeRegex(pattern), [pattern]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="extra-regex-railroad">正则表达式</ToolLabel><input className="tool-input" id="extra-regex-railroad" onChange={(event) => setPattern(event.target.value)} value={pattern} /><p>这里提供可读的正则 token 流，帮助检查分组、转义和量词；不执行网络请求。</p></div><div className="tool-panel tool-panel-wide"><ToolLabel>Token 流</ToolLabel><div className="regex-token-flow">{tokens.length ? tokens.map((token, index) => <span className={`regex-token ${token.type}`} key={`${token.value}-${index}`}><small>{token.type}</small>{token.value}</span>) : <span className="result-box muted">请输入正则表达式。</span>}</div></div></div>;
}

function MarkdownTool() {
  const [markdown, setMarkdown] = useState("# 标题\n\n**加粗** 和 *强调*。\n\n- 第一项\n- 第二项");
  const result = useMemo(() => markdownToWechat(markdown), [markdown]);
  return <div className={panelClass}><div className="tool-panel"><ToolLabel htmlFor="extra-markdown">Markdown</ToolLabel><textarea className="tool-textarea" id="extra-markdown" onChange={(event) => setMarkdown(event.target.value)} value={markdown} /><p>转换在浏览器内完成；图片不会自动上传。</p></div><div className="tool-panel"><ToolLabel>公众号 HTML 预览</ToolLabel><div className="markdown-preview" dangerouslySetInnerHTML={{ __html: result.html }} /><div className="tool-actions"><CopyButton text={result.html} /></div>{result.warnings.map((warning) => <p className="tool-warning" key={warning}><WarningCircle size={15} />{warning}</p>)}</div></div>;
}

function CodeFormatTool() {
  const [language, setLanguage] = useState("json");
  const [source, setSource] = useState('{"name":"toolbox","items":[1,2,3]}');
  const result = useMemo(() => { try { return { value: formatCode(source, language) }; } catch (error) { return { error: error instanceof Error ? error.message : "格式化失败" }; } }, [language, source]);
  return <div className={panelClass}><div className="tool-panel"><div className="field-grid"><div><ToolLabel htmlFor="extra-code-language">语言</ToolLabel><select className="tool-select" id="extra-code-language" onChange={(event) => setLanguage(event.target.value)} value={language}><option value="json">JSON</option><option value="javascript">JavaScript</option><option value="typescript">TypeScript</option><option value="css">CSS</option><option value="xml">XML / HTML</option></select></div></div><ToolLabel htmlFor="extra-code-source">源代码</ToolLabel><textarea className="tool-textarea" id="extra-code-source" onChange={(event) => setSource(event.target.value)} value={source} /></div><div className="tool-panel"><ToolLabel>格式化结果</ToolLabel>{result.error ? <ToolError>{result.error}</ToolError> : <pre className="result-box">{result.value}</pre>}<div className="tool-actions"><CopyButton text={result.value ?? ""} /></div></div></div>;
}

function HexTextTool() {
  const [hex, setHex] = useState("E5 B7 A5 E5 85 B7 E7 AE B1");
  const [text, setText] = useState("工具箱");
  // ticket #19：对齐本地版 hexconv——大小写选项、奇数半字节警告忽略、输出字节数。
  const [upperCase, setUpperCase] = useState(false);
  const decoded = useMemo(() => hexToTextLenient(hex), [hex]);
  const decodedBytes = useMemo(() => new TextEncoder().encode(decoded.text).length, [decoded.text]);
  const encoded = useMemo(() => textToHex(text, upperCase ? "upper" : "lower"), [text, upperCase]);
  return <div className={panelClass}><div className="tool-panel"><ToolLabel htmlFor="extra-hex">十六进制 → 文本</ToolLabel><textarea className="tool-textarea" id="extra-hex" onChange={(event) => setHex(event.target.value)} value={hex} />{decoded.droppedNibble && <ToolError>十六进制字符数为奇数，已忽略末尾半字节。</ToolError>}<pre className="result-box">{decoded.text}</pre><div className="stats-grid"><div className="stat-box"><strong>{decodedBytes}</strong><span>解码字节数（UTF-8）</span></div></div><div className="tool-actions"><CopyButton text={decoded.text} /></div></div><div className="tool-panel"><ToolLabel htmlFor="extra-text">文本 → 十六进制</ToolLabel><textarea className="tool-textarea" id="extra-text" onChange={(event) => setText(event.target.value)} value={text} /><ToolLabel htmlFor="extra-hex-case">输出大小写</ToolLabel><select className="tool-select" id="extra-hex-case" onChange={(event) => setUpperCase(event.target.value === "upper")} value={upperCase ? "upper" : "lower"}><option value="lower">小写</option><option value="upper">大写</option></select><pre className="result-box">{encoded}</pre><div className="tool-actions"><CopyButton text={encoded} /></div></div></div>;
}

function LlmTokenTool() {
  const [text, setText] = useState("请总结下面这段文本，并列出三个要点。\n在线工具箱在浏览器中处理输入。");
  const stats = useMemo(() => estimateLlmTokens(text), [text]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="extra-llm-token">文本</ToolLabel><textarea className="tool-textarea" id="extra-llm-token" onChange={(event) => setText(event.target.value)} value={text} /><p>这是按中英文字符比例估算的 token 数，不代表某个模型的精确 tokenizer。</p></div><div className="tool-panel"><ToolLabel>估算结果</ToolLabel><div className="metric-grid"><div><strong>{stats.tokens}</strong><span>估算 tokens</span></div><div><strong>{stats.characters}</strong><span>字符数</span></div><div><strong>{stats.words}</strong><span>空格分词数</span></div></div></div></div>;
}

function XmlTool() {
  const [source, setSource] = useState("<root><item id=\"1\">hello</item></root>");
  const result = useMemo(() => ({ formatted: formatXml(source), errors: validateXml(source) }), [source]);
  return <div className={panelClass}><div className="tool-panel"><ToolLabel htmlFor="extra-xml">XML</ToolLabel><textarea className="tool-textarea" id="extra-xml" onChange={(event) => setSource(event.target.value)} value={source} /></div><div className="tool-panel"><ToolLabel>格式化与校验</ToolLabel>{result.errors.length ? <div className="match-list">{result.errors.map((error) => <div className="match-item" key={error}>{error}</div>)}</div> : <ToolSuccess>标签结构完整。</ToolSuccess>}<pre className="result-box">{result.formatted}</pre><div className="tool-actions"><CopyButton text={result.formatted} /></div></div></div>;
}

function UserAgentTool() {
  const [userAgent, setUserAgent] = useState("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36");
  const info = useMemo(() => parseUserAgent(userAgent), [userAgent]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="extra-ua">User-Agent</ToolLabel><textarea className="tool-textarea" id="extra-ua" onChange={(event) => setUserAgent(event.target.value)} value={userAgent} /></div><div className="tool-panel"><ToolLabel>解析结果</ToolLabel><div className="key-value-list"><div><span>浏览器</span><strong>{info.browser} {info.browserVersion}</strong></div><div><span>操作系统</span><strong>{info.operatingSystem}</strong></div><div><span>设备</span><strong>{info.device}</strong></div></div></div></div>;
}

function IpTool() {
  const [input, setInput] = useState("192.168.1.20");
  const info = useMemo(() => analyzeIp(input), [input]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="extra-ip">IPv4 / IPv6</ToolLabel><input className="tool-input" id="extra-ip" onChange={(event) => setInput(event.target.value)} value={input} /><p>只分析你输入的地址，不会查询公网或发送网络请求。</p></div><div className="tool-panel"><ToolLabel>分析结果</ToolLabel>{info.kind === "invalid" ? <ToolError>不是当前工具支持的 IPv4 或 IPv6 格式。</ToolError> : <div className="key-value-list"><div><span>类型</span><strong>{info.kind.toUpperCase()}</strong></div><div><span>范围</span><strong>{info.scope}</strong></div><div><span>规范化</span><strong>{info.normalized}</strong></div></div>}</div></div>;
}

function OgPreviewTool() {
  const [title, setTitle] = useState("在线工具箱");
  const [description, setDescription] = useState("在浏览器内完成常见文本与开发者处理。");
  const [url, setUrl] = useState("https://example.com/tools");
  const [image, setImage] = useState("");
  const metadata = useMemo(() => `<meta property="og:title" content="${title}" />\n<meta property="og:description" content="${description}" />\n<meta property="og:url" content="${url}" />${image ? `\n<meta property="og:image" content="${image}" />` : ""}`, [description, image, title, url]);
  return <div className={panelClass}><div className="tool-panel"><ToolLabel htmlFor="extra-og-title">标题</ToolLabel><input className="tool-input" id="extra-og-title" onChange={(event) => setTitle(event.target.value)} value={title} /><ToolLabel htmlFor="extra-og-description">描述</ToolLabel><textarea className="tool-textarea" id="extra-og-description" onChange={(event) => setDescription(event.target.value)} value={description} /><ToolLabel htmlFor="extra-og-url">URL</ToolLabel><input className="tool-input" id="extra-og-url" onChange={(event) => setUrl(event.target.value)} value={url} /><ToolLabel htmlFor="extra-og-image">图片 URL（可选）</ToolLabel><input className="tool-input" id="extra-og-image" onChange={(event) => setImage(event.target.value)} value={image} /><p>为保持本地隐私，预览不会加载远程图片；图片 URL 只会写入你复制的元数据。</p></div><div className="tool-panel"><ToolLabel>社交卡片预览</ToolLabel><div className="og-card"><div className="og-card-placeholder"><Code size={28} />{image && <small>图片 URL 已保留，未发起远程请求</small>}</div><div><strong>{title || "无标题"}</strong><p>{description || "无描述"}</p><small>{url || "无 URL"}</small></div></div><pre className="result-box">{metadata}</pre><div className="tool-actions"><CopyButton text={metadata} /></div></div></div>;
}

function EmojiTool() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const emojis = useMemo(() => searchEmoji(query), [query]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="extra-emoji-search">搜索名称或关键词</ToolLabel><div className="input-with-icon"><MagnifyingGlass size={17} /><input className="tool-input" id="extra-emoji-search" onChange={(event) => setQuery(event.target.value)} placeholder="例如：开心、heart、火" value={query} /></div><p>内置常用 emoji 索引，无需请求外部服务。</p></div><div className="tool-panel"><ToolLabel>结果（{emojis.length}）</ToolLabel><div className="emoji-grid">{emojis.map((item) => <button className="emoji-button" key={item.name} onClick={() => setSelected((value) => `${value}${item.emoji}`)} title={`${item.name}：${item.keywords}`} type="button"><span>{item.emoji}</span><small>{item.name}</small></button>)}</div><ToolLabel htmlFor="extra-emoji-selected">已选择</ToolLabel><input className="tool-input" id="extra-emoji-selected" onChange={(event) => setSelected(event.target.value)} value={selected} /><div className="tool-actions"><CopyButton text={selected} /></div></div></div>;
}

function GitignoreTool() {
  const [templates, setTemplates] = useState(["node"]);
  const result = useMemo(() => generateGitignore(templates), [templates]);
  const toggle = (template: string) => setTemplates((current) => current.includes(template) ? current.filter((item) => item !== template) : [...current, template]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>选择模板</ToolLabel><div className="check-list">{["node", "python", "rust", "windows", "macos"].map((template) => <label key={template}><input checked={templates.includes(template)} onChange={() => toggle(template)} type="checkbox" />{template}</label>)}</div><p>模板是本地内置片段，可继续手工编辑。</p></div><div className="tool-panel"><ToolLabel>生成的 .gitignore</ToolLabel><pre className="result-box">{result || "请选择至少一个模板。"}</pre><div className="tool-actions"><CopyButton text={result} /></div></div></div>;
}

function DockerTool() {
  const [service, setService] = useState("app");
  const [image, setImage] = useState("node:22-alpine");
  const [port, setPort] = useState("3000:3000");
  const result = useMemo(() => { try { return { run: dockerRunCommand(image, service, port), compose: dockerComposeYaml(service, image, port) }; } catch (error) { return { error: error instanceof Error ? error.message : "Docker 参数无效" }; } }, [image, port, service]);
  const copy = result.run && result.compose ? `${result.run}\n\n${result.compose}` : "";
  return <div className={panelClass}><div className="tool-panel"><ToolLabel htmlFor="extra-docker-service">服务名</ToolLabel><input className="tool-input" id="extra-docker-service" onChange={(event) => setService(event.target.value)} value={service} /><ToolLabel htmlFor="extra-docker-image">镜像</ToolLabel><input className="tool-input" id="extra-docker-image" onChange={(event) => setImage(event.target.value)} value={image} /><ToolLabel htmlFor="extra-docker-port">端口映射</ToolLabel><input className="tool-input" id="extra-docker-port" onChange={(event) => setPort(event.target.value)} value={port} /><p>仅生成命令与 YAML，不会在浏览器或服务器启动 Docker。</p>{result.error && <ToolError>{result.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>docker run</ToolLabel><pre className="result-box">{result.run || "参数有效后生成命令。"}</pre><ToolLabel>compose.yaml</ToolLabel><pre className="result-box">{result.compose || "参数有效后生成 YAML。"}</pre><div className="tool-actions"><CopyButton text={copy} /></div></div></div>;
}
