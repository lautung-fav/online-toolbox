export function parseJson(input: string): unknown {
  return JSON.parse(input);
}

export function formatJson(input: string, indent = 2): string {
  return JSON.stringify(parseJson(input), null, indent);
}

export function compactJson(input: string): string {
  return JSON.stringify(parseJson(input));
}

export function encodeBase64(input: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  const encoded = btoa(binary);
  // ticket #19：URL-safe 变体（+ → -、/ → _、去掉 = 填充）。
  return urlSafe ? encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : encoded;
}

export function decodeBase64(input: string): string {
  // ticket #19：容错解码——URL-safe 字符归一、自动补 = 填充（对齐本地版 b64ToUtf8 的宽容行为）。
  const normalized = input
    .replace(/\s/g, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export interface TextStats {
  characters: number;
  nonWhitespace: number;
  chineseCharacters: number;
  words: number;
  lines: number;
}

export function countText(input: string): TextStats {
  const trimmed = input.trim();
  const words = trimmed ? trimmed.split(/\s+/u).length : 0;
  return {
    characters: Array.from(input).length,
    nonWhitespace: Array.from(input).filter((character) => !/\s/u.test(character)).length,
    chineseCharacters: Array.from(input).filter((character) => /[\u4e00-\u9fff]/u.test(character)).length,
    words,
    lines: input ? input.split(/\r?\n/u).length : 0,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

export function toggleId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export function calculatePercentage(base: number, percentage: number): number {
  return (base * percentage) / 100;
}

export function calculateBmi(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  return weightKg / (heightM * heightM);
}

export function bmiLabel(bmi: number): string {
  if (bmi < 18.5) return "偏瘦";
  if (bmi < 24) return "正常";
  if (bmi < 28) return "超重";
  return "肥胖";
}

function parseDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

export function differenceInDays(start: string, end: string): number {
  const startDate = parseDateOnly(start);
  const endDate = parseDateOnly(end);
  if (!startDate || !endDate) return Number.NaN;
  return Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000);
}

export function addDays(dateValue: string, days: number): string {
  const date = parseDateOnly(dateValue);
  if (!date || !Number.isInteger(days)) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function timestampToIso(timestamp: number, unit: "seconds" | "milliseconds"): string {
  const milliseconds = unit === "seconds" ? timestamp * 1000 : timestamp;
  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) throw new Error("无效的时间戳");
  return date.toISOString();
}
