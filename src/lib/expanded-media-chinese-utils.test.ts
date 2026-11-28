import { describe, expect, it } from "vitest";
import {
  HANZI_PINYIN_SCOPE,
  WORLD_CLOCK_ZONES,
  audioDurationSeconds,
  calculateTypingMetrics,
  chooseRandomOption,
  clampSeconds,
  convertSubtitles,
  createAsciiTable,
  createMemoryDeck,
  drawRandomOptions,
  encodeWav,
  formatDuration,
  formatWorldClock,
  generatePassword,
  hanziToPinyin,
  nextPomodoroPhase,
  offsetSubtitleCues,
  parseChoiceOptions,
  parseSubtitles,
  processPcmAudio,
  searchAsciiTable,
  serializeSubtitles,
} from "./expanded-media-chinese-utils";

describe("expanded media, Chinese, and puzzle utilities", () => {
  it("parses, offsets, and converts SRT, VTT, and LRC subtitles", () => {
    const srt = "1\n00:00:01,250 --> 00:00:03,000\n你好\n\n2\n00:00:04,000 --> 00:00:05,000\n世界";
    expect(parseSubtitles(srt, "srt")).toEqual([
      { startMs: 1250, endMs: 3000, text: "你好" },
      { startMs: 4000, endMs: 5000, text: "世界" },
    ]);
    expect(offsetSubtitleCues(parseSubtitles(srt, "srt"), -200)[0]).toMatchObject({ startMs: 1050, endMs: 2800 });
    const vtt = convertSubtitles(srt, "srt", "vtt", 500);
    expect(vtt).toContain("WEBVTT");
    expect(vtt).toContain("00:00:01.750 --> 00:00:03.500");
    expect(convertSubtitles("[00:01.20]第一句\n[00:03.20][00:04.00]第二句", "lrc", "srt")).toContain("00:00:01,200 --> 00:00:03,200");
    expect(serializeSubtitles([{ startMs: 0, endMs: 1200, text: "hello" }], "lrc")).toBe("[00:00.00]hello");
  });

  it("processes PCM locally and emits a valid 16-bit WAV container", () => {
    const source = { sampleRate: 4, channels: [new Float32Array([0.25, -0.5, 0.75, -1])] };
    expect(audioDurationSeconds(source)).toBe(1);
    const trimmed = processPcmAudio(source, { startSeconds: 0.25, endSeconds: 0.75 });
    expect(Array.from(trimmed.channels[0])).toEqual([-0.5, 0.75]);
    const faded = processPcmAudio(source, { fadeInSeconds: 0.5, fadeOutSeconds: 0.5 });
    expect(faded.channels[0][0]).toBe(0);
    expect(faded.channels[0][3]).toBe(0);
    const wav = encodeWav(source);
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe("RIFF");
    expect(new TextDecoder().decode(wav.slice(8, 12))).toBe("WAVE");
    expect(new DataView(wav.buffer).getUint16(22, true)).toBe(1);
    expect(new DataView(wav.buffer).getUint32(40, true)).toBe(8);
  });

  it("formats clocks, typing metrics, and countdown state without a server", () => {
    expect(WORLD_CLOCK_ZONES.some((zone) => zone.timeZone === "Asia/Shanghai")).toBe(true);
    expect(formatWorldClock(Date.parse("2024-01-02T03:04:05Z"), "Asia/Shanghai", "en-US").time).toBe("11:04:05");
    expect(calculateTypingMetrics("你好世界", "你好x", 60_000)).toMatchObject({ typedCharacters: 3, correctCharacters: 2, incorrectCharacters: 1, remainingCharacters: 1, accuracy: 66.66666666666667, charactersPerMinute: 2 });
    expect(formatDuration(61_001)).toBe("01:02");
    expect(clampSeconds(0)).toBe(1);
    expect(nextPomodoroPhase("focus", 3)).toBe("long");
    expect(nextPomodoroPhase("short", 3)).toBe("focus");
  });

  it("creates playable memory decks and draws options", () => {
    const deck = createMemoryDeck("numbers", 3, () => 0);
    expect(deck).toHaveLength(6);
    expect(new Set(deck.map((card) => card.pairId))).toHaveLength(3);
    expect(deck.filter((card) => card.pairId === "0")).toHaveLength(2);
    expect(parseChoiceOptions("甲\n乙，丙")).toEqual(["甲", "乙", "丙"]);
    expect(chooseRandomOption(["甲", "乙"], () => 0.99)).toBe("乙");
    expect(drawRandomOptions(["甲", "乙", "丙"], 2, () => 0)).toHaveLength(2);
    expect(() => chooseRandomOption([])).toThrow(/选项/u);
  });

  it("generates passwords and searchable ASCII references", () => {
    const password = generatePassword({ length: 16, lowercase: true, uppercase: true, numbers: true, symbols: true, excludeAmbiguous: true }, () => 0);
    expect(password).toHaveLength(16);
    expect(password).toMatch(/[a-z]/u);
    expect(password).toMatch(/[A-Z]/u);
    expect(password).toMatch(/[2-9]/u);
    expect(password).toMatch(/[!@#$%^&*()[\]{};:,.?/_=+-]/u);
    expect(password).not.toMatch(/[Il1O0o]/u);
    expect(createAsciiTable()).toHaveLength(128);
    expect(createAsciiTable()[65]).toMatchObject({ character: "A", hex: "41", octal: "101", binary: "01000001" });
    expect(createAsciiTable()[10]).toMatchObject({ display: "LF", escape: "\\n" });
    expect(searchAsciiTable("DEL")[0].code).toBe(127);
    expect(searchAsciiTable("é", true)[0].code).toBe(233);
  });

  it("converts the built-in common Hanzi dictionary and exposes its scope", () => {
    expect(hanziToPinyin("你好，中国").output).toBe("nǐ hǎo，zhōng guó");
    expect(hanziToPinyin("银行", "number").output).toBe("yin2 hang2");
    expect(hanziToPinyin("你好", "initial").output).toBe("n h");
    expect(hanziToPinyin("𠮷").unsupported).toEqual([]);
    expect(hanziToPinyin("龘").unsupported).toEqual(["龘"]);
    expect(HANZI_PINYIN_SCOPE).toContain("不联网");
  });

  it("matches ASCII table queries that carry an 0x hex prefix (ticket #19)", () => {
    const withPrefix = searchAsciiTable("0x41", false);
    expect(withPrefix).toHaveLength(1);
    expect(withPrefix[0]).toMatchObject({ code: 65, character: "A" });
    expect(searchAsciiTable("0X41", false)[0]).toMatchObject({ code: 65 });
    expect(searchAsciiTable("41", false).length).toBeGreaterThan(1);
    expect(searchAsciiTable("LF", false)[0]).toMatchObject({ code: 10 });
  });
});
