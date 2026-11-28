export type SubtitleFormat = "srt" | "vtt" | "lrc";

export interface SubtitleCue {
  startMs: number;
  endMs: number;
  text: string;
}

function parseSubtitleTimestamp(value: string): number {
  const normalized = value.trim().replace(",", ".");
  const parts = normalized.split(":");
  if (parts.length !== 2 && parts.length !== 3) throw new Error(`无法解析字幕时间：${value}`);
  const secondsPart = parts.pop() ?? "";
  const minutesPart = parts.pop() ?? "";
  const hoursPart = parts.pop() ?? "0";
  const seconds = Number(secondsPart);
  const minutes = Number(minutesPart);
  const hours = Number(hoursPart);
  if (!Number.isFinite(seconds) || !Number.isFinite(minutes) || !Number.isFinite(hours) || seconds < 0 || minutes < 0 || hours < 0 || seconds >= 60 || minutes >= 60) {
    throw new Error(`字幕时间无效：${value}`);
  }
  return Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
}

function parseLrcTimestamp(value: string): number {
  const match = /^(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?$/u.exec(value.trim());
  if (!match) throw new Error(`无法解析 LRC 时间：${value}`);
  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  const fraction = (match[3] ?? "0").padEnd(3, "0").slice(0, 3);
  if (seconds >= 60) throw new Error(`LRC 秒数无效：${value}`);
  return (minutes * 60 + seconds) * 1000 + Number(fraction);
}

function parseSrtOrVtt(input: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const blocks = input.replace(/^\uFEFF/u, "").replace(/\r/g, "").split(/\n{2,}/u);
  for (const block of blocks) {
    const lines = block.split("\n");
    const timestampIndex = lines.findIndex((line) => line.includes("-->"));
    if (timestampIndex < 0) continue;
    const [startValue, endValueWithSettings] = lines[timestampIndex].split("-->");
    const endValue = endValueWithSettings?.trim().split(/\s+/u)[0] ?? "";
    if (!startValue || !endValue) continue;
    const text = lines.slice(timestampIndex + 1).join("\n").trim();
    if (!text) continue;
    const startMs = parseSubtitleTimestamp(startValue);
    const endMs = parseSubtitleTimestamp(endValue);
    if (endMs < startMs) throw new Error("字幕结束时间不能早于开始时间。");
    cues.push({ startMs, endMs, text });
  }
  return cues.sort((left, right) => left.startMs - right.startMs);
}

function parseLrc(input: string): SubtitleCue[] {
  const rawCues: Array<{ startMs: number; text: string }> = [];
  for (const line of input.replace(/^\uFEFF/u, "").replace(/\r/g, "").split("\n")) {
    const tags = [...line.matchAll(/\[(\d{1,3}:\d{2}(?:[.:]\d{1,3})?)\]/gu)];
    if (!tags.length) continue;
    const lastTag = tags[tags.length - 1];
    const text = line.slice((lastTag.index ?? 0) + lastTag[0].length).trim();
    if (!text) continue;
    for (const tag of tags) rawCues.push({ startMs: parseLrcTimestamp(tag[1]), text });
  }
  rawCues.sort((left, right) => left.startMs - right.startMs);
  return rawCues.map((cue, index) => {
    const nextStart = rawCues[index + 1]?.startMs;
    return { startMs: cue.startMs, endMs: nextStart && nextStart > cue.startMs ? nextStart : cue.startMs + 2000, text: cue.text };
  });
}

export function parseSubtitles(input: string, format: SubtitleFormat): SubtitleCue[] {
  if (!input.trim()) return [];
  return format === "lrc" ? parseLrc(input) : parseSrtOrVtt(input);
}

export function offsetSubtitleCues(cues: readonly SubtitleCue[], offsetMs: number): SubtitleCue[] {
  if (!Number.isFinite(offsetMs)) throw new Error("时间偏移必须是有效数字。");
  return cues.map((cue) => {
    const startMs = Math.max(0, Math.round(cue.startMs + offsetMs));
    const endMs = Math.max(startMs, Math.round(cue.endMs + offsetMs));
    return { ...cue, startMs, endMs };
  });
}

function formatSrtOrVttTimestamp(milliseconds: number, separator: "," | "."): string {
  const value = Math.max(0, Math.round(milliseconds));
  const hours = Math.floor(value / 3_600_000);
  const minutes = Math.floor((value % 3_600_000) / 60_000);
  const seconds = Math.floor((value % 60_000) / 1000);
  const millis = value % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}${separator}${String(millis).padStart(3, "0")}`;
}

function formatLrcTimestamp(milliseconds: number): string {
  const value = Math.max(0, Math.round(milliseconds));
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.floor((value % 60_000) / 1000);
  const hundredths = Math.floor((value % 1000) / 10);
  return `[${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}]`;
}

export function serializeSubtitles(cues: readonly SubtitleCue[], format: SubtitleFormat): string {
  if (format === "lrc") return cues.map((cue) => `${formatLrcTimestamp(cue.startMs)}${cue.text}`).join("\n");
  if (format === "vtt") {
    return ["WEBVTT", "", ...cues.flatMap((cue) => [
      `${formatSrtOrVttTimestamp(cue.startMs, ".")} --> ${formatSrtOrVttTimestamp(cue.endMs, ".")}`,
      cue.text,
      "",
    ])].join("\n").trimEnd() + (cues.length ? "\n" : "");
  }
  return cues.map((cue, index) => `${index + 1}\n${formatSrtOrVttTimestamp(cue.startMs, ",")} --> ${formatSrtOrVttTimestamp(cue.endMs, ",")}\n${cue.text}`).join("\n\n");
}

export function convertSubtitles(input: string, from: SubtitleFormat, to: SubtitleFormat, offsetMs = 0): string {
  return serializeSubtitles(offsetSubtitleCues(parseSubtitles(input, from), offsetMs), to);
}

export interface PcmAudioData {
  sampleRate: number;
  channels: readonly Float32Array[];
}

function validatePcmAudio(audio: PcmAudioData): { length: number; channelCount: number } {
  if (!Number.isInteger(audio.sampleRate) || audio.sampleRate <= 0) throw new Error("音频采样率无效。");
  if (!audio.channels.length) throw new Error("音频没有可处理的声道。");
  const length = audio.channels[0].length;
  if (!length) throw new Error("音频没有采样数据。");
  if (audio.channels.some((channel) => channel.length !== length)) throw new Error("音频声道长度不一致。");
  return { length, channelCount: audio.channels.length };
}

export function audioDurationSeconds(audio: PcmAudioData): number {
  const { length } = validatePcmAudio(audio);
  return length / audio.sampleRate;
}

export function processPcmAudio(audio: PcmAudioData, options: { startSeconds?: number; endSeconds?: number; gainDb?: number; fadeInSeconds?: number; fadeOutSeconds?: number } = {}): PcmAudioData {
  const original = validatePcmAudio(audio);
  const startSeconds = Math.max(0, options.startSeconds ?? 0);
  const endSeconds = options.endSeconds === undefined ? original.length / audio.sampleRate : options.endSeconds;
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || endSeconds <= startSeconds) throw new Error("音频裁切区间无效。");
  const startIndex = Math.min(original.length - 1, Math.floor(startSeconds * audio.sampleRate));
  const endIndex = Math.min(original.length, Math.ceil(endSeconds * audio.sampleRate));
  if (endIndex <= startIndex) throw new Error("音频裁切区间没有采样数据。");
  const result: PcmAudioData = {
    sampleRate: audio.sampleRate,
    channels: audio.channels.map((channel) => channel.slice(startIndex, endIndex)),
  };
  const gainDb = options.gainDb ?? 0;
  if (!Number.isFinite(gainDb)) throw new Error("音量必须是有效数字。");
  const gain = 10 ** (gainDb / 20);
  const fadeInSamples = Math.min(result.channels[0].length, Math.max(0, Math.round((options.fadeInSeconds ?? 0) * result.sampleRate)));
  const fadeOutSamples = Math.min(result.channels[0].length, Math.max(0, Math.round((options.fadeOutSeconds ?? 0) * result.sampleRate)));
  const length = result.channels[0].length;
  const channels = result.channels.map((channel) => {
    const output = new Float32Array(length);
    for (let index = 0; index < length; index += 1) {
      let multiplier = gain;
      if (fadeInSamples > 1 && index < fadeInSamples) multiplier *= index / (fadeInSamples - 1);
      if (fadeOutSamples > 1 && index >= length - fadeOutSamples) multiplier *= (length - 1 - index) / (fadeOutSamples - 1);
      const sample = channel[index] * multiplier;
      const bounded = Math.max(-1, Math.min(1, Number.isFinite(sample) ? sample : 0));
      output[index] = Object.is(bounded, -0) ? 0 : bounded;
    }
    return output;
  });
  return { sampleRate: result.sampleRate, channels };
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
}

export function encodeWav(audio: PcmAudioData): Uint8Array {
  const { length, channelCount } = validatePcmAudio(audio);
  if (channelCount > 32) throw new Error("声道数量超出 WAV 导出范围。");
  const dataSize = length * channelCount * 2;
  const output = new Uint8Array(44 + dataSize);
  const view = new DataView(output.buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * channelCount * 2, true);
  view.setUint16(32, channelCount * 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let index = 0; index < length; index += 1) {
    for (const channel of audio.channels) {
      const sample = Math.max(-1, Math.min(1, Number.isFinite(channel[index]) ? channel[index] : 0));
      view.setInt16(offset, sample < 0 ? sample * 32768 : sample * 32767, true);
      offset += 2;
    }
  }
  return output;
}

export interface WorldClockZone {
  id: string;
  label: string;
  timeZone: string;
}

export const WORLD_CLOCK_ZONES: readonly WorldClockZone[] = [
  { id: "shanghai", label: "中国·上海", timeZone: "Asia/Shanghai" },
  { id: "tokyo", label: "日本·东京", timeZone: "Asia/Tokyo" },
  { id: "singapore", label: "新加坡", timeZone: "Asia/Singapore" },
  { id: "london", label: "英国·伦敦", timeZone: "Europe/London" },
  { id: "new-york", label: "美国·纽约", timeZone: "America/New_York" },
  { id: "los-angeles", label: "美国·洛杉矶", timeZone: "America/Los_Angeles" },
  { id: "sydney", label: "澳大利亚·悉尼", timeZone: "Australia/Sydney" },
  { id: "utc", label: "UTC", timeZone: "UTC" },
];

export interface WorldClockReading {
  date: string;
  time: string;
  zone: string;
}

export function formatWorldClock(now: Date | number, timeZone: string, locale = "zh-CN"): WorldClockReading {
  const date = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(date.getTime())) throw new Error("当前时间无效。");
  const formatter = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium", timeStyle: "long" });
  const parts = formatter.formatToParts(date);
  const find = (type: Intl.DateTimeFormatPartTypes): string => parts.find((part) => part.type === type)?.value ?? "";
  const dateLabel = new Intl.DateTimeFormat(locale, { timeZone, year: "numeric", month: "short", day: "numeric", weekday: "short" }).format(date);
  const timeLabel = `${find("hour")}:${find("minute").padStart(2, "0")}:${find("second").padStart(2, "0")}`;
  const zone = parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone;
  return { date: dateLabel, time: timeLabel, zone };
}

export interface TypingMetrics {
  typedCharacters: number;
  correctCharacters: number;
  incorrectCharacters: number;
  remainingCharacters: number;
  accuracy: number;
  charactersPerMinute: number;
}

export function calculateTypingMetrics(reference: string, input: string, elapsedMs: number): TypingMetrics {
  const referenceCharacters = Array.from(reference);
  const inputCharacters = Array.from(input);
  let correctCharacters = 0;
  for (let index = 0; index < inputCharacters.length; index += 1) if (inputCharacters[index] === referenceCharacters[index]) correctCharacters += 1;
  const typedCharacters = inputCharacters.length;
  const elapsedMinutes = Math.max(0, elapsedMs) / 60_000;
  return {
    typedCharacters,
    correctCharacters,
    incorrectCharacters: typedCharacters - correctCharacters,
    remainingCharacters: Math.max(0, referenceCharacters.length - typedCharacters),
    accuracy: typedCharacters ? (correctCharacters * 100) / typedCharacters : 0,
    charactersPerMinute: elapsedMinutes > 0 ? correctCharacters / elapsedMinutes : 0,
  };
}

export type MemoryTheme = "emoji" | "flags" | "animals" | "fruits" | "numbers" | "hanzi";

export interface MemoryCard {
  id: string;
  pairId: string;
  value: string;
  matched: boolean;
}

export const MEMORY_THEME_ITEMS: Readonly<Record<MemoryTheme, readonly string[]>> = {
  emoji: ["😀", "🎨", "🚀", "🌈", "🍀", "🎵", "🔥", "🌙", "⭐", "🧩", "🎯", "🦄", "🍉", "🐳", "🌻", "🎁", "⚽", "🍩"],
  flags: ["🇨🇳", "🇯🇵", "🇰🇷", "🇺🇸", "🇬🇧", "🇫🇷", "🇩🇪", "🇮🇹", "🇪🇸", "🇦🇺", "🇨🇦", "🇧🇷", "🇮🇳", "🇸🇬", "🇳🇿", "🇲🇽", "🇿🇦", "🇪🇬"],
  animals: ["猫", "狗", "熊", "兔", "虎", "狮", "象", "猴", "狐", "鹿", "鲸", "鹰", "鸽", "鱼", "龟", "牛", "马", "羊"],
  fruits: ["苹果", "香蕉", "橙子", "葡萄", "草莓", "西瓜", "桃子", "梨", "芒果", "樱桃", "柠檬", "猕猴桃", "菠萝", "石榴", "蓝莓", "椰子", "李子", "杏"],
  numbers: ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八"],
  hanzi: ["春", "夏", "秋", "冬", "东", "西", "南", "北", "风", "雨", "山", "水", "日", "月", "星", "云", "花", "木"],
};

function randomIndex(length: number, random: () => number): number {
  if (length <= 0) throw new Error("没有可供随机选择的选项。");
  const value = random();
  const normalized = Number.isFinite(value) ? Math.max(0, Math.min(0.999999999, value)) : 0;
  return Math.floor(normalized * length);
}

function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const output = [...values];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const other = randomIndex(index + 1, random);
    [output[index], output[other]] = [output[other], output[index]];
  }
  return output;
}

export function createMemoryDeck(theme: MemoryTheme, pairs: number, random: () => number = Math.random): MemoryCard[] {
  const values = MEMORY_THEME_ITEMS[theme];
  const pairCount = Math.max(2, Math.min(values.length, Math.floor(pairs)));
  const cards = values.slice(0, pairCount).flatMap((value, index) => [
    { id: `${index}-a`, pairId: String(index), value, matched: false },
    { id: `${index}-b`, pairId: String(index), value, matched: false },
  ]);
  return shuffled(cards, random);
}

export function parseChoiceOptions(input: string): string[] {
  return input.split(/[\r\n,，]+/u).map((value) => value.trim()).filter(Boolean);
}

export function chooseRandomOption(options: readonly string[], random: () => number = Math.random): string {
  return options[randomIndex(options.length, random)];
}

export function drawRandomOptions(options: readonly string[], count: number, random: () => number = Math.random): string[] {
  if (!options.length) throw new Error("请先提供至少一个选项。");
  const drawCount = Math.max(1, Math.min(options.length, Math.floor(count)));
  return shuffled(options, random).slice(0, drawCount);
}

export interface PasswordOptions {
  length: number;
  lowercase: boolean;
  uppercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous?: boolean;
}

const PASSWORD_GROUPS = {
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  numbers: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?/",
} as const;

function passwordRandomChar(characters: string, random: () => number): string {
  return characters[randomIndex(characters.length, random)];
}

export function generatePassword(options: PasswordOptions, random: () => number = Math.random): string {
  const selectedGroups = (Object.keys(PASSWORD_GROUPS) as Array<keyof typeof PASSWORD_GROUPS>).filter((group) => options[group]);
  if (!selectedGroups.length) throw new Error("请至少选择一种字符类型。");
  const length = Math.floor(options.length);
  if (!Number.isInteger(length) || length < 4 || length > 128) throw new Error("密码长度必须在 4 到 128 之间。");
  const removeAmbiguous = (value: string) => options.excludeAmbiguous ? value.replace(/[Il1O0o]/gu, "") : value;
  const groups = selectedGroups.map((group) => removeAmbiguous(PASSWORD_GROUPS[group])).filter(Boolean);
  if (!groups.length) throw new Error("排除易混淆字符后没有可用字符。");
  const all = groups.join("");
  const characters = groups.map((group) => passwordRandomChar(group, random));
  while (characters.length < length) characters.push(passwordRandomChar(all, random));
  return shuffled(characters, random).join("");
}

export interface AsciiEntry {
  code: number;
  hex: string;
  octal: string;
  binary: string;
  character: string;
  display: string;
  escape: string;
}

const ASCII_CONTROL_NAMES: Readonly<Record<number, string>> = {
  0: "NUL", 1: "SOH", 2: "STX", 3: "ETX", 4: "EOT", 5: "ENQ", 6: "ACK", 7: "BEL", 8: "BS", 9: "TAB", 10: "LF", 11: "VT", 12: "FF", 13: "CR", 14: "SO", 15: "SI", 16: "DLE", 17: "DC1", 18: "DC2", 19: "DC3", 20: "DC4", 21: "NAK", 22: "SYN", 23: "ETB", 24: "CAN", 25: "EM", 26: "SUB", 27: "ESC", 28: "FS", 29: "GS", 30: "RS", 31: "US", 127: "DEL",
};

const ASCII_ESCAPES: Readonly<Record<number, string>> = { 0: "\\0", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r", 27: "\\e" };

export function createAsciiTable(includeExtended = false): AsciiEntry[] {
  const end = includeExtended ? 256 : 128;
  return Array.from({ length: end }, (_, code) => {
    const character = String.fromCharCode(code);
    const controlName = ASCII_CONTROL_NAMES[code];
    return {
      code,
      hex: code.toString(16).toUpperCase().padStart(2, "0"),
      octal: code.toString(8).padStart(3, "0"),
      binary: code.toString(2).padStart(8, "0"),
      character,
      display: controlName ?? (code === 32 ? "SPACE" : character),
      escape: ASCII_ESCAPES[code] ?? (controlName ? `\\x${code.toString(16).padStart(2, "0")}` : character),
    };
  });
}

export function searchAsciiTable(query: string, includeExtended = false): AsciiEntry[] {
  // ticket #19：查询自动剥 0x/0X 前缀（对齐本地版十六进制筛选）；带前缀的纯十六进制串按 HEX 字段精确匹配。
  const trimmed = query.trim();
  const hexPrefixed = /^0x[0-9a-f]+$/iu.test(trimmed);
  const normalized = trimmed.replace(/^0x/iu, "").toLocaleLowerCase();
  const entries = createAsciiTable(includeExtended);
  if (!normalized) return entries;
  if (hexPrefixed) {
    const hexMatches = entries.filter((entry) => entry.hex === normalized.toUpperCase().padStart(2, "0"));
    if (hexMatches.length) return hexMatches;
  }
  const exact = entries.filter((entry) => entry.character === query || entry.display === query);
  if (exact.length) return exact;
  return entries.filter((entry) => `${entry.code} ${entry.hex} ${entry.octal} ${entry.binary} ${entry.character} ${entry.display} ${entry.escape}`.toLocaleLowerCase().includes(normalized));
}

export interface PinyinSyllable {
  tone: string;
  number: string;
  initial: string;
}

function pinyin(tone: string, number: string, initial: string): PinyinSyllable {
  return { tone, number, initial };
}

export const HANZI_PINYIN_DICTIONARY: Readonly<Record<string, PinyinSyllable>> = {
  你: pinyin("nǐ", "ni3", "n"), 好: pinyin("hǎo", "hao3", "h"), 我: pinyin("wǒ", "wo3", "w"), 是: pinyin("shì", "shi4", "sh"), 的: pinyin("de", "de5", "d"), 了: pinyin("le", "le5", "l"), 不: pinyin("bù", "bu4", "b"), 在: pinyin("zài", "zai4", "z"), 人: pinyin("rén", "ren2", "r"), 有: pinyin("yǒu", "you3", "y"), 这: pinyin("zhè", "zhe4", "zh"), 个: pinyin("gè", "ge4", "g"), 上: pinyin("shàng", "shang4", "sh"), 们: pinyin("men", "men5", "m"), 来: pinyin("lái", "lai2", "l"), 到: pinyin("dào", "dao4", "d"), 时: pinyin("shí", "shi2", "sh"), 大: pinyin("dà", "da4", "d"), 地: pinyin("dì", "di4", "d"), 为: pinyin("wéi", "wei2", "w"), 子: pinyin("zǐ", "zi3", "z"), 中: pinyin("zhōng", "zhong1", "zh"), 国: pinyin("guó", "guo2", "g"), 年: pinyin("nián", "nian2", "n"), 会: pinyin("huì", "hui4", "h"), 可: pinyin("kě", "ke3", "k"), 以: pinyin("yǐ", "yi3", "y"), 学: pinyin("xué", "xue2", "x"), 生: pinyin("shēng", "sheng1", "sh"), 工: pinyin("gōng", "gong1", "g"), 作: pinyin("zuò", "zuo4", "z"), 他: pinyin("tā", "ta1", "t"), 她: pinyin("tā", "ta1", "t"), 它: pinyin("tā", "ta1", "t"), 日: pinyin("rì", "ri4", "r"), 月: pinyin("yuè", "yue4", "y"), 天: pinyin("tiān", "tian1", "t"), 说: pinyin("shuō", "shuo1", "sh"), 看: pinyin("kàn", "kan4", "k"), 听: pinyin("tīng", "ting1", "t"), 读: pinyin("dú", "du2", "d"), 写: pinyin("xiě", "xie3", "x"), 知: pinyin("zhī", "zhi1", "zh"), 道: pinyin("dào", "dao4", "d"), 想: pinyin("xiǎng", "xiang3", "x"), 要: pinyin("yào", "yao4", "y"), 能: pinyin("néng", "neng2", "n"), 给: pinyin("gěi", "gei3", "g"), 用: pinyin("yòng", "yong4", "y"), 过: pinyin("guò", "guo4", "g"), 去: pinyin("qù", "qu4", "q"), 下: pinyin("xià", "xia4", "x"), 里: pinyin("lǐ", "li3", "l"), 外: pinyin("wài", "wai4", "w"), 家: pinyin("jiā", "jia1", "j"), 自: pinyin("zì", "zi4", "z"), 己: pinyin("jǐ", "ji3", "j"), 前: pinyin("qián", "qian2", "q"), 后: pinyin("hòu", "hou4", "h"), 左: pinyin("zuǒ", "zuo3", "z"), 右: pinyin("yòu", "you4", "y"), 东: pinyin("dōng", "dong1", "d"), 西: pinyin("xī", "xi1", "x"), 南: pinyin("nán", "nan2", "n"), 北: pinyin("běi", "bei3", "b"), 京: pinyin("jīng", "jing1", "j"), 沪: pinyin("hù", "hu4", "h"), 广: pinyin("guǎng", "guang3", "g"), 深: pinyin("shēn", "shen1", "sh"), 城: pinyin("chéng", "cheng2", "ch"), 市: pinyin("shì", "shi4", "sh"), 高: pinyin("gāo", "gao1", "g"), 兴: pinyin("xìng", "xing4", "x"), 开: pinyin("kāi", "kai1", "k"), 心: pinyin("xīn", "xin1", "x"), 快: pinyin("kuài", "kuai4", "k"), 乐: pinyin("lè", "le4", "l"), 新: pinyin("xīn", "xin1", "x"), 旧: pinyin("jiù", "jiu4", "j"), 长: pinyin("cháng", "chang2", "ch"), 短: pinyin("duǎn", "duan3", "d"), 多: pinyin("duō", "duo1", "d"), 少: pinyin("shǎo", "shao3", "sh"), 最: pinyin("zuì", "zui4", "z"), 很: pinyin("hěn", "hen3", "h"), 更: pinyin("gèng", "geng4", "g"), 又: pinyin("yòu", "you4", "y"), 也: pinyin("yě", "ye3", "y"), 都: pinyin("dōu", "dou1", "d"), 还: pinyin("hái", "hai2", "h"), 才: pinyin("cái", "cai2", "c"), 就: pinyin("jiù", "jiu4", "j"), 因: pinyin("yīn", "yin1", "y"), 果: pinyin("guǒ", "guo3", "g"), 如: pinyin("rú", "ru2", "r"), 何: pinyin("hé", "he2", "h"), 问: pinyin("wèn", "wen4", "w"), 题: pinyin("tí", "ti2", "t"), 答: pinyin("dá", "da2", "d"), 案: pinyin("àn", "an4", ""), 方: pinyin("fāng", "fang1", "f"), 法: pinyin("fǎ", "fa3", "f"), 名: pinyin("míng", "ming2", "m"), 字: pinyin("zì", "zi4", "z"), 文: pinyin("wén", "wen2", "w"), 本: pinyin("běn", "ben3", "b"), 书: pinyin("shū", "shu1", "sh"), 电: pinyin("diàn", "dian4", "d"), 脑: pinyin("nǎo", "nao3", "n"), 手: pinyin("shǒu", "shou3", "sh"), 机: pinyin("jī", "ji1", "j"), 网: pinyin("wǎng", "wang3", "w"), 络: pinyin("luò", "luo4", "l"), 信: pinyin("xìn", "xin4", "x"), 息: pinyin("xī", "xi1", "x"), 数: pinyin("shù", "shu4", "sh"), 据: pinyin("jù", "ju4", "j"), 表: pinyin("biǎo", "biao3", "b"), 格: pinyin("gé", "ge2", "g"), 图: pinyin("tú", "tu2", "t"), 片: pinyin("piàn", "pian4", "p"), 音: pinyin("yīn", "yin1", "y"), 频: pinyin("pín", "pin2", "p"), 视: pinyin("shì", "shi4", "sh"), 件: pinyin("jiàn", "jian4", "j"), 间: pinyin("jiān", "jian1", "j"), 分: pinyin("fēn", "fen1", "f"), 秒: pinyin("miǎo", "miao3", "m"), 现: pinyin("xiàn", "xian4", "x"), 今: pinyin("jīn", "jin1", "j"), 明: pinyin("míng", "ming2", "m"), 昨: pinyin("zuó", "zuo2", "z"), 早: pinyin("zǎo", "zao3", "z"), 晚: pinyin("wǎn", "wan3", "w"), 午: pinyin("wǔ", "wu3", "w"), 吃: pinyin("chī", "chi1", "ch"), 喝: pinyin("hē", "he1", "h"), 水: pinyin("shuǐ", "shui3", "sh"), 火: pinyin("huǒ", "huo3", "h"), 山: pinyin("shān", "shan1", "sh"), 海: pinyin("hǎi", "hai3", "h"), 气: pinyin("qì", "qi4", "q"), 风: pinyin("fēng", "feng1", "f"), 雨: pinyin("yǔ", "yu3", "y"), 雪: pinyin("xuě", "xue3", "x"), 云: pinyin("yún", "yun2", "y"), 花: pinyin("huā", "hua1", "h"), 草: pinyin("cǎo", "cao3", "c"), 树: pinyin("shù", "shu4", "sh"), 木: pinyin("mù", "mu4", "m"), 金: pinyin("jīn", "jin1", "j"), 土: pinyin("tǔ", "tu3", "t"), 石: pinyin("shí", "shi2", "sh"), 白: pinyin("bái", "bai2", "b"), 黑: pinyin("hēi", "hei1", "h"), 红: pinyin("hóng", "hong2", "h"), 黄: pinyin("huáng", "huang2", "h"), 蓝: pinyin("lán", "lan2", "l"), 绿: pinyin("lǜ", "lv4", "l"), 光: pinyin("guāng", "guang1", "g"), 亮: pinyin("liàng", "liang4", "l"), 爱: pinyin("ài", "ai4", ""), 朋: pinyin("péng", "peng2", "p"), 友: pinyin("yǒu", "you3", "y"), 父: pinyin("fù", "fu4", "f"), 母: pinyin("mǔ", "mu3", "m"), 兄: pinyin("xiōng", "xiong1", "x"), 弟: pinyin("dì", "di4", "d"), 姐: pinyin("jiě", "jie3", "j"), 妹: pinyin("mèi", "mei4", "m"), 老: pinyin("lǎo", "lao3", "l"), 师: pinyin("shī", "shi1", "sh"), 课: pinyin("kè", "ke4", "k"), 校: pinyin("xiào", "xiao4", "x"), 旅: pinyin("lǚ", "lv3", "l"), 行: pinyin("xíng", "xing2", "x"), 银: pinyin("yín", "yin2", "y"), 重: pinyin("zhòng", "zhong4", "zh"), 庆: pinyin("qìng", "qing4", "q"), 习: pinyin("xí", "xi2", "x"), 进: pinyin("jìn", "jin4", "j"), 出: pinyin("chū", "chu1", "ch"), 走: pinyin("zǒu", "zou3", "z"), 跑: pinyin("pǎo", "pao3", "p"), 站: pinyin("zhàn", "zhan4", "zh"), 坐: pinyin("zuò", "zuo4", "z"), 买: pinyin("mǎi", "mai3", "m"), 卖: pinyin("mài", "mai4", "m"), 钱: pinyin("qián", "qian2", "q"), 笔: pinyin("bǐ", "bi3", "b"), 纸: pinyin("zhǐ", "zhi3", "zh"), 桌: pinyin("zhuō", "zhuo1", "zh"), 椅: pinyin("yǐ", "yi3", "y"), 门: pinyin("mén", "men2", "m"), 户: pinyin("hù", "hu4", "h"), 房: pinyin("fáng", "fang2", "f"), 屋: pinyin("wū", "wu1", "w"), 路: pinyin("lù", "lu4", "l"), 车: pinyin("chē", "che1", "ch"), 远: pinyin("yuǎn", "yuan3", "y"), 近: pinyin("jìn", "jin4", "j"), 直: pinyin("zhí", "zhi2", "zh"), 线: pinyin("xiàn", "xian4", "x"), 轻: pinyin("qīng", "qing1", "q"), 点: pinyin("diǎn", "dian3", "d"), 使: pinyin("shǐ", "shi3", "sh"), 常: pinyin("cháng", "chang2", "ch"), 见: pinyin("jiàn", "jian4", "j"), 面: pinyin("miàn", "mian4", "m"), 吗: pinyin("ma", "ma5", "m"), 呢: pinyin("ne", "ne5", "n"), 啊: pinyin("a", "a5", ""),
};

export const HANZI_PINYIN_PHRASES: Readonly<Record<string, readonly PinyinSyllable[]>> = {
  你好: [HANZI_PINYIN_DICTIONARY["你"], HANZI_PINYIN_DICTIONARY["好"]],
  中国: [HANZI_PINYIN_DICTIONARY["中"], HANZI_PINYIN_DICTIONARY["国"]],
  北京: [HANZI_PINYIN_DICTIONARY["北"], HANZI_PINYIN_DICTIONARY["京"]],
  银行: [pinyin("yín", "yin2", "y"), pinyin("háng", "hang2", "h")],
  行业: [pinyin("háng", "hang2", "h"), HANZI_PINYIN_DICTIONARY["业"] ?? pinyin("yè", "ye4", "y")],
  重庆: [pinyin("chóng", "chong2", "ch"), HANZI_PINYIN_DICTIONARY["庆"]],
  音乐: [HANZI_PINYIN_DICTIONARY["音"], pinyin("yuè", "yue4", "y")],
  长大: [pinyin("zhǎng", "zhang3", "zh"), HANZI_PINYIN_DICTIONARY["大"]],
  成长: [pinyin("chéng", "cheng2", "ch"), pinyin("zhǎng", "zhang3", "zh")],
  重要: [HANZI_PINYIN_DICTIONARY["重"], HANZI_PINYIN_DICTIONARY["要"]],
  重复: [pinyin("chóng", "chong2", "ch"), pinyin("fù", "fu4", "f")],
  快乐: [HANZI_PINYIN_DICTIONARY["快"], HANZI_PINYIN_DICTIONARY["乐"]],
};

export const HANZI_PINYIN_SCOPE = `内置常用字表：${Object.keys(HANZI_PINYIN_DICTIONARY).length} 个常用汉字，另含 ${Object.keys(HANZI_PINYIN_PHRASES).length} 个词语读音；不联网、不加载大型词库，未收录字符会原样保留。`;

function pinyinForFormat(value: PinyinSyllable, format: "tone" | "number" | "initial"): string {
  return format === "tone" ? value.tone : format === "number" ? value.number : value.initial;
}

export interface PinyinConversion {
  output: string;
  unsupported: string[];
  dictionarySize: number;
}

export function hanziToPinyin(input: string, format: "tone" | "number" | "initial" = "tone"): PinyinConversion {
  const phraseEntries = Object.entries(HANZI_PINYIN_PHRASES).sort((left, right) => right[0].length - left[0].length);
  const unsupported = new Set<string>();
  let output = "";
  let previousPinyin = false;
  let index = 0;
  const appendPinyin = (value: string) => {
    if (previousPinyin && output && !/[\s\n]$/u.test(output)) output += " ";
    output += value;
    previousPinyin = true;
  };
  while (index < input.length) {
    const phrase = phraseEntries.find(([key]) => input.startsWith(key, index));
    if (phrase) {
      for (const value of phrase[1]) appendPinyin(pinyinForFormat(value, format));
      index += phrase[0].length;
      continue;
    }
    const character = Array.from(input.slice(index))[0] ?? "";
    index += character.length;
    const value = HANZI_PINYIN_DICTIONARY[character];
    if (value) appendPinyin(pinyinForFormat(value, format));
    else {
      if (/^[\u3400-\u9fff]$/u.test(character)) unsupported.add(character);
      output += character;
      previousPinyin = false;
    }
  }
  return { output, unsupported: [...unsupported], dictionarySize: Object.keys(HANZI_PINYIN_DICTIONARY).length };
}

export function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  return hours ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}` : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function clampSeconds(value: number, minimum = 1, maximum = 86_400): number {
  if (!Number.isFinite(value)) return minimum;
  return Math.min(maximum, Math.max(minimum, Math.round(value)));
}

export type PomodoroPhase = "focus" | "short" | "long";

export function nextPomodoroPhase(phase: PomodoroPhase, completedFocusSessions: number): PomodoroPhase {
  if (phase !== "focus") return "focus";
  return (completedFocusSessions + 1) % 4 === 0 ? "long" : "short";
}
