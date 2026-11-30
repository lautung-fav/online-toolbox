import { describe, expect, it } from "vitest";
import {
  SQRT2,
  SQRT3,
  clampNumber,
  formatEngineeringNumber,
  formatEngineeringWithUnit,
  formatPercent,
  overallAlertSeverity,
  parseField,
  parseNonNegativeNumber,
  parseNumberInRange,
  parsePositiveNumber,
  parseUnitFactor,
  roundTo,
  stripHrefQuery,
  type EngineeringAlert,
} from "./common";

describe("engineering/common", () => {
  it("exports engineering square-root constants and parses numeric fields with finite checks", () => {
    expect(SQRT2).toBeCloseTo(Math.SQRT2, 12);
    expect(SQRT3).toBeCloseTo(Math.sqrt(3), 12);

    expect(parseField("  12.5 ")).toBe(12.5);
    expect(parseField(-3.25)).toBe(-3.25);
    expect(Number.isNaN(parseField("   "))).toBe(true);
    expect(Number.isNaN(parseField("abc"))).toBe(true);
    expect(Number.isNaN(parseField("Infinity"))).toBe(true);
    expect(Number.isNaN(parseField(Number.NaN))).toBe(true);
  });

  it("validates positive, non-negative, bounded range, and unit-factor inputs", () => {
    expect(parsePositiveNumber(10)).toBe(10);
    expect(parsePositiveNumber(" 0.25 ")).toBe(0.25);
    expect(parsePositiveNumber(0)).toBeNull();
    expect(parsePositiveNumber(-1)).toBeNull();
    expect(parsePositiveNumber("NaN")).toBeNull();

    expect(parseNonNegativeNumber(0)).toBe(0);
    expect(parseNonNegativeNumber("0")).toBe(0);
    expect(parseNonNegativeNumber(-0.01)).toBeNull();

    expect(parseUnitFactor(1)).toBe(1);
    expect(parseUnitFactor("0.85")).toBe(0.85);
    expect(parseUnitFactor(0)).toBeNull();
    expect(parseUnitFactor(1.01)).toBeNull();

    expect(parseNumberInRange("25", 25, 80)).toBe(25);
    expect(parseNumberInRange(80, 25, 80)).toBe(80);
    expect(parseNumberInRange(24.9, 25, 80)).toBeNull();
    expect(parseNumberInRange(25, 25, 80, { minInclusive: false })).toBeNull();
    expect(parseNumberInRange(80, 25, 80, { maxInclusive: false })).toBeNull();
  });

  it("clamps numbers to closed bounds and handles non-finite inputs", () => {
    expect(clampNumber(5, 1, 10)).toBe(5);
    expect(clampNumber(-2, 0, 10)).toBe(0);
    expect(clampNumber(15, 0, 10)).toBe(10);
    expect(Object.is(clampNumber(-0, 0, 10), 0)).toBe(true);
    expect(clampNumber(Number.NEGATIVE_INFINITY, 0.5, 5)).toBe(0.5);
    expect(clampNumber(Number.POSITIVE_INFINITY, 0.5, 5)).toBe(5);
    expect(Number.isNaN(clampNumber(Number.NaN, 0, 10))).toBe(true);
    expect(Number.isNaN(clampNumber(5, 10, 1))).toBe(true);
  });

  it("rounds cleanly with -0 normalization and formats numbers, units, and percentages", () => {
    expect(roundTo(12.3456, 2)).toBe(12.35);
    expect(Object.is(roundTo(-0.0001, 2), 0)).toBe(true);
    expect(Number.isNaN(roundTo(Number.POSITIVE_INFINITY, 2))).toBe(true);

    expect(formatEngineeringNumber(10.0, 2)).toBe("10");
    expect(formatEngineeringNumber(12.3456, 2)).toBe("12.35");
    expect(formatEngineeringNumber(Number.NaN)).toBe("—");
    expect(formatEngineeringNumber(Number.POSITIVE_INFINITY, 2, "N/A")).toBe("N/A");

    expect(formatEngineeringWithUnit(18.5, "kA", 2)).toBe("18.5 kA");
    expect(formatEngineeringWithUnit(Number.NaN, "kA")).toBe("—");

    expect(formatPercent(0.854, 1)).toBe("85.4%");
    expect(formatPercent(1, 0)).toBe("100%");
    expect(formatPercent(Number.NaN)).toBe("—");
  });

  it("derives overall severity from alert stack and strips query strings from tool hrefs", () => {
    const okOnly: EngineeringAlert[] = [{ id: "1", level: "ok", title: "合规", detail: "满足要求" }];
    const withWarn: EngineeringAlert[] = [
      ...okOnly,
      { id: "2", level: "warn", title: "复核", detail: "建议校验压降" },
    ];
    const withDanger: EngineeringAlert[] = [
      ...withWarn,
      { id: "3", level: "danger", title: "阻断", detail: "超出极限" },
    ];

    expect(overallAlertSeverity([])).toBe("ok");
    expect(overallAlertSeverity(okOnly)).toBe("ok");
    expect(overallAlertSeverity(withWarn)).toBe("warn");
    expect(overallAlertSeverity(withDanger)).toBe("danger");

    expect(stripHrefQuery("/tools/transformer-sizing-loss")).toBe("/tools/transformer-sizing-loss");
    expect(stripHrefQuery("/tools/transformer-sizing-loss?kva=1000#top")).toBe(
      "/tools/transformer-sizing-loss",
    );
  });
});
