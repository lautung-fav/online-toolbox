export interface HexDumpResult {
  text: string;
  kind: string;
  byteLength: number;
}

function printableAscii(byte: number): string {
  return byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : ".";
}

export function parseHexBytes(input: string): Uint8Array {
  const normalized = input.replace(/0x/giu, "").replace(/[^0-9a-f]/giu, "");
  if (!normalized) return new Uint8Array();
  if (normalized.length % 2 !== 0 || !/^[0-9a-f]+$/iu.test(normalized)) throw new Error("请输入偶数位十六进制字节。 ");
  const bytes = new Uint8Array(normalized.length / 2);
  for (let index = 0; index < bytes.length; index += 1) bytes[index] = Number.parseInt(normalized.slice(index * 2, index * 2 + 2), 16);
  return bytes;
}

export function hexDump(bytes: Uint8Array, width = 16): HexDumpResult {
  const safeWidth = Math.max(4, Math.min(32, Math.floor(width)));
  const rows: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += safeWidth) {
    const row = bytes.slice(offset, offset + safeWidth);
    const hex = Array.from(row, (byte) => byte.toString(16).padStart(2, "0")).join(" ").padEnd(safeWidth * 3 - 1, " ");
    const ascii = Array.from(row, printableAscii).join("");
    rows.push(`${offset.toString(16).padStart(8, "0")}  ${hex}  |${ascii}|`);
  }
  return { text: rows.join("\n"), kind: detectBinaryKind(bytes), byteLength: bytes.byteLength };
}

export function detectBinaryKind(bytes: Uint8Array): string {
  const startsWith = (...values: number[]) => values.every((value, index) => bytes[index] === value);
  if (startsWith(0x89, 0x50, 0x4e, 0x47)) return "PNG 图片";
  if (startsWith(0xff, 0xd8, 0xff)) return "JPEG 图片";
  if (startsWith(0x47, 0x49, 0x46, 0x38)) return "GIF 图片";
  if (startsWith(0x25, 0x50, 0x44, 0x46)) return "PDF 文档";
  if (startsWith(0x50, 0x4b, 0x03, 0x04)) return "ZIP / Office / EPUB 容器";
  if (startsWith(0x1f, 0x8b)) return "GZIP 压缩流";
  if (startsWith(0x52, 0x49, 0x46, 0x46)) return "RIFF 容器（WAV/WebP 等）";
  if (startsWith(0x7b) || startsWith(0x5b)) return "可能是 JSON 文本";
  return "未知二进制或纯文本";
}

export function binaryToHexDump(input: ArrayBuffer | Uint8Array): HexDumpResult {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return hexDump(bytes);
}

export interface ProtocolFrameResult {
  bytes: number;
  hex: string;
  crc16Modbus: string;
  crc16Ccitt: string;
  checksum: string;
  xor: string;
  fields: string[];
}

export function crc16Modbus(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc & 0xffff;
}

export function crc16Ccitt(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

export function describeProtocolFrame(input: string): ProtocolFrameResult {
  const bytes = parseHexBytes(input);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(" ");
  const fields = Array.from(bytes, (byte, index) => `byte[${index}] = 0x${byte.toString(16).padStart(2, "0")} (${byte})`);
  const checksum = bytes.reduce((total, byte) => (total + byte) & 0xff, 0);
  const xor = bytes.reduce((total, byte) => total ^ byte, 0);
  return { bytes: bytes.length, hex, crc16Modbus: crc16Modbus(bytes).toString(16).padStart(4, "0"), crc16Ccitt: crc16Ccitt(bytes).toString(16).padStart(4, "0"), checksum: checksum.toString(16).padStart(2, "0"), xor: xor.toString(16).padStart(2, "0"), fields };
}

export interface HarEntry {
  method: string;
  url: string;
  status: number;
  timeMs: number;
  mimeType: string;
  size: number;
}

export function parseHar(input: string): HarEntry[] {
  const parsed = JSON.parse(input) as { log?: { entries?: Array<{ request?: { method?: string; url?: string }; response?: { status?: number; content?: { mimeType?: string; size?: number } }; time?: number }> } };
  return (parsed.log?.entries ?? []).map((entry) => ({ method: entry.request?.method ?? "?", url: entry.request?.url ?? "", status: Number(entry.response?.status ?? 0), timeMs: Number(entry.time ?? 0), mimeType: entry.response?.content?.mimeType ?? "", size: Number(entry.response?.content?.size ?? 0) }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeExtendedJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeExtendedJson);
  if (!isRecord(value)) return value;
  if (typeof value.$oid === "string") return `ObjectId(${value.$oid})`;
  if (typeof value.$date === "string" || typeof value.$date === "number") return new Date(value.$date).toISOString();
  if (typeof value.$numberLong === "string") return `${value.$numberLong}n`;
  if (typeof value.$numberDecimal === "string") return `Decimal128(${value.$numberDecimal})`;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, normalizeExtendedJson(child)]));
}

export function formatBsonText(input: string): string {
  const parsed = JSON.parse(input) as unknown;
  return JSON.stringify(normalizeExtendedJson(parsed), null, 2);
}

function readVarint(bytes: Uint8Array, offset: number): { value: bigint; next: number } {
  let value = BigInt(0);
  let shift = BigInt(0);
  let cursor = offset;
  while (cursor < bytes.length && shift <= BigInt(63)) {
    const byte = bytes[cursor];
    value |= BigInt(byte & 0x7f) << shift;
    cursor += 1;
    if ((byte & 0x80) === 0) return { value, next: cursor };
    shift += BigInt(7);
  }
  throw new Error("Protobuf varint 不完整或过长。 ");
}

export interface ProtobufField {
  field: number;
  wireType: number;
  value: string;
  next: number;
}

export function decodeProtobufHex(input: string): ProtobufField[] {
  const bytes = parseHexBytes(input);
  const fields: ProtobufField[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    const key = readVarint(bytes, offset);
    offset = key.next;
    const field = Number(key.value >> BigInt(3));
    const wireType = Number(key.value & BigInt(7));
    if (!field || wireType === 4 || wireType > 5) throw new Error(`Protobuf 字段 ${field} 的 wire type ${wireType} 不受支持。`);
    if (wireType === 0) {
      const result = readVarint(bytes, offset);
      offset = result.next;
      fields.push({ field, wireType, value: `${result.value} (0x${result.value.toString(16)})`, next: offset });
    } else if (wireType === 1) {
      if (offset + 8 > bytes.length) throw new Error("fixed64 字段超出输入范围。 ");
      const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 8);
      fields.push({ field, wireType, value: `0x${Array.from(bytes.slice(offset, offset + 8), (byte) => byte.toString(16).padStart(2, "0")).join("")} / ${view.getFloat64(0, true)}`, next: offset + 8 });
      offset += 8;
    } else if (wireType === 2) {
      const length = readVarint(bytes, offset);
      offset = length.next;
      const size = Number(length.value);
      if (!Number.isSafeInteger(size) || offset + size > bytes.length) throw new Error("length-delimited 字段超出输入范围。 ");
      const chunk = bytes.slice(offset, offset + size);
      const text = new TextDecoder().decode(chunk);
      const printable = Array.from(chunk).every((byte) => byte === 9 || byte === 10 || (byte >= 0x20 && byte < 0x7f));
      fields.push({ field, wireType, value: printable ? JSON.stringify(text) : `hex:${Array.from(chunk, (byte) => byte.toString(16).padStart(2, "0")).join("")}`, next: offset + size });
      offset += size;
    } else if (wireType === 5) {
      if (offset + 4 > bytes.length) throw new Error("fixed32 字段超出输入范围。 ");
      const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
      fields.push({ field, wireType, value: `0x${Array.from(bytes.slice(offset, offset + 4), (byte) => byte.toString(16).padStart(2, "0")).join("")} / ${view.getFloat32(0, true)}`, next: offset + 4 });
      offset += 4;
    }
  }
  return fields;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/gu, "-").replace(/\//gu, "_").replace(/=+$/u, "");
}

function base64UrlDecode(input: string): Uint8Array {
  const normalized = input.replace(/-/gu, "+").replace(/_/gu, "/").padEnd(Math.ceil(input.length / 4) * 4, "=");
  const binary = atob(normalized);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function signJwtHs256(payloadText: string, secret: string): Promise<string> {
  if (!secret) throw new Error("HS256 密钥不能为空。 ");
  const payload = JSON.parse(payloadText) as unknown;
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = base64UrlEncode(new TextEncoder().encode(JSON.stringify(header)));
  const encodedPayload = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const data = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, data);
  return `${encodedHeader}.${encodedPayload}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export async function verifyJwtHs256(token: string, secret: string): Promise<{ valid: boolean; header: unknown; payload: unknown; reason: string }> {
  const parts = token.trim().split(".");
  if (parts.length !== 3) throw new Error("JWT 必须由 header.payload.signature 三段组成。 ");
  const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0]))) as { alg?: string };
  const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1]))) as Record<string, unknown>;
  if (header.alg !== "HS256") return { valid: false, header, payload, reason: "当前本地执行器只验签 HS256。" };
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("HMAC", key, toArrayBuffer(base64UrlDecode(parts[2])), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  const now = Math.floor(Date.now() / 1000);
  if (valid && typeof payload.exp === "number" && payload.exp < now) return { valid: false, header, payload, reason: "签名正确，但 exp 已过期。" };
  return { valid, header, payload, reason: valid ? "HS256 签名有效。" : "签名不匹配。" };
}

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodeBase32(input: string): Uint8Array {
  const normalized = input.toLocaleUpperCase().replace(/\s|-/gu, "").replace(/=+$/u, "");
  if (!normalized || /[^A-Z2-7]/u.test(normalized)) throw new Error("TOTP Secret 必须是 Base32 字符。 ");
  let buffer = 0;
  let bits = 0;
  const output: number[] = [];
  for (const character of normalized) {
    buffer = (buffer << 5) | BASE32_ALPHABET.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.push((buffer >>> bits) & 0xff);
    }
  }
  return new Uint8Array(output);
}

export async function generateTotp(secret: string, timestampMs = Date.now(), digits = 6, period = 30): Promise<string> {
  if (![6, 8].includes(digits) || !Number.isInteger(period) || period < 1) throw new Error("TOTP 参数无效。 ");
  const counter = Math.floor(timestampMs / 1000 / period);
  const counterBytes = new ArrayBuffer(8);
  const view = new DataView(counterBytes);
  view.setUint32(4, counter >>> 0, false);
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(decodeBase32(secret)), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, counterBytes));
  const offset = digest[digest.length - 1] & 0x0f;
  const code = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3];
  return String(code % 10 ** digits).padStart(digits, "0");
}

const RELATION_MAP: Readonly<Record<string, string>> = {
  "爸爸的妈妈": "奶奶", "妈妈的妈妈": "外婆", "爸爸的爸爸": "爷爷", "妈妈的爸爸": "外公", "爸爸的哥哥": "伯伯", "爸爸的弟弟": "叔叔", "爸爸的姐姐": "姑姑", "爸爸的妹妹": "姑姑", "妈妈的哥哥": "舅舅", "妈妈的弟弟": "舅舅", "妈妈的姐姐": "姨妈", "妈妈的妹妹": "姨妈", "爸爸的妻子": "妈妈", "妈妈的丈夫": "爸爸", "哥哥的孩子": "侄子/侄女", "姐姐的孩子": "外甥/外甥女", "弟弟的孩子": "侄子/侄女", "妹妹的孩子": "外甥/外甥女", "爸爸的爸爸的爸爸": "曾祖父", "爸爸的妈妈的妈妈": "曾外祖母",
};

export function resolveRelative(input: string): string {
  const normalized = input.trim().replace(/[→>]/gu, "的").replace(/\s+/gu, "");
  if (!normalized) throw new Error("请输入称谓链，例如：爸爸的妈妈。 ");
  return RELATION_MAP[normalized] ?? (normalized.endsWith("的我") ? "我" : "暂未收录该组合，请按“谁的谁”继续拆分。 ");
}

export interface PurineFood {
  name: string;
  mg: number;
  category: string;
  tip: string;
}

export const PURINE_FOODS: readonly PurineFood[] = [
  { name: "鸡蛋", mg: 0, category: "低", tip: "通常可作为低嘌呤蛋白来源。" },
  { name: "牛奶", mg: 1.4, category: "低", tip: "注意选择无糖或低糖版本。" },
  { name: "白米饭", mg: 18.4, category: "低", tip: "主食本身嘌呤较低。" },
  { name: "鸡胸肉", mg: 137.4, category: "中", tip: "控制份量，避免浓汤和动物内脏。" },
  { name: "猪肉", mg: 132.6, category: "中", tip: "适量食用，优先清淡烹饪。" },
  { name: "三文鱼", mg: 140, category: "中", tip: "海鲜类需结合个人医嘱控制份量。" },
  { name: "虾", mg: 137.7, category: "中", tip: "不要把汤汁和海鲜一起大量摄入。" },
  { name: "猪肝", mg: 229.1, category: "高", tip: "动物内脏通常属于高嘌呤食物。" },
  { name: "凤尾鱼", mg: 363, category: "高", tip: "高嘌呤海鲜，痛风期应谨慎。" },
  { name: "啤酒", mg: 79, category: "中", tip: "酒精可能影响尿酸代谢，请遵医嘱。" },
];

export function searchPurineFoods(query: string): PurineFood[] {
  const normalized = query.trim().toLocaleLowerCase();
  return PURINE_FOODS.filter((food) => !normalized || `${food.name} ${food.category}`.toLocaleLowerCase().includes(normalized));
}

export function estimatePurineIntake(items: Array<{ food: PurineFood; grams: number }>): number {
  return items.reduce((total, item) => total + item.food.mg * Math.max(0, item.grams) / 100, 0);
}

export function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (character === '"') {
      if (quoted && input[index + 1] === '"') { field += '"'; index += 1; }
      else quoted = !quoted;
    } else if (character === "," && !quoted) { row.push(field); field = ""; }
    else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += character;
  }
  if (quoted) throw new Error("CSV 中有未闭合的引号。 ");
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export function csvToJson(input: string): string {
  const rows = parseCsvRows(input);
  if (!rows.length) return "[]";
  const headers = rows[0].map((header, index) => header.trim() || `column${index + 1}`);
  return JSON.stringify(rows.slice(1).filter((row) => row.some(Boolean)).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]))), null, 2);
}

export function jsonToCsv(input: string): string {
  const parsed = JSON.parse(input) as unknown;
  if (!Array.isArray(parsed) || !parsed.every(isRecord)) throw new Error("JSON 必须是对象数组才能转成 CSV。 ");
  const headers = [...new Set(parsed.flatMap((row) => Object.keys(row)))];
  const escape = (value: unknown) => {
    const text = typeof value === "string" ? value : JSON.stringify(value);
    return /[",\r\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text;
  };
  return [headers.map(escape).join(","), ...parsed.map((row) => headers.map((header) => escape(row[header] ?? "")).join(","))].join("\r\n");
}

export function simpleYamlToJson(input: string): string {
  const object: Record<string, unknown> = {};
  for (const rawLine of input.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf(":");
    if (separator < 1) throw new Error("当前 YAML 子集需要使用 key: value 形式。 ");
    const key = line.slice(0, separator).trim();
    const rawValue = line.slice(separator + 1).trim();
    object[key] = rawValue === "true" ? true : rawValue === "false" ? false : rawValue === "null" ? null : /^-?\d+(?:\.\d+)?$/u.test(rawValue) ? Number(rawValue) : rawValue.replace(/^['"]|['"]$/gu, "");
  }
  return JSON.stringify(object, null, 2);
}

export function jsonToSimpleYaml(input: string): string {
  const parsed = JSON.parse(input) as unknown;
  if (!isRecord(parsed)) throw new Error("当前 YAML 子集只输出 JSON 对象。 ");
  return Object.entries(parsed).map(([key, value]) => `${key}: ${typeof value === "string" ? JSON.stringify(value) : String(value)}`).join("\n");
}

export function escapeXml(value: string): string {
  return value.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/"/gu, "&quot;").replace(/'/gu, "&#39;");
}

export function sanitizeSvgMarkup(input: string): string {
  if (!/<svg(?:\s|>)/iu.test(input)) throw new Error("输入必须包含一个 SVG 根元素。 ");
  return input
    .replace(/<script[\s\S]*?<\/script>/giu, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*')/giu, "")
    .replace(/(?:href|xlink:href)\s*=\s*(?:"|')\s*javascript:[^"']*(?:"|')/giu, "");
}

export function renderSimpleMermaidSvg(input: string): string {
  const nodeLabels = new Map<string, string>();
  const edges: Array<[string, string]> = [];
  for (const line of input.split(/\r?\n/u)) {
    if (!line.trim() || /^(?:graph|flowchart)\s/iu.test(line.trim())) continue;
    const match = /^\s*([\w-]+)(?:\[([^\]]+)\]|\(([^)]+)\))?\s*--+>\s*([\w-]+)(?:\[([^\]]+)\]|\(([^)]+)\))?/u.exec(line);
    if (!match) continue;
    const [, from, fromSquare, fromRound, to, toSquare, toRound] = match;
    nodeLabels.set(from, fromSquare ?? fromRound ?? from);
    nodeLabels.set(to, toSquare ?? toRound ?? to);
    edges.push([from, to]);
  }
  if (!nodeLabels.size) throw new Error("当前预览需要类似 A[开始] --> B[结束] 的 flowchart 语法。 ");
  const nodes = [...nodeLabels.keys()];
  const width = 340;
  const height = Math.max(150, nodes.length * 92 + 30);
  const positions = new Map(nodes.map((node, index) => [node, { x: 30, y: 20 + index * 92 }]));
  const lines = edges.map(([from, to]) => { const start = positions.get(from); const end = positions.get(to); if (!start || !end) return ""; return `<path d="M${start.x + 140} ${start.y + 32} L${end.x + 140} ${end.y}" stroke="#1768ee" stroke-width="2" marker-end="url(#arrow)"/>`; }).join("");
  const boxes = nodes.map((node) => { const position = positions.get(node)!; return `<g><rect x="${position.x}" y="${position.y}" width="280" height="64" rx="10" fill="#eef5ff" stroke="#1768ee"/><text x="${position.x + 140}" y="${position.y + 38}" fill="#17325c" font-size="16" text-anchor="middle">${escapeXml(nodeLabels.get(node) ?? node)}</text></g>`; }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#1768ee"/></marker></defs>${lines}${boxes}</svg>`;
}

export function renderMindMapSvg(input: string): string {
  const entries = input.split(/\r?\n/u).map((line) => { const match = /^\s*(#{1,6}|[-*])\s+(.+)$/u.exec(line); return match ? { level: match[1].startsWith("#") ? match[1].length : 2, text: match[2].trim() } : null; }).filter((entry): entry is { level: number; text: string } => Boolean(entry));
  if (!entries.length) throw new Error("请输入 Markdown 标题或列表。 ");
  const width = 760;
  const height = Math.max(140, entries.length * 58 + 30);
  const boxes = entries.map((entry, index) => { const x = 24 + (entry.level - 1) * 38; const y = 18 + index * 58; return `<g><rect x="${x}" y="${y}" width="${width - x - 24}" height="38" rx="8" fill="${entry.level === 1 ? "#1768ee" : "#eef5ff"}" stroke="#1768ee"/><text x="${x + 14}" y="${y + 25}" fill="${entry.level === 1 ? "#ffffff" : "#17325c"}" font-size="15">${escapeXml(entry.text)}</text></g>`; }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/>${boxes}</svg>`;
}

export interface CocaWord {
  word: string;
  rank: number;
  level: string;
  meaning: string;
}

export const COCA_SAMPLE: readonly CocaWord[] = [
  { word: "the", rank: 1, level: "核心", meaning: "这；该" },
  { word: "be", rank: 2, level: "核心", meaning: "是；存在" },
  { word: "and", rank: 3, level: "核心", meaning: "和；并且" },
  { word: "tool", rank: 1800, level: "高考", meaning: "工具" },
  { word: "browser", rank: 4200, level: "四六级", meaning: "浏览器" },
  { word: "privacy", rank: 5200, level: "四六级", meaning: "隐私" },
  { word: "algorithm", rank: 7800, level: "雅思托福", meaning: "算法" },
  { word: "concurrency", rank: 14500, level: "GRE", meaning: "并发" },
  { word: "resilient", rank: 16200, level: "GRE", meaning: "有韧性的" },
];

export function searchCocaWord(input: string): CocaWord | undefined {
  const normalized = input.trim().toLocaleLowerCase();
  return COCA_SAMPLE.find((word) => word.word === normalized);
}

export function analyzeCocaText(input: string): { total: number; known: number; coverage: number; unknown: string[] } {
  const words = input.toLocaleLowerCase().match(/[a-z]+/gu) ?? [];
  const unique = [...new Set(words)];
  const known = unique.filter((word) => searchCocaWord(word));
  return { total: words.length, known: known.length, coverage: unique.length ? known.length / unique.length : 0, unknown: unique.filter((word) => !searchCocaWord(word)).slice(0, 40) };
}
