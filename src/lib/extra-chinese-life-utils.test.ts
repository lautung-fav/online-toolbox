import { describe, expect, it } from "vitest";
import {
  GARBAGE_LIBRARY,
  POETRY_LIBRARY,
  calculatePetAge,
  calculateRadix,
  convertChinese,
  createCalendar,
  formatStopwatch,
  lookupHanziStrokes,
  lookupWubi,
  parseChineseIdCard,
  searchGarbage,
  searchPoetry,
  splitGroups,
} from "./extra-chinese-life-utils";

describe("extra Chinese and life utilities", () => {
  it("converts supported simplified and traditional characters locally", () => {
    expect(convertChinese("國學與工具", "simplified")).toBe("国学與工具");
    expect(convertChinese("在线工具箱", "traditional")).toBe("在線工具箱");
    expect(convertChinese("abc 123", "traditional")).toBe("abc 123");
  });

  it("reports common Hanzi strokes and does not guess unknown characters", () => {
    expect(lookupHanziStrokes("工具龘")).toEqual([
      { character: "工", strokes: 3, source: "static-common" },
      { character: "具", strokes: 8, source: "static-common" },
      { character: "龘", strokes: null, source: "unknown" },
    ]);
    expect(lookupHanziStrokes("abc")).toEqual([]);
  });

  it("searches the bundled poetry and garbage references", () => {
    expect(searchPoetry("李白").map((entry) => entry.title)).toContain("静夜思");
    expect(searchPoetry("不存在")).toEqual([]);
    expect(searchGarbage("电池")[0]).toMatchObject({ category: "有害垃圾" });
    expect(searchGarbage("", GARBAGE_LIBRARY)).toHaveLength(10);
    expect(POETRY_LIBRARY.length).toBeGreaterThanOrEqual(10);
  });

  it("returns only known Wubi codes", () => {
    expect(lookupWubi("你好龘")).toEqual([
      { character: "你", code: "wqiy" },
      { character: "好", code: "vbg" },
      { character: "龘", code: null },
    ]);
  });

  it("calculates two-number radix operations with bigint precision", () => {
    expect(calculateRadix("FF + 1", 16, 10).output).toBe("256");
    expect(calculateRadix("1010 * 10", 2, 16).output).toBe("14");
    expect(() => calculateRadix("2 / 0", 10, 10)).toThrow(/除数/u);
    expect(() => calculateRadix("2 + 9", 8, 10)).toThrow(/超出/u);
  });

  it("builds a Sunday-first calendar and deterministic shuffled groups", () => {
    const calendar = createCalendar(2024, 2, new Date("2024-02-10T00:00:00"));
    expect(calendar).toHaveLength(42);
    expect(calendar.find((cell) => cell.date === "2024-02-10")).toMatchObject({ day: 10, isCurrentMonth: true, isToday: true });
    expect(splitGroups(["甲", "乙", "丙", "丁"], 2, () => 0)).toEqual([["乙", "丁"], ["丙", "甲"]]);
  });

  it("validates an ID card checksum and exposes an honest pet estimate", () => {
    expect(parseChineseIdCard("11010519491231002X")).toMatchObject({ valid: true, birthDate: "1949-12-31", gender: "女", regionCode: "110105" });
    expect(parseChineseIdCard("110105194912310021").valid).toBe(false);
    expect(calculatePetAge("dog", 2)).toMatchObject({ humanYears: 24 });
    expect(calculatePetAge("cat", 3).note).toContain("估算");
  });

  it("formats local elapsed time for metronome and teleprompter UI", () => {
    expect(formatStopwatch(61_230)).toBe("01:01.23");
    expect(formatStopwatch(-1)).toBe("00:00.00");
  });
});
