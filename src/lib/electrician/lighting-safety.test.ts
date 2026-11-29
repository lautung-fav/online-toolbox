import { describe, expect, it } from "vitest";
import {
  AC_WIRE_COLORS,
  DC_WIRE_COLORS,
  decodeIpRating,
  GROUNDING_INSULATION_STANDARDS,
  GROUNDING_SYSTEMS,
  IP_FIRST_DIGITS,
  IP_PRESETS,
  IP_SECOND_DIGITS,
  LIGHTING_PRESETS,
  SELV_LIMITS,
  SHOCK_THRESHOLDS,
  solveLightingIlluminance,
  TT_PRESETS,
  validateTtGrounding,
  type LightingInput,
} from "./lighting-safety";

describe("solveLightingIlluminance", () => {
  it("provides 19 GB/T 50034-2024 & GB 55015-2021 venue presets that all evaluate without danger", () => {
    expect(LIGHTING_PRESETS).toHaveLength(19);
    const categories = new Set(LIGHTING_PRESETS.map((p) => p.data.buildingType));
    expect(categories).toEqual(new Set(["residential", "office", "industrial"]));

    for (const preset of LIGHTING_PRESETS) {
      const res = solveLightingIlluminance(preset.data.input);
      expect(res.valid).toBe(true);
      expect(res.overallSeverity).not.toBe("danger");
      expect(res.recommendedCount).toBeGreaterThanOrEqual(1);
      expect(res.roomIndexRi).toBeGreaterThan(0);
    }
  });

  it("computes room index RI, total luminous flux, fixture count, maintained illuminance, deviation, and LPD accurately", () => {
    // 10m x 6m office, mounting height 2.8m, work plane 0.75m => Hm = 2.05m
    // RI = (10 * 6) / ((10 + 6) * 2.05) = 60 / 32.8 = 1.829
    // Target Em = 300 lx, A = 60 m², U = 0.65, K = 0.8 => totalFlux = (300 * 60) / (0.65 * 0.8) = 34615.38 lm
    // Fixture 36W * 110 lm/W = 3960 lm => N = ceil(34615.38 / 3960) = 9
    // E_av = (9 * 3960 * 0.65 * 0.8) / 60 = 308.88 lx (+2.96%)
    // LPD = (9 * 36) / 60 = 5.4 W/m² <= 8.0 W/m²
    const input: LightingInput = {
      presetId: "office-standard",
      lengthM: 10,
      widthM: 6,
      mountingHeightM: 2.8,
      workPlaneHeightM: 0.75,
      targetIlluminanceLx: 300,
      utilizationFactor: 0.65,
      maintenanceFactor: 0.8,
      fixturePowerW: 36,
      efficacyLmPerW: 110,
      fixtureCountOverride: null,
    };

    const res = solveLightingIlluminance(input);
    expect(res.valid).toBe(true);
    expect(res.areaM2).toBeCloseTo(60, 2);
    expect(res.roomIndexRi).toBeCloseTo(1.83, 2);
    expect(res.totalFluxLm).toBeCloseTo(34615.38, 0);
    expect(res.fixtureFluxLm).toBeCloseTo(3960, 1);
    expect(res.recommendedCount).toBe(9);
    expect(res.appliedCount).toBe(9);
    expect(res.actualIlluminanceLx).toBeCloseTo(308.88, 1);
    expect(res.deviationPct).toBeCloseTo(2.96, 1);
    expect(res.actualLpdWPerM2).toBeCloseTo(5.4, 2);
    expect(res.lpdRelaxedByRi).toBe(false);
    expect(res.effectiveLpdLimitWPerM2).toBeCloseTo(8.0, 2);
    expect(res.overallSeverity).toBe("ok");
  });

  it("applies +20% LPD relaxation when RI <= 1 and flags danger when mandatory LPD is exceeded", () => {
    // Narrow small office: 3m x 2.5m, mounting 3.0m, workPlane 0.75m => Hm = 2.25m
    // RI = (3 * 2.5) / (5.5 * 2.25) = 7.5 / 12.375 = 0.606 <= 1.0 => LPD limit 8.0 * 1.2 = 9.6 W/m²
    const relaxedOk = solveLightingIlluminance({
      presetId: "office-standard",
      lengthM: 3,
      widthM: 2.5,
      mountingHeightM: 3.0,
      workPlaneHeightM: 0.75,
      targetIlluminanceLx: 300,
      utilizationFactor: 0.45,
      maintenanceFactor: 0.8,
      fixturePowerW: 32,
      efficacyLmPerW: 100,
      fixtureCountOverride: 2, // 64 W / 7.5 m² = 8.53 W/m² (between 8.0 and 9.6!)
    });
    expect(relaxedOk.valid).toBe(true);
    expect(relaxedOk.roomIndexRi).toBeLessThanOrEqual(1);
    expect(relaxedOk.lpdRelaxedByRi).toBe(true);
    expect(relaxedOk.effectiveLpdLimitWPerM2).toBeCloseTo(9.6, 2);
    expect(relaxedOk.alerts.some((a) => a.id === "lpd-ri-relaxation")).toBe(true);
    expect(relaxedOk.alerts.some((a) => a.id === "lpd-exceeded")).toBe(false);

    // Low efficacy office exceeds 8.0 W/m² even when RI > 1 -> danger (<ToolError>)
    const exceeded = solveLightingIlluminance({
      presetId: "office-standard",
      lengthM: 10,
      widthM: 8,
      mountingHeightM: 2.8,
      workPlaneHeightM: 0.75,
      targetIlluminanceLx: 300,
      utilizationFactor: 0.55,
      maintenanceFactor: 0.8,
      fixturePowerW: 40,
      efficacyLmPerW: 70, // LPD ~ 9.8 W/m² > 8.0
      fixtureCountOverride: null,
    });
    expect(exceeded.valid).toBe(true);
    expect(exceeded.overallSeverity).toBe("danger");
    expect(exceeded.alerts.some((a) => a.id === "lpd-exceeded" && a.level === "danger" && a.title.includes("LPD 超出国标底线"))).toBe(true);

    // Reference preset (office-archive, no GB 55015 mandatory floor) exceeding 6.0 W/m² -> warn (not danger)
    const refExceeded = solveLightingIlluminance({
      presetId: "office-archive",
      lengthM: 8,
      widthM: 5,
      mountingHeightM: 2.8,
      workPlaneHeightM: 0.75,
      targetIlluminanceLx: 200,
      utilizationFactor: 0.55,
      maintenanceFactor: 0.8,
      fixturePowerW: 28,
      efficacyLmPerW: 50,
      fixtureCountOverride: null,
    });
    expect(refExceeded.valid).toBe(true);
    expect(refExceeded.overallSeverity).toBe("warn");
    const refAlert = refExceeded.alerts.find((a) => a.id === "lpd-exceeded");
    expect(refAlert?.level).toBe("warn");
    expect(refAlert?.title).toContain("LPD 超出参考目标值");
    expect(refAlert?.detail).toContain("无 GB 55015-2021 强制性数值底线");
  });

  it("flags negative illuminance deviation as danger and > +20% over-lighting as warn", () => {
    // Manual override with too few fixtures => negative deviation (forbidden by GB/T 50034-2024 4.1.5)
    const underLit = solveLightingIlluminance({
      presetId: "office-standard",
      lengthM: 10,
      widthM: 6,
      mountingHeightM: 2.8,
      workPlaneHeightM: 0.75,
      targetIlluminanceLx: 300,
      utilizationFactor: 0.65,
      maintenanceFactor: 0.8,
      fixturePowerW: 36,
      efficacyLmPerW: 110,
      fixtureCountOverride: 7,
    });
    expect(underLit.valid).toBe(true);
    expect(underLit.deviationPct).toBeLessThan(0);
    expect(underLit.overallSeverity).toBe("danger");
    expect(underLit.alerts.some((a) => a.id === "illuminance-negative-deviation" && a.level === "danger")).toBe(true);

    // Over-lit > +20% => warn
    const overLit = solveLightingIlluminance({
      presetId: "office-standard",
      lengthM: 10,
      widthM: 6,
      mountingHeightM: 2.8,
      workPlaneHeightM: 0.75,
      targetIlluminanceLx: 300,
      utilizationFactor: 0.65,
      maintenanceFactor: 0.8,
      fixturePowerW: 36,
      efficacyLmPerW: 110,
      fixtureCountOverride: 12,
    });
    expect(overLit.valid).toBe(true);
    expect(overLit.deviationPct).toBeGreaterThan(20);
    expect(overLit.alerts.some((a) => a.id === "illuminance-over-lit" && a.level === "warn")).toBe(true);
  });

  it("surfaces residential <= 5.0 W/m², flicker SVM <= 1.3, and kitchen/bathroom IP notices", () => {
    const kitchenPreset = LIGHTING_PRESETS.find((p) => p.id === "res-kitchen");
    expect(kitchenPreset).toBeDefined();
    const kitchenRes = solveLightingIlluminance(kitchenPreset!.data.input);
    expect(kitchenRes.valid).toBe(true);
    expect(kitchenRes.alerts.some((a) => a.detail.includes("5.0 W/m²"))).toBe(true);
    expect(kitchenRes.alerts.some((a) => a.detail.includes("IP"))).toBe(true);

    const bathPreset = LIGHTING_PRESETS.find((p) => p.id === "res-bathroom");
    expect(bathPreset).toBeDefined();
    const bathRes = solveLightingIlluminance(bathPreset!.data.input);
    expect(bathRes.alerts.some((a) => a.detail.includes("IP44"))).toBe(true);

    const officePreset = LIGHTING_PRESETS.find((p) => p.id === "office-standard");
    expect(officePreset).toBeDefined();
    const officeRes = solveLightingIlluminance(officePreset!.data.input);
    expect(officeRes.alerts.some((a) => a.detail.includes("SVM ≤ 1.3"))).toBe(true);
  });

  it("rejects invalid geometry or out-of-range coefficients", () => {
    const badHeight = solveLightingIlluminance({
      presetId: "office-standard",
      lengthM: 6,
      widthM: 5,
      mountingHeightM: 0.75,
      workPlaneHeightM: 0.75,
      targetIlluminanceLx: 300,
      utilizationFactor: 0.65,
      maintenanceFactor: 0.8,
      fixturePowerW: 36,
      efficacyLmPerW: 110,
      fixtureCountOverride: null,
    });
    expect(badHeight.valid).toBe(false);
    expect(badHeight.overallSeverity).toBe("danger");

    const badFactor = solveLightingIlluminance({
      presetId: "office-standard",
      lengthM: 6,
      widthM: 5,
      mountingHeightM: 2.8,
      workPlaneHeightM: 0.75,
      targetIlluminanceLx: 300,
      utilizationFactor: 1.2,
      maintenanceFactor: 0.8,
      fixturePowerW: 36,
      efficacyLmPerW: 110,
      fixtureCountOverride: null,
    });
    expect(badFactor.valid).toBe(false);
    expect(badFactor.overallSeverity).toBe("danger");
  });
});

describe("wiringColorAndGrounding", () => {
  it("exposes GB/T 6995.2 / GB 50303 / GB/T 7947 AC and DC wire colors and 500V megohmmeter >= 0.5 MΩ", () => {
    const l1 = AC_WIRE_COLORS.find((c) => c.code === "L1");
    const l2 = AC_WIRE_COLORS.find((c) => c.code === "L2");
    const l3 = AC_WIRE_COLORS.find((c) => c.code === "L3");
    const neutral = AC_WIRE_COLORS.find((c) => c.code === "N");
    const pe = AC_WIRE_COLORS.find((c) => c.code === "PE");
    const pen = AC_WIRE_COLORS.find((c) => c.code === "PEN");

    expect(l1?.colorLabel).toContain("黄");
    expect(l2?.colorLabel).toContain("绿");
    expect(l3?.colorLabel).toContain("红");
    expect(neutral?.colorLabel).toContain("淡蓝");
    expect(pe?.colorLabel).toContain("黄绿双色");
    expect(pen?.rule).toContain("10 mm");

    expect(DC_WIRE_COLORS.some((c) => c.code === "L+" && c.colorLabel.includes("棕") && c.rule.includes("标识套管（L+）"))).toBe(true);
    expect(DC_WIRE_COLORS.some((c) => c.code === "L-" && c.colorLabel.includes("蓝"))).toBe(true);

    const insulation = GROUNDING_INSULATION_STANDARDS.find((item) => item.id === "insulation-500v");
    expect(insulation?.limitLabel).toContain("0.5 MΩ");
    expect(insulation?.note).toContain("500 V");

    expect(GROUNDING_SYSTEMS.map((s) => s.id)).toEqual(["TN-S", "TN-C-S", "TT"]);
    const tncs = GROUNDING_SYSTEMS.find((s) => s.id === "TN-C-S");
    expect(tncs?.strictRule).toContain("严禁再次合并");
  });

  it("validates TT system indirect-contact safety RA * Ia <= 50 V and triggers danger when exceeded", () => {
    // 30 mA RCD (0.03 A) with RA = 100 Ω => touch voltage 3.0 V <= 50 V (compliant, though > 4 Ω convention warn)
    const okRcd = validateTtGrounding({
      groundingResistanceOhm: 4,
      faultCurrentA: 0.03,
    });
    expect(okRcd.valid).toBe(true);
    expect(okRcd.compliant).toBe(true);
    expect(okRcd.touchVoltageV).toBeCloseTo(0.12, 2);
    expect(okRcd.maxAllowedResistanceOhm).toBeCloseTo(1666.67, 1);
    expect(okRcd.overallSeverity).toBe("ok");

    // 300 mA RCD (0.3 A) with RA = 200 Ω => 60 V > 50 V => danger (<ToolError>)
    const unsafe = validateTtGrounding({
      groundingResistanceOhm: 200,
      faultCurrentA: 0.3,
    });
    expect(unsafe.valid).toBe(true);
    expect(unsafe.compliant).toBe(false);
    expect(unsafe.touchVoltageV).toBeCloseTo(60, 2);
    expect(unsafe.overallSeverity).toBe("danger");
    expect(unsafe.alerts.some((a) => a.id === "tt-touch-voltage-exceeded" && a.level === "danger")).toBe(true);

    // Exact boundary 50 V (RA = 50 Ω, Ia = 1 A) => compliant
    const boundary = validateTtGrounding({
      groundingResistanceOhm: 50,
      faultCurrentA: 1,
    });
    expect(boundary.valid).toBe(true);
    expect(boundary.compliant).toBe(true);
    expect(boundary.touchVoltageV).toBeCloseTo(50, 2);

    // Invalid non-positive inputs
    const invalid = validateTtGrounding({
      groundingResistanceOhm: 0,
      faultCurrentA: -0.03,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.overallSeverity).toBe("danger");

    for (const preset of TT_PRESETS) {
      const res = validateTtGrounding(preset.data);
      expect(res.valid).toBe(true);
    }
  });
});

describe("ipAndSelvSafety", () => {
  it("decodes GB/T 4208-2017 IP digits and provides IP20/44/54/65/67/69 presets", () => {
    expect(IP_FIRST_DIGITS.length).toBe(8); // 0..6 + X
    expect(IP_SECOND_DIGITS.length).toBe(11); // 0..9 + X
    expect(IP_PRESETS.map((p) => p.label)).toEqual([
      "IP20",
      "IP44",
      "IP54",
      "IP65",
      "IP67",
      "IP69",
    ]);

    const ip54 = decodeIpRating(5, 4);
    expect(ip54.code).toBe("IP54");
    expect(ip54.solidSummary).toContain("防尘");
    expect(ip54.liquidSummary).toContain("溅水");
    expect(ip54.nonBackwardCompatibleWater).toBe(false);
    expect(ip54.overallSeverity).toBe("ok");

    const ip65 = decodeIpRating(6, 5);
    expect(ip65.code).toBe("IP65");
    expect(ip65.solidSummary).toContain("尘密");
    expect(ip65.liquidSummary).toContain("喷水");
    expect(ip65.nonBackwardCompatibleWater).toBe(false);
  });

  it("triggers strong non-backward-compatible spray warning when IPX7, IPX8, or IPX9 is selected", () => {
    for (const digit of [7, 8, 9] as const) {
      const decoded = decodeIpRating(6, digit);
      expect(decoded.code).toBe(`IP6${digit}`);
      expect(decoded.nonBackwardCompatibleWater).toBe(true);
      expect(decoded.overallSeverity).toBe("warn");
      expect(
        decoded.alerts.some(
          (a) =>
            a.id === "ip-non-backward-compatible" &&
            a.level === "warn" &&
            a.title.includes("不向下兼容喷水防护"),
        ),
      ).toBe(true);

      const xForm = decodeIpRating("X", digit);
      expect(xForm.code).toBe(`IPX${digit}`);
      expect(xForm.nonBackwardCompatibleWater).toBe(true);
    }

    const bothX = decodeIpRating("X", "X");
    expect(bothX.code).toBe("IPXX");
    expect(bothX.alerts.some((a) => a.id === "ip-both-x" && a.level === "warn")).toBe(true);
  });

  it("exposes SELV voltage limits (AC 50/25/12 V, DC 120/60 V), secondary-no-earth rule, and human shock/RCD thresholds", () => {
    const dry = SELV_LIMITS.find((s) => s.id === "selv-dry");
    const damp = SELV_LIMITS.find((s) => s.id === "selv-damp");
    const immersed = SELV_LIMITS.find((s) => s.id === "selv-immersed");
    expect(dry?.acLimit).toContain("50 V");
    expect(dry?.dcLimit).toContain("120 V");
    expect(damp?.acLimit).toContain("25 V");
    expect(damp?.dcLimit).toContain("60 V");
    expect(immersed?.acLimit).toContain("12 V");
    expect(SELV_LIMITS.some((s) => s.isolationRule.includes("严禁接地") || s.isolationRule.includes("严禁保护接地"))).toBe(true);

    expect(SHOCK_THRESHOLDS.some((t) => t.threshold.includes("10 mA"))).toBe(true);
    expect(SHOCK_THRESHOLDS.some((t) => t.threshold.includes("30 mA"))).toBe(true);
  });
});


