import { describe, expect, it } from "vitest";
import {
  formatElectricianNumber,
  overallAlertSeverity,
  parseField,
  parseNonNegativeNumber,
  parsePositiveNumber,
  parsePowerFactor,
  roundTo,
  SQRT3,
  type ElectricianAlert,
} from "./common";

describe("electrician/common", () => {
  it("validates positive numbers, non-negative numbers, and power factors", () => {
    expect(parsePositiveNumber(10)).toBe(10);
    expect(parsePositiveNumber("220.5")).toBe(220.5);
    expect(parsePositiveNumber(0)).toBeNull();
    expect(parsePositiveNumber(-5)).toBeNull();
    expect(parsePositiveNumber(Number.NaN)).toBeNull();
    expect(parsePositiveNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parsePositiveNumber("abc")).toBeNull();

    expect(parseNonNegativeNumber(0)).toBe(0);
    expect(parseNonNegativeNumber("3.5")).toBe(3.5);
    expect(parseNonNegativeNumber(-0.1)).toBeNull();
    expect(parseNonNegativeNumber(Number.NaN)).toBeNull();

    expect(parsePowerFactor(1)).toBe(1);
    expect(parsePowerFactor(0.85)).toBe(0.85);
    expect(parsePowerFactor(0)).toBeNull();
    expect(parsePowerFactor(-0.5)).toBeNull();
    expect(parsePowerFactor(1.01)).toBeNull();
    expect(parsePowerFactor(Number.NaN)).toBeNull();
  });

  it("formats numbers cleanly without trailing decimal zeros and rounds with -0 guard", () => {
    expect(SQRT3).toBeCloseTo(Math.sqrt(3), 12);
    expect(roundTo(12.3456, 2)).toBe(12.35);
    expect(Object.is(roundTo(-0.0001, 2), 0)).toBe(true);
    expect(parseField("  42.5 ")).toBe(42.5);
    expect(Number.isNaN(parseField("   "))).toBe(true);
    expect(Number.isNaN(parseField("abc"))).toBe(true);

    expect(formatElectricianNumber(12.3456, 2)).toBe("12.35");
    expect(formatElectricianNumber(10.0, 2)).toBe("10");
    expect(formatElectricianNumber(0.5, 2)).toBe("0.5");
    expect(formatElectricianNumber(Number.NaN)).toBe("—");
  });

  it("derives overall severity from alert stack", () => {
    const okOnly: ElectricianAlert[] = [{ id: "1", level: "ok", title: "ok", detail: "d" }];
    const withWarn: ElectricianAlert[] = [
      ...okOnly,
      { id: "2", level: "warn", title: "warn", detail: "d" },
    ];
    const withDanger: ElectricianAlert[] = [
      ...withWarn,
      { id: "3", level: "danger", title: "danger", detail: "d" },
    ];

    expect(overallAlertSeverity([])).toBe("ok");
    expect(overallAlertSeverity(okOnly)).toBe("ok");
    expect(overallAlertSeverity(withWarn)).toBe("warn");
    expect(overallAlertSeverity(withDanger)).toBe("danger");
  });
});
