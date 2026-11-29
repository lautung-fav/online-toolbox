import { describe, expect, it } from "vitest";
import {
  addDays,
  calculateBmi,
  decodeBase64,
  differenceInDays,
  encodeBase64,
  toggleId,
} from "./tool-utils";

describe("local tool utilities", () => {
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

  it("calculates BMI and date differences", () => {
    expect(calculateBmi(68, 175)).toBeCloseTo(22.204, 2);
    expect(differenceInDays("2026-08-01", "2026-08-09")).toBe(8);
    expect(addDays("2026-08-01", 8)).toBe("2026-08-09");
    expect(addDays("2026-08-01", -1)).toBe("2026-07-31");
    expect(Number.isNaN(differenceInDays("2026-02-30", "2026-03-01"))).toBe(true);
  });
  it("toggles a tool ID without mutating the source collection", () => {
    const ids = ["json"];
    expect(toggleId(ids, "image-compress")).toEqual(["json", "image-compress"]);
    expect(toggleId(ids, "json")).toEqual([]);
    expect(ids).toEqual(["json"]);
  });
});
