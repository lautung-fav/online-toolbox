export type DiffKind = "same" | "added" | "removed";

export interface DiffLine {
  kind: DiffKind;
  text: string;
  leftLine?: number;
  rightLine?: number;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface CronOccurrence {
  date: Date;
  text: string;
}

export interface RegexToken {
  type: "literal" | "group" | "character-class" | "quantifier" | "anchor" | "escape" | "alternation";
  value: string;
}

export interface UserAgentInfo {
  browser: string;
  browserVersion: string;
  operatingSystem: string;
  device: string;
}

export interface IpInfo {
  input: string;
  kind: "ipv4" | "ipv6" | "invalid";
  scope: "private" | "loopback" | "link-local" | "public" | "unknown";
  normalized: string;
}

const entityMap: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const emojiCatalog = [
  ["😀", "grinning", "笑脸 开心"], ["😂", "joy", "笑哭 开心"], ["😍", "heart-eyes", "喜欢 爱心"],
  ["🤔", "thinking", "思考 疑问"], ["😎", "sunglasses", "酷"], ["😭", "sob", "哭泣"],
  ["👍", "thumbs-up", "赞 同意"], ["👏", "clap", "鼓掌"], ["🙏", "pray", "感谢"],
  ["❤️", "heart", "爱心 喜欢"], ["🔥", "fire", "火 热门"], ["🎉", "tada", "庆祝"],
  ["✅", "white-check-mark", "完成 正确"], ["❌", "x", "错误 关闭"], ["⭐", "star", "星星"],
] as const;

function escapeHtml(value: string): string {
  return value.replace(/[&<>\x22]/gu, (character) => entityMap[character] ?? character);
}

function linesOf(value: string): string[] {
  return value.replace(/\r\n?/gu, "\n").split("\n");
}

export function diffLines(left: string, right: string): DiffLine[] {
  const a = linesOf(left);
  const b = linesOf(right);
  const matrix: number[][] = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) matrix[i][j] = a[i] === b[j] ? matrix[i + 1][j + 1] + 1 : Math.max(matrix[i + 1][j], matrix[i][j + 1]);
  }
  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      result.push({ kind: "same", text: a[i], leftLine: i + 1, rightLine: j + 1 }); i += 1; j += 1;
    } else if (j < b.length && (i === a.length || matrix[i][j + 1] >= matrix[i + 1][j])) {
      result.push({ kind: "added", text: b[j], rightLine: j + 1 }); j += 1;
    } else {
      result.push({ kind: "removed", text: a[i], leftLine: i + 1 }); i += 1;
    }
  }
  return result;
}

function typeOfValue(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function validateValue(value: unknown, schema: Record<string, unknown>, path: string, issues: ValidationIssue[]): void {
  const expected = schema.type;
  const typeMatches = expected === "integer" ? typeof value === "number" && Number.isInteger(value) : expected === "number" ? typeof value === "number" && Number.isFinite(value) : typeOfValue(value) === expected;
  if (typeof expected === "string" && !typeMatches) {
    issues.push({ path, message: `应为 ${expected}，实际为 ${typeOfValue(value)}` }); return;
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((candidate) => JSON.stringify(candidate) === JSON.stringify(value))) issues.push({ path, message: "不在 enum 允许值中" });
  if (typeof schema.minLength === "number" && typeof value === "string" && value.length < schema.minLength) issues.push({ path, message: `长度不能少于 ${schema.minLength}` });
  if (typeof schema.pattern === "string" && typeof value === "string") {
    try { if (!new RegExp(schema.pattern, "u").test(value)) issues.push({ path, message: `不匹配 pattern ${schema.pattern}` }); } catch { issues.push({ path, message: "schema 中的 pattern 无效" }); }
  }
  if (typeof schema.minimum === "number" && typeof value === "number" && value < schema.minimum) issues.push({ path, message: `不能小于 ${schema.minimum}` });
  if (typeof schema.maximum === "number" && typeof value === "number" && value > schema.maximum) issues.push({ path, message: `不能大于 ${schema.maximum}` });
  if (Array.isArray(value) && schema.items && typeof schema.items === "object") value.forEach((item, index) => validateValue(item, schema.items as Record<string, unknown>, `${path}[${index}]`, issues));
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const object = value as Record<string, unknown>;
    const required = Array.isArray(schema.required) ? schema.required.filter((item): item is string => typeof item === "string") : [];
    required.forEach((key) => { if (!(key in object)) issues.push({ path: `${path}.${key}`, message: "缺少必填字段" }); });
    const properties = schema.properties && typeof schema.properties === "object" ? schema.properties as Record<string, unknown> : {};
    Object.entries(properties).forEach(([key, child]) => { if (key in object && child && typeof child === "object") validateValue(object[key], child as Record<string, unknown>, `${path}.${key}`, issues); });
  }
}

export function validateJsonSchema(input: string, schemaInput: string): ValidationIssue[] {
  try {
    const value: unknown = JSON.parse(input);
    const schema: unknown = JSON.parse(schemaInput);
    if (!schema || typeof schema !== "object" || Array.isArray(schema)) return [{ path: "$", message: "schema 必须是 JSON 对象" }];
    const issues: ValidationIssue[] = [];
    validateValue(value, schema as Record<string, unknown>, "$", issues);
    return issues;
  } catch (error) {
    return [{ path: "$", message: error instanceof Error ? `JSON 无法解析：${error.message}` : "JSON 无法解析" }];
  }
}

function parseCronPart(part: string, min: number, max: number): Set<number> {
  const values = new Set<number>();
  for (const segment of part.split(",")) {
    const [rangePart, stepPart] = segment.split("/");
    const step = stepPart ? Number(stepPart) : 1;
    if (!Number.isInteger(step) || step < 1) throw new Error("cron 步长必须是正整数");
    const [startText, endText] = rangePart === "*" ? [String(min), String(max)] : rangePart.split("-");
    const start = Number(startText);
    const end = endText === undefined ? start : Number(endText);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < min || end > max || start > end) throw new Error(`cron 范围应在 ${min}-${max} 内`);
    for (let value = start; value <= end; value += step) values.add(value);
  }
  return values;
}

export function cronNextOccurrences(expression: string, from = new Date(), count = 5): CronOccurrence[] {
  const fields = expression.trim().split(/\s+/u);
  if (fields.length !== 5) throw new Error("目前支持标准五段 cron：分 时 日 月 周");
  const minute = parseCronPart(fields[0], 0, 59);
  const hour = parseCronPart(fields[1], 0, 23);
  const day = parseCronPart(fields[2], 1, 31);
  const month = parseCronPart(fields[3], 1, 12);
  const weekday = parseCronPart(fields[4], 0, 6);
  const result: CronOccurrence[] = [];
  const cursor = new Date(from);
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  for (let attempts = 0; attempts < 525600 && result.length < count; attempts += 1) {
    if (minute.has(cursor.getMinutes()) && hour.has(cursor.getHours()) && day.has(cursor.getDate()) && month.has(cursor.getMonth() + 1) && weekday.has(cursor.getDay())) result.push({ date: new Date(cursor), text: cursor.toLocaleString("zh-CN", { hour12: false }) });
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  if (result.length < count) throw new Error("在一年范围内没有找到足够的下一次执行时间");
  return result;
}

export function describeCron(expression: string): string {
  const fields = expression.trim().split(/\s+/u);
  if (fields.length !== 5) return "请输入五段 cron：分 时 日 月 周";
  const [minute, hour, day, month, weekday] = fields;
  if (minute === "*" && hour === "*") return "每分钟执行";
  if (/^\d+$/.test(minute) && /^\d+$/.test(hour) && day === "*" && month === "*" && weekday === "*") return `每天 ${hour.padStart(2, "0")}:${minute.padStart(2, "0")} 执行`;
  return `分：${minute}；时：${hour}；日：${day}；月：${month}；周：${weekday}`;
}

export function tokenizeRegex(pattern: string): RegexToken[] {
  const result: RegexToken[] = [];
  for (let i = 0; i < pattern.length; i += 1) {
    const character = pattern[i];
    if (character === "\\" && i + 1 < pattern.length) { result.push({ type: "escape", value: pattern.slice(i, i + 2) }); i += 1; }
    else if ("^$".includes(character)) result.push({ type: "anchor", value: character });
    else if (character === "|") result.push({ type: "alternation", value: character });
    else if (character === "[") { const end = pattern.indexOf("]", i + 1); const value = pattern.slice(i, end >= 0 ? end + 1 : pattern.length); result.push({ type: "character-class", value }); i = end >= 0 ? end : pattern.length - 1; }
    else if ("*+?{(".includes(character)) { const end = character === "{" ? pattern.indexOf("}", i + 1) : -1; const value = pattern.slice(i, end >= 0 ? end + 1 : i + 1); result.push({ type: character === "(" ? "group" : "quantifier", value }); i = end >= 0 ? end : i; }
    else if (character === ")") result.push({ type: "group", value: character });
    else result.push({ type: "literal", value: character });
  }
  return result;
}

export function markdownToWechat(markdown: string): { html: string; warnings: string[] } {
  const warnings: string[] = [];
  let html = escapeHtml(markdown.replace(/\r\n?/gu, "\n")).replace(/^### (.+)$/gmu, "<h3>$1</h3>").replace(/^## (.+)$/gmu, "<h2>$1</h2>").replace(/^# (.+)$/gmu, "<h1>$1</h1>").replace(/^> (.+)$/gmu, "<blockquote>$1</blockquote>").replace(/^[-*] (.+)$/gmu, "<li>$1</li>").replace(/`([^`]+)`/gu, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/gu, "<strong>$1</strong>").replace(/\*([^*]+)\*/gu, "<em>$1</em>");
  html = html.split("\n\n").map((block) => block.startsWith("<h") || block.startsWith("<blockquote>") || block.startsWith("<li>") ? block : `<p>${block.replace(/\n/gu, "<br />")}</p>`).join("\n");
  if (/<li>/u.test(html)) warnings.push("列表已转换为 li 片段，发布前请在公众号编辑器中检查样式");
  if (/!\[/u.test(markdown)) warnings.push("图片语法未自动上传，需替换为可访问图片地址");
  return { html, warnings };
}

function indentJson(value: unknown): string { return JSON.stringify(value, null, 2); }

export function formatCode(source: string, language: string): string {
  const normalized = language.toLowerCase();
  if (!source.trim()) return "";
  if (["json", "jsonc"].includes(normalized)) {
    try { return indentJson(JSON.parse(source)); } catch { throw new Error("JSON 格式无效，无法格式化"); }
  }
  if (normalized === "xml" || normalized === "html") return formatXml(source);
  if (normalized === "css") return source.replace(/\s*\{\s*/gu, " {\n  ").replace(/;\s*/gu, ";\n  ").replace(/\s*\}\s*/gu, "\n}\n").replace(/\n  \n/gu, "\n").trim();
  return source.replace(/[ \t]+$/gmu, "").replace(/\n{3,}/gu, "\n\n").trim();
}

export function hexToText(hex: string): string {
  const clean = hex.replace(/0x/giu, "").replace(/[\s,:-]/gu, "");
  if (!clean || !/^[0-9a-f]+$/iu.test(clean) || clean.length % 2 !== 0) throw new Error("请输入偶数位十六进制字节");
  return new TextDecoder().decode(Uint8Array.from(clean.match(/../gu) ?? [], (pair) => Number.parseInt(pair, 16)));
}

// ticket #19：宽容版 HEX → 文本——剥离一切非十六进制字符；奇数个字符时忽略末尾半字节并提示（对齐本地版 hexconv）。
export function hexToTextLenient(hex: string): { text: string; droppedNibble: boolean } {
  const clean = hex.replace(/0x/giu, "").replace(/[^0-9a-f]/giu, "");
  const usable = clean.length % 2 === 0 ? clean : clean.slice(0, -1);
  return {
    text: usable ? new TextDecoder().decode(Uint8Array.from(usable.match(/../gu) ?? [], (pair) => Number.parseInt(pair, 16))) : "",
    droppedNibble: clean.length % 2 !== 0,
  };
}

export function textToHex(text: string, outputCase: "lower" | "upper" = "lower"): string {
  const encoded = Array.from(new TextEncoder().encode(text), (byte) => byte.toString(16).padStart(2, "0")).join(" ");
  return outputCase === "upper" ? encoded.toUpperCase() : encoded;
}

export function estimateLlmTokens(text: string): { tokens: number; characters: number; words: number } {
  const characters = Array.from(text).length;
  const cjk = (text.match(/[\u3400-\u9fff]/gu) ?? []).length;
  const latin = Math.max(0, characters - cjk);
  const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
  return { tokens: Math.max(0, Math.ceil(cjk * 1.5 + latin / 4)), characters, words };
}

export function formatXml(source: string): string {
  const compact = source.replace(/>\s*</gu, "><").trim();
  if (!compact) return "";
  const tokens = compact.split(/(<[^>]+>)/gu).filter(Boolean);
  let depth = 0;
  const output: string[] = [];
  tokens.forEach((token) => {
    if (token.startsWith("</")) depth = Math.max(0, depth - 1);
    if (token.startsWith("<") && !token.startsWith("</") && !token.startsWith("<?") && !token.startsWith("<!") && !token.endsWith("/>") ) { output.push(`${"  ".repeat(depth)}${token}`); depth += 1; }
    else if (token.startsWith("<")) output.push(`${"  ".repeat(depth)}${token}`);
    else if (token.trim()) output.push(`${"  ".repeat(depth)}${token.trim()}`);
    if (token.startsWith("</")) output[output.length - 1] = `${"  ".repeat(depth)}${token}`;
  });
  return output.join("\n");
}

export function validateXml(source: string): string[] {
  const errors: string[] = [];
  const stack: string[] = [];
  for (const token of source.match(/<[^>]+>/gu) ?? []) {
    if (/^<\? |^<!/u.test(token)) continue;
    const close = token.match(/^<\/\s*([^\s>]+)/u);
    if (close) { const expected = stack.pop(); if (expected !== close[1]) errors.push(`标签不匹配：期望 </${expected ?? ""}>，收到 ${token}`); continue; }
    if (/^<\s*[^!?/][^>]*\/\s*>$/u.test(token)) continue;
    const open = token.match(/^<\s*([^\s>/]+)/u); if (open) stack.push(open[1]);
  }
  if (stack.length) errors.push(`未闭合标签：${stack.map((tag) => `<${tag}>`).join(", ")}`);
  if (!source.trim()) errors.push("XML 内容为空");
  return errors;
}

export function parseUserAgent(userAgent: string): UserAgentInfo {
  const browserMatch = userAgent.match(/(Edg|OPR|Chrome|Firefox|Version|MSIE|Trident)[\s/:]+([\d.]+)/iu);
  const browserName = browserMatch?.[1]?.toLowerCase() === "edg" ? "Edge" : browserMatch?.[1] === "OPR" ? "Opera" : browserMatch?.[1] === "Version" ? "Safari" : browserMatch?.[1] ?? "Unknown";
  const browser = browserName === "Trident" ? "Internet Explorer" : browserName;
  const operatingSystem = /Windows/iu.test(userAgent) ? "Windows" : /Android/iu.test(userAgent) ? "Android" : /iPhone|iPad/iu.test(userAgent) ? "iOS" : /Mac OS/iu.test(userAgent) ? "macOS" : /Linux/iu.test(userAgent) ? "Linux" : "Unknown";
  const device = /Mobile|Android|iPhone|iPad/iu.test(userAgent) ? "移动设备" : "桌面设备";
  return { browser, browserVersion: browserMatch?.[2] ?? "Unknown", operatingSystem, device };
}

function ipv4Parts(value: string): number[] | null { const parts = value.split("."); if (parts.length !== 4 || parts.some((part) => !/^\d+$/u.test(part) || Number(part) > 255)) return null; return parts.map(Number); }

export function analyzeIp(input: string): IpInfo {
  const value = input.trim();
  const parts = ipv4Parts(value);
  if (parts) {
    const [a, b] = parts;
    const scope = a === 127 ? "loopback" : a === 169 && b === 254 ? "link-local" : a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ? "private" : "public";
    return { input, kind: "ipv4", scope, normalized: parts.join(".") };
  }
  if (value.includes(":") && /^[0-9a-f:]+$/iu.test(value)) return { input, kind: "ipv6", scope: value === "::1" ? "loopback" : value.toLowerCase().startsWith("fe80:") ? "link-local" : value.toLowerCase().startsWith("fc") || value.toLowerCase().startsWith("fd") ? "private" : "public", normalized: value.toLowerCase() };
  return { input, kind: "invalid", scope: "unknown", normalized: "" };
}

export function searchEmoji(query: string): Array<{ emoji: string; name: string; keywords: string }> {
  const term = query.trim().toLowerCase();
  return emojiCatalog.filter(([, name, keywords]) => !term || name.includes(term) || keywords.includes(term)).map(([emoji, name, keywords]) => ({ emoji, name, keywords }));
}

export function generateGitignore(templates: string[]): string {
  const selected = new Set(templates);
  const sections: string[] = [];
  if (selected.has("node")) sections.push("# Node\nnode_modules/\nnpm-debug.log*\n.next/\ndist/");
  if (selected.has("python")) sections.push("# Python\n__pycache__/\n*.py[cod]\n.venv/\n.pytest_cache/");
  if (selected.has("rust")) sections.push("# Rust\ntarget/\nCargo.lock");
  if (selected.has("windows")) sections.push("# Windows\nThumbs.db\nDesktop.ini");
  if (selected.has("macos")) sections.push("# macOS\n.DS_Store");
  return sections.join("\n\n");
}

export function dockerRunCommand(image: string, name = "app", port = "3000:3000"): string {
  const normalized = image.trim();
  if (!normalized) throw new Error("请输入 Docker 镜像名");
  if (!/^[-\w./:]+$/u.test(normalized) || !/^\d+:\d+$/u.test(port)) throw new Error("镜像名或端口格式无效");
  return `docker run --rm --name ${name.trim() || "app"} -p ${port} ${normalized}`;
}

export function dockerComposeYaml(service: string, image: string, port = "3000:3000"): string {
  const normalizedService = service.trim() || "app";
  if (!/^[-\w]+$/u.test(normalizedService) || !/^[-\w./:]+$/u.test(image.trim()) || !/^\d+:\d+$/u.test(port)) throw new Error("Compose 服务、镜像或端口格式无效");
  return `services:\n  ${normalizedService}:\n    image: ${image.trim()}\n    ports:\n      - "${port}"\n    restart: unless-stopped`;
}
