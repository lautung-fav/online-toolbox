export type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stableJson(value: unknown): string {
  return JSON.stringify(value);
}

function jsonErrorOffset(input: string, cause: unknown): number | null {
  if (!(cause instanceof Error)) return null;
  const positionMatch = /position\s+(\d+)/iu.exec(cause.message);
  if (positionMatch) return Number(positionMatch[1]);

  const lineColumnMatch = /line\s+(\d+)\s+column\s+(\d+)/iu.exec(cause.message);
  if (!lineColumnMatch) return null;
  const line = Number(lineColumnMatch[1]);
  const column = Number(lineColumnMatch[2]);
  if (!Number.isInteger(line) || !Number.isInteger(column) || line < 1 || column < 1) return null;
  const lines = input.split(/\r?\n/u);
  return lines.slice(0, line - 1).reduce((total, current) => total + current.length + 1, 0) + column - 1;
}

export function describeJsonError(input: string, cause: unknown, label = "JSON"): string {
  const message = cause instanceof Error ? cause.message : "内容无法解析";
  const offset = jsonErrorOffset(input, cause) ?? Math.max(0, input.length - 1);
  const before = input.slice(0, Math.max(0, offset));
  const line = before.split(/\r?\n/u).length;
  const lastBreak = Math.max(before.lastIndexOf("\n"), before.lastIndexOf("\r"));
  const column = offset - lastBreak;
  return `${label} 无法解析：${message}（第 ${line} 行，第 ${column} 列）`;
}

export function parseJson(input: string): unknown {
  try {
    return JSON.parse(input) as unknown;
  } catch (cause) {
    throw new Error(describeJsonError(input, cause));
  }
}

export function formatJsonText(input: string, compact = false, indent = 2): string {
  const value = parseJson(input);
  return JSON.stringify(value, null, compact ? undefined : indent);
}

// ticket #21a：JSON 语法高亮 token 拆分。对齐本地版 jsonHighlight 的五类着色语义：
// 字符串后跟 ":" 为 key，否则 str；true/false→bool；null→null；数字→num；其余 plain。
// 拆分无损（tokens 拼接恒等于原串），渲染层用 React span 着色，避免 HTML 字符串拼接注入。
export type JsonHighlightTokenKind = "key" | "str" | "num" | "bool" | "null" | "plain";

export interface JsonHighlightToken {
  text: string;
  kind: JsonHighlightTokenKind;
}

const JSON_TOKEN_PATTERN = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false)\b|\bnull\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

function classifyJsonToken(raw: string): JsonHighlightTokenKind {
  if (raw.startsWith('"')) return /:$/.test(raw) ? "key" : "str";
  if (raw === "true" || raw === "false") return "bool";
  if (raw === "null") return "null";
  return "num";
}

export function jsonHighlightTokens(json: string): JsonHighlightToken[] {
  const tokens: JsonHighlightToken[] = [];
  let cursor = 0;
  JSON_TOKEN_PATTERN.lastIndex = 0;
  for (let match = JSON_TOKEN_PATTERN.exec(json); match !== null; match = JSON_TOKEN_PATTERN.exec(json)) {
    if (match.index > cursor) tokens.push({ text: json.slice(cursor, match.index), kind: "plain" });
    const { 0: raw, index } = match;
    tokens.push({ text: raw, kind: classifyJsonToken(raw) });
    cursor = index + raw.length;
  }
  if (cursor < json.length) tokens.push({ text: json.slice(cursor), kind: "plain" });
  return tokens;
}

export interface NdjsonRecord {
  line: number;
  value: unknown;
}

export function parseNdjson(input: string): NdjsonRecord[] {
  const records: NdjsonRecord[] = [];
  for (const [index, rawLine] of input.split(/\r?\n/u).entries()) {
    const line = rawLine.trim();
    if (!line) continue;
    try {
      records.push({ line: index + 1, value: JSON.parse(line) as unknown });
    } catch (cause) {
      throw new Error(describeJsonError(line, cause, `NDJSON 第 ${index + 1} 行`));
    }
  }
  return records;
}

export function formatNdjsonText(input: string, compact = false): string {
  return parseNdjson(input).map(({ value }) => JSON.stringify(value, null, compact ? undefined : 2)).join("\n");
}

export type JsonDiffKind = "added" | "removed" | "changed";

export interface JsonDiffEntry {
  path: string;
  kind: JsonDiffKind;
  left?: unknown;
  right?: unknown;
}

function jsonPath(parent: string, key: string | number): string {
  if (typeof key === "number") return `${parent}[${key}]`;
  return /^[A-Za-z_$][\w$]*$/u.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}

function collectJsonDiff(left: unknown, right: unknown, path: string, output: JsonDiffEntry[]): void {
  if (stableJson(left) === stableJson(right)) return;

  if (Array.isArray(left) && Array.isArray(right)) {
    const length = Math.max(left.length, right.length);
    for (let index = 0; index < length; index += 1) {
      if (index >= left.length) output.push({ path: jsonPath(path, index), kind: "added", right: right[index] });
      else if (index >= right.length) output.push({ path: jsonPath(path, index), kind: "removed", left: left[index] });
      else collectJsonDiff(left[index], right[index], jsonPath(path, index), output);
    }
    return;
  }

  if (isRecord(left) && isRecord(right)) {
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    for (const key of keys) {
      const childPath = jsonPath(path, key);
      if (!(key in left)) output.push({ path: childPath, kind: "added", right: right[key] });
      else if (!(key in right)) output.push({ path: childPath, kind: "removed", left: left[key] });
      else collectJsonDiff(left[key], right[key], childPath, output);
    }
    return;
  }

  output.push({ path, kind: "changed", left, right });
}

export function diffJsonValues(left: unknown, right: unknown): JsonDiffEntry[] {
  const output: JsonDiffEntry[] = [];
  collectJsonDiff(left, right, "$", output);
  return output;
}

export function formatJsonDiff(entries: readonly JsonDiffEntry[]): string {
  return entries.map((entry) => {
    const label = entry.kind === "added" ? "+ 新增" : entry.kind === "removed" ? "- 删除" : "~ 修改";
    const left = entry.kind === "added" ? "（无）" : JSON.stringify(entry.left);
    const right = entry.kind === "removed" ? "（无）" : JSON.stringify(entry.right);
    return `${label} ${entry.path}\n  左侧：${left}\n  右侧：${right}`;
  }).join("\n\n");
}

export type JsonSchema = JsonRecord;

function schemaForValue(value: unknown): JsonSchema {
  if (value === null) return { type: "null" };
  if (typeof value === "string") return { type: "string" };
  if (typeof value === "boolean") return { type: "boolean" };
  if (typeof value === "number") return { type: Number.isInteger(value) ? "integer" : "number" };
  if (Array.isArray(value)) {
    if (value.length === 0) return { type: "array", items: {} };
    const itemSchemas = value.map(schemaForValue);
    const uniqueSchemas = itemSchemas.filter((schema, index) => itemSchemas.findIndex((candidate) => stableJson(candidate) === stableJson(schema)) === index);
    return uniqueSchemas.length === 1
      ? { type: "array", items: uniqueSchemas[0] }
      : { type: "array", items: { oneOf: uniqueSchemas } };
  }
  if (isRecord(value)) {
    const properties: JsonRecord = {};
    for (const [key, child] of Object.entries(value)) properties[key] = schemaForValue(child);
    return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
  }
  return {};
}

export function jsonToSchema(input: string): string {
  return JSON.stringify({ "$schema": "https://json-schema.org/draft/2020-12/schema", ...schemaForValue(parseJson(input)) }, null, 2);
}

interface TypeScriptContext {
  names: Set<string>;
  declarations: string[];
}

function safeTypeName(value: string, fallback = "Value"): string {
  const words = value.replace(/[^A-Za-z0-9_$]+/gu, " ").trim().split(/\s+/u).filter(Boolean);
  const name = words.map((word) => `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`).join("");
  return /^[A-Za-z_$]/u.test(name) ? name : fallback;
}

function schemaPrimitiveType(schema: JsonRecord): string {
  const type = schema.type;
  if (Array.isArray(type)) return type.map((item) => schemaPrimitiveType({ type: item })).join(" | ");
  switch (type) {
    case "string":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "object":
      return "Record<string, unknown>";
    case "array":
      return "unknown[]";
    default:
      return "unknown";
  }
}

function schemaValueType(schema: unknown, suggestedName: string, context: TypeScriptContext): string {
  if (!isRecord(schema)) return "unknown";
  if (typeof schema.$ref === "string") {
    const reference = schema.$ref.split("/").pop() ?? suggestedName;
    return safeTypeName(reference);
  }
  const alternatives = schema.oneOf ?? schema.anyOf;
  if (Array.isArray(alternatives)) return alternatives.map((item) => schemaValueType(item, suggestedName, context)).join(" | ");
  if (Array.isArray(schema.enum)) return schema.enum.map((value) => JSON.stringify(value)).join(" | ") || "never";
  if ("const" in schema) return JSON.stringify(schema.const);
  const type = schema.type;
  if (type === "object" || (type === undefined && isRecord(schema.properties))) return renderNamedObject(suggestedName, schema, context);
  if (type === "array") {
    const itemType = schemaValueType(schema.items, `${suggestedName}Item`, context);
    return `Array<${itemType}>`;
  }
  if (Array.isArray(type)) return type.map((item) => schemaValueType({ type: item }, suggestedName, context)).join(" | ");
  return schemaPrimitiveType(schema);
}

function propertyKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/u.test(key) ? key : JSON.stringify(key);
}

function renderNamedObject(name: string, schema: JsonRecord, context: TypeScriptContext): string {
  const safeName = safeTypeName(name);
  if (context.names.has(safeName)) return safeName;
  context.names.add(safeName);
  const properties = isRecord(schema.properties) ? schema.properties : {};
  const required = new Set(Array.isArray(schema.required) ? schema.required.filter((value): value is string => typeof value === "string") : []);
  const lines = [`export interface ${safeName} {`];
  for (const [key, child] of Object.entries(properties)) {
    const childName = `${safeName}${safeTypeName(key, "Value")}`;
    const type = schemaValueType(child, childName, context);
    lines.push(`  ${propertyKey(key)}${required.has(key) ? "" : "?"}: ${type};`);
  }
  if (schema.additionalProperties && isRecord(schema.additionalProperties)) {
    lines.push(`  [key: string]: ${schemaValueType(schema.additionalProperties, `${safeName}AdditionalProperty`, context)};`);
  }
  lines.push("}");
  context.declarations.push(lines.join("\n"));
  return safeName;
}

export function schemaToTypeScript(input: string, rootName = "Root"): string {
  const parsed = parseJson(input);
  if (!isRecord(parsed)) throw new Error("JSON Schema 必须是对象。");
  const context: TypeScriptContext = { names: new Set(), declarations: [] };
  const definitions = isRecord(parsed.$defs) ? parsed.$defs : isRecord(parsed.definitions) ? parsed.definitions : {};
  for (const [name, definition] of Object.entries(definitions)) schemaValueType(definition, safeTypeName(name), context);
  if (parsed.type === "object" || isRecord(parsed.properties)) {
    renderNamedObject(rootName, parsed, context);
  } else {
    context.declarations.push(`export type ${safeTypeName(rootName)} = ${schemaValueType(parsed, rootName, context)};`);
  }
  return context.declarations.join("\n\n");
}

export type UrlTransformMode = "encode-component" | "decode-component" | "encode-uri" | "decode-uri";

export function transformUrlText(input: string, mode: UrlTransformMode, plusAsSpace = false): string {
  try {
    // ticket #19：解码时可选把 + 视为空格（对齐本地版 urlcode 的「+ → 空格」选项）；编码方向不受影响。
    const normalized = plusAsSpace && mode.startsWith("decode") ? input.replace(/\+/gu, " ") : input;
    switch (mode) {
      case "encode-component":
        return encodeURIComponent(normalized);
      case "decode-component":
        return decodeURIComponent(normalized);
      case "encode-uri":
        return encodeURI(normalized);
      case "decode-uri":
        return decodeURI(normalized);
    }
  } catch (cause) {
    throw new Error(`URL 内容无法${mode.startsWith("decode") ? "解码" : "编码"}：${cause instanceof Error ? cause.message : "格式无效"}`);
  }
}

export interface ParsedUrlReference {
  href: string;
  origin: string;
  protocol: string;
  username: string;
  password: string;
  host: string;
  hostname: string;
  port: string;
  pathname: string;
  search: string;
  hash: string;
  isRelative: boolean;
  query: Record<string, string | string[]>;
}

export function parseUrlReference(input: string): ParsedUrlReference {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("请输入 URL。");
  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://local.invalid");
  } catch (cause) {
    throw new Error(`URL 无法解析：${cause instanceof Error ? cause.message : "格式无效"}`);
  }
  const query: Record<string, string | string[]> = {};
  for (const key of new Set(parsed.searchParams.keys())) {
    const values = parsed.searchParams.getAll(key);
    query[key] = values.length > 1 ? values : values[0] ?? "";
  }
  const isRelative = !/^[A-Za-z][A-Za-z\d+.-]*:/u.test(trimmed);
  return {
    href: isRelative ? trimmed : parsed.href,
    origin: isRelative ? "" : parsed.origin,
    protocol: isRelative ? "" : parsed.protocol,
    username: isRelative ? "" : parsed.username,
    password: isRelative ? "" : parsed.password,
    host: isRelative ? "" : parsed.host,
    hostname: isRelative ? "" : parsed.hostname,
    port: isRelative ? "" : parsed.port,
    pathname: parsed.pathname,
    search: parsed.search,
    hash: parsed.hash,
    isRelative,
    query,
  };
}

export function encodeUnicodeEscapes(input: string): string {
  let output = "";
  for (const character of input) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint >= 0x20 && codePoint <= 0x7e) {
      output += character;
      continue;
    }
    if (codePoint <= 0xffff) {
      output += `\\u${codePoint.toString(16).padStart(4, "0")}`;
      continue;
    }
    const adjusted = codePoint - 0x10000;
    const high = 0xd800 + (adjusted >> 10);
    const low = 0xdc00 + (adjusted & 0x3ff);
    output += `\\u${high.toString(16)}\\u${low.toString(16)}`;
  }
  return output;
}

export function decodeUnicodeEscapes(input: string): string {
  const invalid = /\\u(?!\{[0-9a-f]{1,6}\}|[0-9a-f]{4})/iu.exec(input);
  if (invalid) throw new Error(`Unicode 转义不完整，位置 ${invalid.index + 1} 附近需要 4 位十六进制数字。`);
  return input.replace(/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})/giu, (_match, codePoint: string | undefined, codeUnit: string | undefined) => {
    const value = Number.parseInt(codePoint ?? codeUnit ?? "", 16);
    if (value > 0x10ffff) throw new Error("Unicode 码点超过 U+10FFFF。");
    return codePoint ? String.fromCodePoint(value) : String.fromCharCode(value);
  });
}

export interface ExpandedTextStats {
  characters: number;
  nonWhitespace: number;
  chineseCharacters: number;
  words: number;
  lines: number;
  paragraphs: number;
  bytes: number;
}

export function countExpandedText(input: string): ExpandedTextStats {
  const characters = Array.from(input);
  const trimmed = input.trim();
  const lines = input ? input.split(/\r?\n/u).length : 0;
  const paragraphs = trimmed ? trimmed.split(/(?:\r?\n){2,}/u).filter(Boolean).length : 0;
  return {
    characters: characters.length,
    nonWhitespace: characters.filter((character) => !/\s/u.test(character)).length,
    chineseCharacters: characters.filter((character) => /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(character)).length,
    words: trimmed ? trimmed.split(/\s+/u).length : 0,
    lines,
    paragraphs,
    bytes: new TextEncoder().encode(input).byteLength,
  };
}

export interface DeduplicateOptions {
  trim: boolean;
  ignoreCase: boolean;
  dropEmpty: boolean;
}

export interface DeduplicateResult {
  text: string;
  total: number;
  kept: number;
  removed: number;
}

export function deduplicateLines(input: string, options: DeduplicateOptions): DeduplicateResult {
  const lines = input ? input.split(/\r?\n/u) : [];
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const original of lines) {
    const candidate = options.trim ? original.trim() : original;
    if (options.dropEmpty && !candidate) continue;
    const key = options.ignoreCase ? candidate.toLocaleLowerCase() : candidate;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(candidate);
  }
  return { text: kept.join("\n"), total: lines.length, kept: kept.length, removed: lines.length - kept.length };
}

const MORSE_CODES: Readonly<Record<string, string>> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "!": "-.-.--", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", "_": "..--.-", '"': ".-..-.", "@": ".--.-.", "/": "-..-.", "'": ".----.", "$": "...-..-",
};

const MORSE_REVERSE = Object.fromEntries(Object.entries(MORSE_CODES).map(([character, code]) => [code, character]));

export interface MorseResult {
  value: string;
  unsupported: string[];
}

export function encodeMorse(input: string): MorseResult {
  const unsupported = new Set<string>();
  const words = input.trim() ? input.trim().split(/\s+/u) : [];
  const value = words.map((word) => Array.from(word).map((character) => {
    const code = MORSE_CODES[character.toUpperCase()] ?? MORSE_CODES[character];
    if (!code) {
      unsupported.add(character);
      return `<?>`;
    }
    return code;
  }).join(" ")).join(" / ");
  return { value, unsupported: [...unsupported] };
}

export function decodeMorse(input: string): MorseResult {
  const unsupported = new Set<string>();
  const value = input.trim().split(/\s*\/\s*/u).filter((word) => word.length > 0).map((word) => word.trim().split(/\s+/u).filter(Boolean).map((code) => {
    const character = MORSE_REVERSE[code];
    if (!character) {
      unsupported.add(code);
      return "?";
    }
    return character;
  }).join("")).join(" ");
  return { value, unsupported: [...unsupported] };
}

export type CaseConvertMode = "upper" | "lower" | "title" | "camel" | "pascal" | "snake" | "kebab" | "constant";

function splitWords(input: string): string[] {
  return input.trim().replace(/([a-z\d])([A-Z])/gu, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((word) => word.toLocaleLowerCase());
}

export function convertCase(input: string, mode: CaseConvertMode): string {
  const words = splitWords(input);
  if (mode === "upper") return input.toLocaleUpperCase();
  if (mode === "lower") return input.toLocaleLowerCase();
  if (mode === "title") return words.map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(" ");
  if (mode === "camel") return words.map((word, index) => index === 0 ? word : word.charAt(0).toLocaleUpperCase() + word.slice(1)).join("");
  if (mode === "pascal") return words.map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join("");
  if (mode === "snake") return words.join("_");
  if (mode === "kebab") return words.join("-");
  return words.join("_").toLocaleUpperCase();
}

export type HashAlgorithm = "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512";

export async function hashText(input: string, algorithm: HashAlgorithm): Promise<string> {
  const runtimeCrypto = globalThis.crypto;
  if (!runtimeCrypto?.subtle) throw new Error("当前浏览器不支持 Web Crypto，无法安全计算哈希。");
  const buffer = await runtimeCrypto.subtle.digest(algorithm, new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// ticket #19：纯 JS MD5（对齐本地版 app.js md5Bytes），供 hash 工具与 SHA 家族并列输出。
export function md5Bytes(message: Uint8Array): string {
  const shifts = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const constants = new Int32Array(64);
  for (let index = 0; index < 64; index += 1) constants[index] = Math.floor(Math.abs(Math.sin(index + 1)) * 4294967296) | 0;
  const length = message.length;
  const total = (((length + 8) >> 6) + 1) << 6;
  const buffer = new Uint8Array(total);
  buffer.set(message);
  buffer[length] = 0x80;
  const view = new DataView(buffer.buffer);
  const bitLength = length * 8;
  view.setUint32(total - 8, bitLength >>> 0, true);
  view.setUint32(total - 4, Math.floor(bitLength / 4294967296), true);
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const blocks = new Int32Array(16);
  for (let offset = 0; offset < total; offset += 64) {
    for (let index = 0; index < 16; index += 1) blocks[index] = view.getInt32(offset + index * 4, true);
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let index = 0; index < 64; index += 1) {
      let f: number;
      let g: number;
      if (index < 16) { f = (b & c) | (~b & d); g = index; }
      else if (index < 32) { f = (d & b) | (~d & c); g = (5 * index + 1) % 16; }
      else if (index < 48) { f = b ^ c ^ d; g = (3 * index + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * index) % 16; }
      f = (f + a + constants[index] + blocks[g]) | 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((f << shifts[index]) | (f >>> (32 - shifts[index])))) | 0;
    }
    a0 = (a0 + a) | 0;
    b0 = (b0 + b) | 0;
    c0 = (c0 + c) | 0;
    d0 = (d0 + d) | 0;
  }
  const output = new Uint8Array(16);
  const outputView = new DataView(output.buffer);
  outputView.setInt32(0, a0, true);
  outputView.setInt32(4, b0, true);
  outputView.setInt32(8, c0, true);
  outputView.setInt32(12, d0, true);
  return Array.from(output, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function md5Hex(input: string): string {
  return md5Bytes(new TextEncoder().encode(input));
}

export function generateUuidV4(count = 1): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error("生成数量必须是 1 到 100 之间的整数。");
  const runtimeCrypto = globalThis.crypto;
  if (runtimeCrypto?.randomUUID) return Array.from({ length: count }, () => runtimeCrypto.randomUUID());
  if (!runtimeCrypto?.getRandomValues) throw new Error("当前浏览器没有可用的安全随机数能力，无法生成 UUID。");
  return Array.from({ length: count }, () => {
    const bytes = new Uint8Array(16);
    runtimeCrypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  });
}

export type TimestampUnit = "seconds" | "milliseconds";

export interface TimestampDetails {
  iso: string;
  utc: string;
  local: string;
  milliseconds: number;
}

export function timestampToDetails(value: number, unit: TimestampUnit): TimestampDetails {
  if (!Number.isFinite(value)) throw new Error("时间戳必须是有效数字。");
  const milliseconds = unit === "seconds" ? value * 1000 : value;
  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) throw new Error("时间戳超出浏览器可处理的日期范围。");
  return { iso: date.toISOString(), utc: date.toUTCString(), local: date.toString(), milliseconds };
}

// ticket #19：秒/毫秒自动识别（对齐本地版 toolTs：|n| ≥ 1e11 视为毫秒）。
export function detectTimestampUnit(value: number): TimestampUnit {
  return Number.isFinite(value) && Math.abs(value) >= 1e11 ? "milliseconds" : "seconds";
}

// ticket #19：相对当前时间（对齐本地版 relTime：X 秒/分钟/小时/天 前/后）。
export function relativeTimestamp(milliseconds: number, now = Date.now()): string {
  const difference = now - milliseconds;
  const future = difference < 0;
  const absolute = Math.abs(difference);
  let text: string;
  if (absolute < 60_000) text = `${Math.max(1, Math.round(absolute / 1000))} 秒`;
  else if (absolute < 3_600_000) text = `${Math.round(absolute / 60_000)} 分钟`;
  else if (absolute < 86_400_000) text = `${Math.round(absolute / 3_600_000)} 小时`;
  else text = `${Math.round(absolute / 86_400_000)} 天`;
  return future ? `${text}后` : `${text}前`;
}

export function dateToTimestamp(value: string, unit: TimestampUnit): number {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) throw new Error("日期时间无效，请重新输入。");
  const milliseconds = date.getTime();
  return unit === "seconds" ? Math.floor(milliseconds / 1000) : milliseconds;
}

function decodeBase64UrlJson(part: string, label: string): unknown {
  try {
    return JSON.parse(decodeBase64Text(part.replace(/-/gu, "+").replace(/_/gu, "/"))) as unknown;
  } catch (cause) {
    throw new Error(`JWT ${label} 无法解码：${cause instanceof Error ? cause.message : "内容不是有效 JSON"}`);
  }
}

export interface DecodedJwt {
  header: unknown;
  payload: unknown;
  signature: string;
  expiresAt: number | null;
  isExpired: boolean | null;
}

export function decodeJwt(input: string): DecodedJwt {
  const parts = input.trim().split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) throw new Error("JWT 应包含 header、payload、signature 三段。");
  const header = decodeBase64UrlJson(parts[0], "Header");
  const payload = decodeBase64UrlJson(parts[1], "Payload");
  const expiresAt = isRecord(payload) && typeof payload.exp === "number" ? payload.exp : null;
  return { header, payload, signature: parts[2], expiresAt, isExpired: expiresAt === null ? null : expiresAt * 1000 <= Date.now() };
}

export interface RegexMatch {
  value: string;
  index: number;
  captures: string[];
  namedCaptures: Record<string, string | undefined>;
  // ticket #21b：各捕获组在输入中的偏移（组序号 1-based），未参与匹配的组不出现。
  groupRanges: RegexCaptureRange[];
}

export interface RegexCaptureRange {
  index: number;
  start: number;
  end: number;
}

export interface RegexTestResult {
  flags: string;
  matches: RegexMatch[];
  capped: boolean;
}

// ticket #19：对齐本地版 guard（2000 条上限），防止大输入生成无界匹配数组。
const MAX_REGEX_MATCHES = 2000;

function globalRegexFlags(flags: string): string {
  return flags.includes("g") ? flags : `${flags}g`;
}

// ticket #21b：d flag 让 exec 返回各捕获组的输入偏移（indices）。
type ExecArrayWithIndices = RegExpExecArray & { indices?: ReadonlyArray<readonly [number, number] | undefined> };

const SUPPORTS_D_FLAG = (() => {
  try {
    new RegExp("", "d");
    return true;
  } catch {
    return false;
  }
})();

function compileRegex(pattern: string, flags: string, withIndices: boolean): RegExp {
  const effective = withIndices && SUPPORTS_D_FLAG && !flags.includes("d") ? `${flags}d` : flags;
  return new RegExp(pattern, effective);
}

export function testRegex(pattern: string, flags: string, input: string): RegexTestResult {
  const normalizedFlags = globalRegexFlags(flags);
  const regex = compileRegex(pattern, normalizedFlags, true);
  const matches: RegexMatch[] = [];
  let capped = false;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(input)) !== null) {
    if (matches.length >= MAX_REGEX_MATCHES) {
      capped = true;
      break;
    }
    const groupRanges: RegexCaptureRange[] = [];
    const indices = (match as ExecArrayWithIndices).indices;
    if (indices) for (let group = 1; group < indices.length; group += 1) {
      const range = indices[group];
      if (range) groupRanges.push({ index: group, start: range[0], end: range[1] });
    }
    matches.push({ value: match[0], index: match.index, captures: match.slice(1), namedCaptures: match.groups ? { ...match.groups } : {}, groupRanges });
    if (match[0] === "") regex.lastIndex += 1;
  }
  return { flags: normalizedFlags, matches, capped };
}

// ticket #21b：高亮树（替换 #19 的平面分段 regexHighlightSegments，无其他使用者）。
// 捕获组是匹配的子串且可嵌套，不能用平面 token 列表硬套；
// 拆分无损（节点 text 拼接恒等于原串），渲染层递归渲染 span/mark，避免 HTML 字符串拼接注入。
export type RegexHighlightKind = "plain" | "match" | "group";

export interface RegexHighlightNode {
  text: string;
  kind: RegexHighlightKind;
  // kind === "group" 时的捕获组序号（1-based）。
  groupIndex?: number;
  // 被内层组覆盖的子节点；无内层组时省略。
  children?: RegexHighlightNode[];
}

// 分层构建：取当前层不被任何组严格包含的「顶层组」（组间只会嵌套或不相交；区间完全相等的
// 零距离嵌套组也算顶层，靠 cursor 跳过已被前一组消费的区间），顶层组之间的间隙为 plain，
// 每个顶层组保持单个节点、其嵌套内层组递归成 children。
function buildHighlightLayer(input: string, start: number, end: number, groups: readonly RegexCaptureRange[]): RegexHighlightNode[] {
  const topLevels = groups.filter((group) => !groups.some((other) => other !== group && other.start <= group.start && other.end >= group.end && (other.start < group.start || other.end > group.end)));
  topLevels.sort((left, right) => left.start - right.start);
  const nodes: RegexHighlightNode[] = [];
  let cursor = start;
  for (const group of topLevels) {
    if (group.end <= cursor) continue;
    if (group.start > cursor) nodes.push({ text: input.slice(cursor, group.start), kind: "plain" });
    const inner = groups.filter((nested) => nested !== group && nested.start >= group.start && nested.end <= group.end);
    const children = inner.length ? buildHighlightLayer(input, group.start, group.end, inner) : undefined;
    nodes.push({ text: input.slice(group.start, group.end), kind: "group", groupIndex: group.index, children });
    cursor = group.end;
  }
  if (cursor < end) nodes.push({ text: input.slice(cursor, end), kind: "plain" });
  return nodes;
}

export function regexHighlightTree(input: string, matches: readonly RegexMatch[]): RegexHighlightNode[] {
  const nodes: RegexHighlightNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    const start = match.index;
    const end = start + match.value.length;
    if (match.value === "" || start < cursor) continue;
    if (start > cursor) nodes.push({ text: input.slice(cursor, start), kind: "plain" });
    const groups = match.groupRanges.filter((range) => range.start >= start && range.end <= end && range.end > range.start);
    const children = groups.length ? buildHighlightLayer(input, start, end, groups) : undefined;
    nodes.push({ text: input.slice(start, end), kind: "match", children });
    cursor = end;
  }
  if (cursor < input.length) nodes.push({ text: input.slice(cursor), kind: "plain" });
  return nodes;
}

export interface RegexProResult extends RegexTestResult {
  replaced: string;
}

export function runRegexPro(pattern: string, flags: string, input: string, replacement: string): RegexProResult {
  const normalizedFlags = globalRegexFlags(flags);
  const regex = new RegExp(pattern, normalizedFlags);
  const tested = testRegex(pattern, normalizedFlags, input);
  return { flags: normalizedFlags, matches: tested.matches, capped: tested.capped, replaced: input.replace(regex, replacement) };
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === "function") {
    let binary = "";
    const chunkSize = 0x8000;
    for (let index = 0; index < bytes.length; index += chunkSize) binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
    return btoa(binary);
  }
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    output += BASE64_ALPHABET[first >> 2];
    output += BASE64_ALPHABET[((first & 3) << 4) | ((second ?? 0) >> 4)];
    output += second === undefined ? "=" : BASE64_ALPHABET[((second & 15) << 2) | ((third ?? 0) >> 6)];
    output += third === undefined ? "=" : BASE64_ALPHABET[third & 63];
  }
  return output;
}

export function base64ToBytes(input: string): Uint8Array {
  const normalized = input.replace(/\s+/gu, "");
  if (!normalized || normalized.length % 4 === 1 || /[^A-Za-z0-9+/=]/u.test(normalized) || /=.*=/u.test(normalized.slice(0, -1))) {
    throw new Error("Base64 内容格式无效。");
  }
  try {
    if (typeof atob === "function") {
      const binary = atob(normalized);
      return Uint8Array.from(binary, (character) => character.charCodeAt(0));
    }
  } catch {
    throw new Error("Base64 内容格式无效。");
  }
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const bytes: number[] = [];
  for (let index = 0; index < padded.length; index += 4) {
    const values = Array.from(padded.slice(index, index + 4), (character) => character === "=" ? 0 : BASE64_ALPHABET.indexOf(character));
    if (values.some((value) => value < 0)) throw new Error("Base64 内容格式无效。");
    bytes.push((values[0] << 2) | (values[1] >> 4));
    if (padded[index + 2] !== "=") bytes.push(((values[1] & 15) << 4) | (values[2] >> 2));
    if (padded[index + 3] !== "=") bytes.push(((values[2] & 3) << 6) | values[3]);
  }
  return new Uint8Array(bytes);
}

export function encodeBase64Text(input: string): string {
  return bytesToBase64(new TextEncoder().encode(input));
}

export function decodeBase64Text(input: string): string {
  return new TextDecoder().decode(base64ToBytes(input));
}

type MockRandom = () => number;

function randomIndex(random: MockRandom, length: number): number {
  return Math.min(length - 1, Math.floor(Math.max(0, Math.min(0.999999999, random())) * length));
}

function mockUuid(random: MockRandom): string {
  const bytes = Uint8Array.from({ length: 16 }, () => Math.floor(Math.max(0, Math.min(0.999999999, random())) * 256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function mockValue(schemaValue: unknown, random: MockRandom): unknown {
  if (!isRecord(schemaValue)) return null;
  if ("const" in schemaValue) return schemaValue.const;
  if (schemaValue.default !== undefined) return schemaValue.default;
  if (Array.isArray(schemaValue.examples) && schemaValue.examples.length > 0) return schemaValue.examples[randomIndex(random, schemaValue.examples.length)];
  for (const choiceKey of ["oneOf", "anyOf"]) {
    const choices = schemaValue[choiceKey];
    if (Array.isArray(choices) && choices.length > 0) return mockValue(choices[randomIndex(random, choices.length)], random);
  }
  if (Array.isArray(schemaValue.enum) && schemaValue.enum.length > 0) return schemaValue.enum[randomIndex(random, schemaValue.enum.length)];
  const typeValue = Array.isArray(schemaValue.type) ? schemaValue.type.find((value) => value !== "null") : schemaValue.type;
  const type = typeValue ?? (isRecord(schemaValue.properties) ? "object" : "string");
  switch (type) {
    case "object": {
      const object: JsonRecord = {};
      if (isRecord(schemaValue.properties)) for (const [key, child] of Object.entries(schemaValue.properties)) object[key] = mockValue(child, random);
      return object;
    }
    case "array": {
      const minItems = typeof schemaValue.minItems === "number" ? Math.max(0, Math.floor(schemaValue.minItems)) : 1;
      const maxItems = typeof schemaValue.maxItems === "number" ? Math.max(minItems, Math.floor(schemaValue.maxItems)) : Math.max(minItems, 3);
      const length = minItems + randomIndex(random, maxItems - minItems + 1);
      return Array.from({ length }, () => mockValue(schemaValue.items, random));
    }
    case "integer": {
      const minimum = typeof schemaValue.minimum === "number" ? schemaValue.minimum : 0;
      const maximum = typeof schemaValue.maximum === "number" ? schemaValue.maximum : minimum + 100;
      return Math.floor(minimum + random() * (maximum - minimum + 1));
    }
    case "number": {
      const minimum = typeof schemaValue.minimum === "number" ? schemaValue.minimum : 0;
      const maximum = typeof schemaValue.maximum === "number" ? schemaValue.maximum : minimum + 100;
      return Number((minimum + random() * (maximum - minimum)).toFixed(2));
    }
    case "boolean":
      return random() >= 0.5;
    case "null":
      return null;
    case "string": {
      switch (schemaValue.format) {
        case "uuid":
          return mockUuid(random);
        case "email":
          return `user${Math.floor(random() * 10000)}@example.com`;
        case "date":
          return new Date().toISOString().slice(0, 10);
        case "date-time":
          return new Date().toISOString();
        case "uri":
          return "https://example.com/resource";
        default:
          return typeof schemaValue.title === "string" ? schemaValue.title : "示例文本";
      }
    }
    default:
      return null;
  }
}

export function generateMockData(schemaInput: string, count = 1, random: MockRandom = Math.random): unknown[] {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error("生成数量必须是 1 到 100 之间的整数。");
  const schema = parseJson(schemaInput);
  return Array.from({ length: count }, () => mockValue(schema, random));
}

export function parseDelimitedText(input: string, delimiter = ","): string[][] {
  if (!delimiter) throw new Error("分隔符不能为空。");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (character === '"') {
      if (quoted && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && input.startsWith(delimiter, index)) {
      row.push(field);
      field = "";
      index += delimiter.length - 1;
    } else if (!quoted && (character === "\n" || character === "\r")) {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("表格中有未闭合的双引号。");
  if (field || row.length > 0 || input.endsWith(delimiter)) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function displayWidth(value: string): number {
  return Array.from(value).length;
}

function padCell(value: string, width: number): string {
  return value + " ".repeat(Math.max(0, width - displayWidth(value)));
}

export function renderAsciiTable(rows: readonly (readonly string[])[], hasHeader = true): string {
  if (!rows.length) return "";
  const columnCount = Math.max(...rows.map((row) => row.length));
  const normalizedRows = rows.map((row) => Array.from({ length: columnCount }, (_, index) => row[index] ?? ""));
  const widths = Array.from({ length: columnCount }, (_, column) => Math.max(...normalizedRows.map((row) => displayWidth(row[column]))));
  const border = `+${widths.map((width) => "-".repeat(width + 2)).join("+")}+`;
  const headerBorder = `+${widths.map((width) => "=".repeat(width + 2)).join("+")}+`;
  const body = normalizedRows.map((row) => `| ${row.map((cell, index) => padCell(cell, widths[index])).join(" | ")} |`);
  const output = [border, body[0]];
  if (hasHeader && body.length > 1) output.push(headerBorder, ...body.slice(1));
  else output.push(...body.slice(1));
  output.push(border);
  return output.join("\n");
}

export interface ChmodInfo {
  mode: number;
  octal: string;
  symbolic: string;
  owner: string;
  group: string;
  other: string;
  special: string;
}

function permissionTriplet(mode: number, read: number, write: number, execute: number, specialBit: number, specialLower: string): string {
  const value = (mode & read ? "r" : "-") + (mode & write ? "w" : "-");
  const hasExecute = Boolean(mode & execute);
  const hasSpecial = Boolean(mode & specialBit);
  return value + (hasSpecial ? (hasExecute ? specialLower : specialLower.toUpperCase()) : hasExecute ? "x" : "-");
}

export function formatChmodSymbolic(mode: number): string {
  if (!Number.isInteger(mode) || mode < 0 || mode > 0o7777) throw new Error("权限值必须在 0000 到 7777 之间。");
  return [
    permissionTriplet(mode, 0o400, 0o200, 0o100, 0o4000, "s"),
    permissionTriplet(mode, 0o040, 0o020, 0o010, 0o2000, "s"),
    permissionTriplet(mode, 0o004, 0o002, 0o001, 0o1000, "t"),
  ].join("");
}

function parseSymbolicTriplet(value: string, offset: number, special: "s" | "t"): number {
  const chunk = value.slice(offset, offset + 3);
  const executePattern = special === "t" ? "[xXtT-]" : "[xXsS-]";
  if (!new RegExp(`^[r-][w-]${executePattern}$`, "u").test(chunk)) throw new Error("符号权限必须由 r、w、x、s、t 和 - 组成。");
  let mode = 0;
  if (chunk[0] === "r") mode |= 4;
  if (chunk[1] === "w") mode |= 2;
  if (chunk[2].toLocaleLowerCase() === "x") mode |= 1;
  if (chunk[2].toLocaleLowerCase() === special) mode |= 8;
  return mode;
}

export function parseChmodMode(input: string): number {
  const value = input.trim();
  if (/^\d{3,4}$/u.test(value)) {
    const mode = Number.parseInt(value, 8);
    if (mode <= 0o7777) return mode;
  }
  const symbolic = value.length === 10 && /^[\-dDl][rwxstST-]{9}$/u.test(value) ? value.slice(1) : value;
  if (symbolic.length !== 9) throw new Error("请输入 3/4 位八进制权限或 9 位符号权限，例如 755 或 rwxr-xr-x。");
  if (!/^[r-][w-][xXsS-][r-][w-][xXsS-][r-][w-][xXtT-]$/u.test(symbolic)) throw new Error("符号权限格式无效。");
  const owner = parseSymbolicTriplet(symbolic, 0, "s");
  const group = parseSymbolicTriplet(symbolic, 3, "s");
  const other = parseSymbolicTriplet(symbolic, 6, "t");
  return ((owner & 8 ? 0o4000 : 0) | (group & 8 ? 0o2000 : 0) | (other & 8 ? 0o1000 : 0) | ((owner & 7) << 6) | ((group & 7) << 3) | (other & 7));
}

export function chmodInfo(input: string | number): ChmodInfo {
  const mode = typeof input === "number" ? input : parseChmodMode(input);
  if (!Number.isInteger(mode) || mode < 0 || mode > 0o7777) throw new Error("权限值必须在 0000 到 7777 之间。");
  return { mode, octal: mode.toString(8).padStart(4, "0"), symbolic: formatChmodSymbolic(mode), owner: formatChmodSymbolic(mode).slice(0, 3), group: formatChmodSymbolic(mode).slice(3, 6), other: formatChmodSymbolic(mode).slice(6), special: ((mode >> 9) & 7).toString(8) };
}

export interface SnowflakeDecoded {
  id: string;
  timestampMs: number;
  timestampIso: string;
  rawTimestamp: string;
  datacenterId: number;
  workerId: number;
  sequence: number;
}

export const DEFAULT_SNOWFLAKE_EPOCH = 1288834974657;

export function decodeSnowflake(input: string, epochMs = DEFAULT_SNOWFLAKE_EPOCH): SnowflakeDecoded {
  const value = input.trim();
  if (!/^\d+$/u.test(value)) throw new Error("Snowflake ID 必须是十进制数字。");
  if (!Number.isInteger(epochMs) || epochMs < 0) throw new Error("Snowflake 起始时间必须是有效的毫秒时间戳。");
  const id = BigInt(value);
  const timestampPart = id >> BigInt(22);
  const timestampBigInt = timestampPart + BigInt(epochMs);
  const timestampMs = Number(timestampBigInt);
  const date = new Date(timestampMs);
  if (!Number.isSafeInteger(timestampMs) || Number.isNaN(date.getTime())) throw new Error("Snowflake 时间部分超出浏览器日期范围。");
  return {
    id: value,
    timestampMs,
    timestampIso: date.toISOString(),
    rawTimestamp: timestampPart.toString(),
    datacenterId: Number((id >> BigInt(17)) & BigInt(31)),
    workerId: Number((id >> BigInt(12)) & BigInt(31)),
    sequence: Number(id & BigInt(4095)),
  };
}

export interface HttpStatusReference {
  code: number;
  phrase: string;
  category: string;
  description: string;
}

export interface HttpMethodReference {
  method: string;
  safe: boolean;
  idempotent: boolean;
  description: string;
}

/**
 * 远程既有 http-ref 工具（src/components/tools/expanded-text-tools.tsx 的 HttpReferenceTool）
 * 的 HTTP 状态码参考表，短语为现行 RFC 9110 口径。
 *
 * 双表分工（lautung/online-toolbox#24）：本表与 src/lib/ee-utils.ts 的 HTTP_CODES
 * （本地电子工程版 http-status-codes 工具的移植数据源）彼此独立、暂不合并——
 * 两表 phrase 口径不同：本表用 RFC 9110 短语（413 "Content Too Large"、
 * 422 "Unprocessable Content"），ee-utils 表沿用本地版 RFC 7231 时代短语
 * （413 "Payload Too Large"、422 "Unprocessable Entity"）；合并需改动本工具的
 * 展示行为，见 #24。
 */
export const HTTP_STATUS_REFERENCES: readonly HttpStatusReference[] = [
  { code: 100, phrase: "Continue", category: "1xx 信息", description: "请求的初始部分已收到，客户端可以继续发送。" },
  { code: 101, phrase: "Switching Protocols", category: "1xx 信息", description: "服务器同意切换协议。" },
  { code: 200, phrase: "OK", category: "2xx 成功", description: "请求成功。" },
  { code: 201, phrase: "Created", category: "2xx 成功", description: "请求成功并创建了资源。" },
  { code: 202, phrase: "Accepted", category: "2xx 成功", description: "请求已接受，但处理尚未完成。" },
  { code: 204, phrase: "No Content", category: "2xx 成功", description: "请求成功，但没有响应内容。" },
  { code: 206, phrase: "Partial Content", category: "2xx 成功", description: "服务器返回了范围请求的一部分内容。" },
  { code: 301, phrase: "Moved Permanently", category: "3xx 重定向", description: "资源已永久移动到新的 URL。" },
  { code: 302, phrase: "Found", category: "3xx 重定向", description: "资源暂时位于另一个 URL。" },
  { code: 304, phrase: "Not Modified", category: "3xx 重定向", description: "资源未修改，可以使用缓存。" },
  { code: 307, phrase: "Temporary Redirect", category: "3xx 重定向", description: "临时重定向且必须保持原请求方法。" },
  { code: 308, phrase: "Permanent Redirect", category: "3xx 重定向", description: "永久重定向且必须保持原请求方法。" },
  { code: 400, phrase: "Bad Request", category: "4xx 客户端错误", description: "请求语法或参数无效。" },
  { code: 401, phrase: "Unauthorized", category: "4xx 客户端错误", description: "需要有效的身份认证凭据。" },
  { code: 403, phrase: "Forbidden", category: "4xx 客户端错误", description: "服务器理解请求，但拒绝执行。" },
  { code: 404, phrase: "Not Found", category: "4xx 客户端错误", description: "找不到请求的资源。" },
  { code: 405, phrase: "Method Not Allowed", category: "4xx 客户端错误", description: "资源不支持当前请求方法。" },
  { code: 408, phrase: "Request Timeout", category: "4xx 客户端错误", description: "服务器等待请求超时。" },
  { code: 409, phrase: "Conflict", category: "4xx 客户端错误", description: "请求与当前资源状态冲突。" },
  { code: 410, phrase: "Gone", category: "4xx 客户端错误", description: "资源已永久删除。" },
  { code: 413, phrase: "Content Too Large", category: "4xx 客户端错误", description: "请求内容超过服务器允许的大小。" },
  { code: 415, phrase: "Unsupported Media Type", category: "4xx 客户端错误", description: "请求媒体类型不受支持。" },
  { code: 422, phrase: "Unprocessable Content", category: "4xx 客户端错误", description: "语法正确，但语义校验失败。" },
  { code: 429, phrase: "Too Many Requests", category: "4xx 客户端错误", description: "请求频率超过限制。" },
  { code: 500, phrase: "Internal Server Error", category: "5xx 服务端错误", description: "服务器遇到未预期的错误。" },
  { code: 501, phrase: "Not Implemented", category: "5xx 服务端错误", description: "服务器不支持完成请求所需的能力。" },
  { code: 502, phrase: "Bad Gateway", category: "5xx 服务端错误", description: "网关从上游收到无效响应。" },
  { code: 503, phrase: "Service Unavailable", category: "5xx 服务端错误", description: "服务器暂时无法处理请求。" },
  { code: 504, phrase: "Gateway Timeout", category: "5xx 服务端错误", description: "网关等待上游响应超时。" },
];

export const HTTP_METHOD_REFERENCES: readonly HttpMethodReference[] = [
  { method: "GET", safe: true, idempotent: true, description: "读取资源，不应产生服务端副作用。" },
  { method: "POST", safe: false, idempotent: false, description: "提交数据，常用于创建资源或触发动作。" },
  { method: "PUT", safe: false, idempotent: true, description: "用完整表示替换或创建资源。" },
  { method: "PATCH", safe: false, idempotent: false, description: "对资源进行部分修改。" },
  { method: "DELETE", safe: false, idempotent: true, description: "删除资源。" },
  { method: "HEAD", safe: true, idempotent: true, description: "只请求响应头，不返回响应体。" },
  { method: "OPTIONS", safe: true, idempotent: true, description: "查询目标资源支持的通信选项。" },
  { method: "TRACE", safe: true, idempotent: true, description: "回显请求链路，生产环境通常需要谨慎启用。" },
];

export function lookupHttpStatus(code: number): HttpStatusReference | undefined {
  return HTTP_STATUS_REFERENCES.find((entry) => entry.code === code);
}

export function searchHttpReference(query: string): { statuses: HttpStatusReference[]; methods: HttpMethodReference[] } {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return { statuses: [...HTTP_STATUS_REFERENCES], methods: [...HTTP_METHOD_REFERENCES] };
  return {
    statuses: HTTP_STATUS_REFERENCES.filter((entry) => `${entry.code} ${entry.phrase} ${entry.category} ${entry.description}`.toLocaleLowerCase().includes(normalized)),
    methods: HTTP_METHOD_REFERENCES.filter((entry) => `${entry.method} ${entry.description}`.toLocaleLowerCase().includes(normalized)),
  };
}
