import { describe, expect, it } from "vitest";
import {
  addDays,
  calculateBmi,
  calculatePercentage,
  compactJson,
  countText,
  decodeBase64,
  differenceInDays,
  encodeBase64,
  formatJson,
  timestampToIso,
  toggleId,
} from "./tool-utils";

describe("local tool utilities", () => {
  it("formats and compacts valid JSON while rejecting invalid JSON", () => {
    expect(formatJson('{"name":"工具箱","items":[1,2]}')).toContain("\n  \"name\": \"工具箱\"");
    expect(compactJson('{ "enabled": true }')).toBe('{"enabled":true}');
    expect(() => formatJson("{broken")).toThrow();
  });

  it("round-trips Unicode text through Base64", () => {
    const encoded = encodeBase64("工具箱 · hello");
    expect(decodeBase64(encoded)).toBe("工具箱 · hello");
  });

  it("supports URL-safe Base64 encoding and pads lenient decoding (ticket #19)", () => {
    expect(encodeBase64("???")).toBe("Pz8/");
    expect(encodeBase64("???", true)).toBe("Pz8_");
    expect(encodeBase64("ab")).toBe("YWI=");
    expect(encodeBase64("ab", true)).toBe("YWI");
    expect(decodeBase64("Pz8_")).toBe("???");
    expect(decodeBase64("Pz8/")).toBe("???");
    expect(decodeBase64("YWI")).toBe("ab");
    expect(decodeBase64(encodeBase64("hello", true))).toBe("hello");
    expect(decodeBase64("YW J=")).toBe("ab"); // 去空白 + 自动补 =
  });

  it("counts Chinese text and whitespace-aware statistics", () => {
    expect(countText("你好 world\n第二行")).toEqual({
      characters: 12,
      nonWhitespace: 10,
      chineseCharacters: 5,
      words: 3,
      lines: 2,
    });
  });

  it("calculates percentage, BMI, date difference, and timestamps", () => {
    expect(calculatePercentage(240, 15)).toBe(36);
    expect(calculateBmi(68, 175)).toBeCloseTo(22.204, 2);
    expect(differenceInDays("2026-08-01", "2026-08-09")).toBe(8);
    expect(addDays("2026-08-01", 8)).toBe("2026-08-09");
    expect(addDays("2026-08-01", -1)).toBe("2026-07-31");
    expect(Number.isNaN(differenceInDays("2026-02-30", "2026-03-01"))).toBe(true);
    expect(timestampToIso(0, "seconds")).toBe("1970-01-01T00:00:00.000Z");
  });

  it("toggles a tool ID without mutating the source collection", () => {
    const ids = ["json-formatter"];
    expect(toggleId(ids, "image-resize")).toEqual(["json-formatter", "image-resize"]);
    expect(toggleId(ids, "json-formatter")).toEqual([]);
    expect(ids).toEqual(["json-formatter"]);
  });
});
