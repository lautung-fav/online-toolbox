import { describe, expect, it } from "vitest";
import {
  GROUNDING_PRESETS,
  HARMONIC_FILTER_PRESETS,
  HARMONIC_TABLE1_VOLTAGE_LIMITS,
  HARMONIC_TABLE2_038KV_LIMITS,
  HARMONIC_TABLE2_10KV_ODD_LIMITS,
  LIGHTNING_CLASS_PARAMETERS,
  LIGHTNING_PRESETS,
  solveGroundingResistance,
  solveHarmonicReactorFilter,
  solveLightningRollingSphere,
} from "./lightning-harmonic";

describe("solveLightningRollingSphere (GB 50057-2010)", () => {
  it("calculates Ae, N, and class 3 assignment for H < 100 m general building", () => {
    const res = solveLightningRollingSphere({
      mode: "classification",
      lengthM: 60,
      widthM: 20,
      heightM: 45,
      thunderstormDaysTd: 40,
      correctionFactorK: 1.0,
      buildingImportance: "general-civil-industrial",
      lightningClass: 2,
      rodMode: "single",
      rodHeightM: 25,
      rodSpacingM: 30,
      protectedHeightM: 10,
    });

    expect(res.valid).toBe(true);
    expect(res.isHighRiseDVerificationRequired).toBe(false);
    // D = sqrt(45 * 155) = 83.5165 m
    expect(res.expansionWidthDM).toBeCloseTo(83.52, 2);
    // Ae = (1200 + 2*80*83.5165 + pi*6975) * 1e-6 = 0.036475 km²
    expect(res.equivalentAreaKm2).toBeCloseTo(0.03648, 4);
    expect(res.groundFlashDensityNg).toBeCloseTo(4.0, 2);
    // N = 1.0 * 4.0 * 0.036475 = 0.1459 times/a -> 0.05 <= N <= 0.25 -> Class 3
    expect(res.annualLightningStrikesN).toBeCloseTo(0.1459, 3);
    expect(res.recommendedClass).toBe(3);
    expect(res.rollingSphereRadiusHrM).toBe(60);
    expect(res.roofMeshSizeText).toContain("20");
    expect(res.overallSeverity).toBe("ok");
  });

  it("switches to D = H and emits high-rise verification alert when H >= 100 m", () => {
    const res = solveLightningRollingSphere({
      mode: "classification",
      lengthM: 50,
      widthM: 25,
      heightM: 120,
      thunderstormDaysTd: 35,
      correctionFactorK: 1.0,
      buildingImportance: "general-civil-industrial",
      lightningClass: 2,
      rodMode: "single",
      rodHeightM: 25,
      rodSpacingM: 30,
      protectedHeightM: 10,
    });

    expect(res.valid).toBe(true);
    expect(res.isHighRiseDVerificationRequired).toBe(true);
    // Must use D = H = 120 m rather than sqrt(H(200 - H))
    expect(res.expansionWidthDM).toBe(120);
    // Ae = (50*25 + 2*75*120 + pi*120^2) * 1e-6 = 0.064489 km²
    expect(res.equivalentAreaKm2).toBeCloseTo(0.06449, 4);
    expect(res.annualLightningStrikesN).toBeCloseTo(0.2257, 3);
    expect(res.alerts.some((a) => a.id === "high-rise-d-equals-h")).toBe(true);
  });

  it("computes single-rod and double-rod rolling-sphere protection envelope (r0, rx, b0)", () => {
    // Class 2: hr = 45 m, h = 25 m, hx = 10 m -> r0 = sqrt(25*65) = 40.311 m
    const single = solveLightningRollingSphere({
      mode: "rolling-sphere",
      lengthM: 60,
      widthM: 20,
      heightM: 45,
      thunderstormDaysTd: 40,
      correctionFactorK: 1.0,
      buildingImportance: "general-civil-industrial",
      lightningClass: 2,
      rodMode: "single",
      rodHeightM: 25,
      rodSpacingM: 30,
      protectedHeightM: 10,
    });

    expect(single.valid).toBe(true);
    expect(single.isHeightClamped).toBe(false);
    expect(single.effectiveRodHeightM).toBe(25);
    expect(single.groundRadiusR0M).toBeCloseTo(40.31, 2);
    // rx = 40.3113 - sqrt(10*80) = 40.3113 - 28.2843 = 12.027 m
    expect(single.targetHeightRadiusRxM).toBeCloseTo(12.03, 2);
    expect(single.midpointWidthB0M).toBeNull();

    // Double equal rods with D = 30 m < 2*r0 = 80.62 m -> joint protection
    const dbl = solveLightningRollingSphere({
      mode: "rolling-sphere",
      lengthM: 60,
      widthM: 20,
      heightM: 45,
      thunderstormDaysTd: 40,
      correctionFactorK: 1.0,
      buildingImportance: "general-civil-industrial",
      lightningClass: 2,
      rodMode: "double",
      rodHeightM: 25,
      rodSpacingM: 30,
      protectedHeightM: 10,
    });

    expect(dbl.valid).toBe(true);
    expect(dbl.jointProtectionActive).toBe(true);
    expect(dbl.criticalSpacingDCritM).toBeCloseTo(80.62, 2);
    // b0 = r0 - D/2 = 40.311 - 15 = 25.311 m
    expect(dbl.midpointWidthB0M).toBeCloseTo(25.31, 2);
    // Saddle height at midpoint = 25 - 45 + sqrt(45^2 - 15^2) = 22.43 m
    expect(dbl.midpointSaddleHeightM).toBeCloseTo(22.43, 2);
  });

  it("clamps h > hr to h_eff = hr and emits explicit truncation warning", () => {
    // Class 1: hr = 30 m, rod h = 40 m -> clamped to hEff = 30 m -> r0 = 30 m
    const clamped = solveLightningRollingSphere({
      mode: "rolling-sphere",
      lengthM: 40,
      widthM: 20,
      heightM: 20,
      thunderstormDaysTd: 40,
      correctionFactorK: 1.0,
      buildingImportance: "explosive-special",
      lightningClass: 1,
      rodMode: "single",
      rodHeightM: 40,
      rodSpacingM: 20,
      protectedHeightM: 10,
    });

    expect(clamped.valid).toBe(true);
    expect(clamped.isHeightClamped).toBe(true);
    expect(clamped.rollingSphereRadiusHrM).toBe(30);
    expect(clamped.effectiveRodHeightM).toBe(30);
    expect(clamped.groundRadiusR0M).toBeCloseTo(30.0, 2);
    // rx = 30 - sqrt(10*50) = 30 - 22.361 = 7.639 m
    expect(clamped.targetHeightRadiusRxM).toBeCloseTo(7.64, 2);
    expect(clamped.alerts.some((a) => a.id === "rolling-sphere-height-clamped")).toBe(true);
    expect(clamped.overallSeverity).not.toBe("ok");
  });

  it("handles independent double-rod spacing (D >= 2*r0), hx > h_eff, and invalid inputs", () => {
    const independent = solveLightningRollingSphere({
      ...LIGHTNING_PRESETS[1].data,
      rodSpacingM: 120,
    });
    expect(independent.valid).toBe(true);
    expect(independent.jointProtectionActive).toBe(false);
    expect(independent.midpointWidthB0M).toBe(0);
    expect(independent.alerts.some((a) => a.id === "double-rod-independent")).toBe(true);

    const unprotected = solveLightningRollingSphere({
      ...LIGHTNING_PRESETS[0].data,
      protectedHeightM: 30,
    });
    expect(unprotected.targetHeightRadiusRxM).toBe(0);
    expect(unprotected.overallSeverity).toBe("danger");

    const invalid = solveLightningRollingSphere({
      ...LIGHTNING_PRESETS[0].data,
      rodHeightM: 0,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.overallSeverity).toBe("danger");
  });

  it("solves all lightning presets cleanly", () => {
    expect(LIGHTNING_CLASS_PARAMETERS[1].hrM).toBe(30);
    expect(LIGHTNING_CLASS_PARAMETERS[2].hrM).toBe(45);
    expect(LIGHTNING_CLASS_PARAMETERS[3].hrM).toBe(60);
    for (const preset of LIGHTNING_PRESETS) {
      const res = solveLightningRollingSphere(preset.data);
      expect(res.valid).toBe(true);
    }
  });
});

describe("solveGroundingResistance (GB/T 50065-2011 / GB 55024-2022)", () => {
  it("calculates single-vertical and parallel-vertical resistance and checks scenario limits", () => {
    // ρ=100, l=2.5m, equal-angle 50mm (d=0.042m) -> Rv = 32.89 Ω
    const single = solveGroundingResistance({
      scenario: "working",
      soilResistivityOhmM: 100,
      form: "single-vertical",
      conductorShape: "equal-angle",
      conductorDimMm: 50,
      verticalLengthM: 2.5,
      parallelCount: 10,
      parallelArrangement: "perimeter",
      spacingRatioMode: "2",
      customEta: 0.7,
      gridLengthM: 40,
      gridWidthM: 30,
      totalHorizontalLengthM: 300,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    });

    expect(single.valid).toBe(true);
    expect(single.limitOhm).toBe(4);
    expect(single.equivalentDiameterM).toBeCloseTo(0.042, 4);
    expect(single.singleVerticalOhm).toBeCloseTo(32.89, 1);
    expect(single.estimatedResistanceOhm).toBeCloseTo(32.89, 1);
    expect(single.compliant).toBe(false);
    expect(single.overallSeverity).toBe("danger");
    expect(single.alerts.some((a) => a.id === "grounding-limit-exceeded" && a.level === "danger")).toBe(true);

    // Parallel 10 rods perimeter a/l=2 (η=0.65) -> 32.887 / (10 * 0.65) = 5.06 Ω > 4 Ω
    const parallelFail = solveGroundingResistance({
      scenario: "working",
      soilResistivityOhmM: 100,
      form: "parallel-vertical",
      conductorShape: "equal-angle",
      conductorDimMm: 50,
      verticalLengthM: 2.5,
      parallelCount: 10,
      parallelArrangement: "perimeter",
      spacingRatioMode: "2",
      customEta: 0.7,
      gridLengthM: 40,
      gridWidthM: 30,
      totalHorizontalLengthM: 300,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    });

    expect(parallelFail.valid).toBe(true);
    expect(parallelFail.utilizationFactorEta).toBe(0.65);
    expect(parallelFail.estimatedResistanceOhm).toBeCloseTo(5.06, 1);
    expect(parallelFail.compliant).toBe(false);

    // Lightning 10 Ω limit passes for 5.06 Ω
    const lightningPass = solveGroundingResistance({
      scenario: "lightning-10",
      soilResistivityOhmM: 100,
      form: "parallel-vertical",
      conductorShape: "equal-angle",
      conductorDimMm: 50,
      verticalLengthM: 2.5,
      parallelCount: 10,
      parallelArrangement: "perimeter",
      spacingRatioMode: "2",
      customEta: 0.7,
      gridLengthM: 40,
      gridWidthM: 30,
      totalHorizontalLengthM: 300,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    });

    expect(lightningPass.limitOhm).toBe(10);
    expect(lightningPass.compliant).toBe(true);
  });

  it("computes closed composite grounding grid resistance (Appendix A.0.3) against GB 55024 <= 1 Ω limit", () => {
    const gridExceeds = solveGroundingResistance({
      scenario: "shared",
      soilResistivityOhmM: 100,
      form: "composite-grid",
      conductorShape: "flat",
      conductorDimMm: 40,
      verticalLengthM: 2.5,
      parallelCount: 6,
      parallelArrangement: "line",
      spacingRatioMode: "2",
      customEta: 0.75,
      gridLengthM: 40,
      gridWidthM: 30,
      totalHorizontalLengthM: 300,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    });

    expect(gridExceeds.valid).toBe(true);
    expect(gridExceeds.limitOhm).toBe(1);
    expect(gridExceeds.equivalentDiameterM).toBeCloseTo(0.02, 4);
    expect(gridExceeds.gridAreaM2).toBe(1200);
    expect(gridExceeds.gridPerimeterM).toBe(140);
    // Formula A.0.3 (with Eq. A.0.3-3 ln(S/(9hd))) gives ~1.39 Ω (> 1 Ω shared limit)
    expect(gridExceeds.estimatedResistanceOhm).toBeCloseTo(1.39, 1);
    expect(gridExceeds.compliant).toBe(false);
    expect(gridExceeds.overallSeverity).toBe("danger");

    // With ρ = 50 Ω·m -> Rn ~ 0.70 Ω <= 1 Ω
    const gridPasses = solveGroundingResistance({
      scenario: "shared",
      soilResistivityOhmM: 50,
      form: "composite-grid",
      conductorShape: "flat",
      conductorDimMm: 40,
      verticalLengthM: 2.5,
      parallelCount: 6,
      parallelArrangement: "line",
      spacingRatioMode: "2",
      customEta: 0.75,
      gridLengthM: 40,
      gridWidthM: 30,
      totalHorizontalLengthM: 300,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    });
    expect(gridPasses.estimatedResistanceOhm).toBeCloseTo(0.7, 1);
    expect(gridPasses.compliant).toBe(true);
  });

  it("computes horizontal electrode resistance using custom shape factor A (Appendix A.0.2)", () => {
    const horiz = solveGroundingResistance({
      scenario: "working",
      soilResistivityOhmM: 100,
      form: "horizontal",
      conductorShape: "flat",
      conductorDimMm: 40,
      verticalLengthM: 2.5,
      parallelCount: 4,
      parallelArrangement: "line",
      spacingRatioMode: "2",
      customEta: 0.81,
      gridLengthM: 40,
      gridWidthM: 30,
      totalHorizontalLengthM: 300,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    });

    expect(horiz.valid).toBe(true);
    // Rh = (100 / (2π*40)) * (ln(1600 / (0.8 * 0.02)) - 0.56) = 4.36 Ω
    expect(horiz.estimatedResistanceOhm).toBeCloseTo(4.36, 1);
    expect(horiz.compliant).toBe(false);
  });

  it("solves all grounding presets cleanly", () => {
    for (const preset of GROUNDING_PRESETS) {
      const res = solveGroundingResistance(preset.data);
      expect(res.valid).toBe(true);
      expect(res.estimatedResistanceOhm).not.toBeNull();
      expect(res.estimatedResistanceOhm!).toBeGreaterThan(0);
    }
  });
});

describe("solveHarmonicReactorFilter (GB/T 14549-93 & GB 50227-2017)", () => {
  it("checks THDu, converted Ihp for 0.38 kV orders 2-13, tuned frequency fr, and capacitor Uc voltage rise", () => {
    const res = solveHarmonicReactorFilter({
      systemVoltageKv: 0.38,
      measuredThduPct: 4.2,
      measuredOddContentPct: 3.1,
      measuredEvenContentPct: 0.8,
      pccShortCircuitMva: 20,
      harmonicOrder: 5,
      measuredHarmonicCurrentA: 100,
      harmonicBackground: "5th-7th",
      reactanceRatePreset: "7",
      customReactanceRatePct: 7,
      capacitorNominalUnKv: 0.4,
    });

    expect(res.valid).toBe(true);
    expect(res.thduLimitPct).toBe(HARMONIC_TABLE1_VOLTAGE_LIMITS[0.38].thduPct);
    expect(res.thduCompliant).toBe(true);
    expect(res.currentTableStatus).toBe("verified");
    expect(res.baseShortCircuitMva).toBe(10);
    expect(res.baseHarmonicCurrentA).toBe(HARMONIC_TABLE2_038KV_LIMITS[5]);
    // Ihp = 62 * (20 / 10) = 124 A >= 100 A
    expect(res.allowedHarmonicCurrentA).toBeCloseTo(124, 1);
    expect(res.currentCompliant).toBe(true);
    // fr = 50 * sqrt(1/0.07) = 188.98 Hz
    expect(res.tunedFrequencyHz).toBeCloseTo(189.0, 1);
    // Uc = 0.40 / (1 - 0.07) = 0.4301 kV
    expect(res.capacitorTerminalVoltageKv).toBeCloseTo(0.430, 3);
    expect(res.voltageRisePct).toBeCloseTo(7.53, 1);
    expect(res.recommendedLvCapacitorKv).toBe(0.48);
    expect(res.overallSeverity).toBe("ok");
  });

  it("checks 10 kV verified odd orders 3,5,7,9,11,13 and flags unverified 10 kV even orders & 35 kV+ without fabricating values", () => {
    const tenKvOdd = solveHarmonicReactorFilter({
      systemVoltageKv: 10,
      measuredThduPct: 3.5,
      measuredOddContentPct: 2.5,
      measuredEvenContentPct: 0.5,
      pccShortCircuitMva: 200,
      harmonicOrder: 5,
      measuredHarmonicCurrentA: 50,
      harmonicBackground: "5th-7th",
      reactanceRatePreset: "6",
      customReactanceRatePct: 6,
      capacitorNominalUnKv: 10.5,
    });

    expect(tenKvOdd.valid).toBe(true);
    expect(tenKvOdd.currentTableStatus).toBe("verified");
    expect(tenKvOdd.baseHarmonicCurrentA).toBe(HARMONIC_TABLE2_10KV_ODD_LIMITS[5]);
    // Ihp = 20 * (200 / 100) = 40 A < 50 A -> exceeds
    expect(tenKvOdd.allowedHarmonicCurrentA).toBeCloseTo(40, 1);
    expect(tenKvOdd.currentCompliant).toBe(false);
    expect(tenKvOdd.overallSeverity).toBe("danger");

    const tenKvEven = solveHarmonicReactorFilter({
      systemVoltageKv: 10,
      measuredThduPct: 3.0,
      measuredOddContentPct: 2.0,
      measuredEvenContentPct: 0.6,
      pccShortCircuitMva: 200,
      harmonicOrder: 4,
      measuredHarmonicCurrentA: 12,
      harmonicBackground: "5th-7th",
      reactanceRatePreset: "6",
      customReactanceRatePct: 6,
      capacitorNominalUnKv: 10.5,
    });

    expect(tenKvEven.valid).toBe(true);
    expect(tenKvEven.currentTableStatus).toBe("unverified-table2");
    expect(tenKvEven.baseHarmonicCurrentA).toBeNull();
    expect(tenKvEven.allowedHarmonicCurrentA).toBeNull();
    expect(tenKvEven.currentCompliant).toBeNull();
    expect(tenKvEven.alerts.some((a) => a.id === "unverified-table2-limit")).toBe(true);

    const thirtyFiveKv = solveHarmonicReactorFilter({
      systemVoltageKv: 35,
      measuredThduPct: 3.5,
      measuredOddContentPct: 2.6,
      measuredEvenContentPct: 0.8,
      pccShortCircuitMva: 500,
      harmonicOrder: 5,
      measuredHarmonicCurrentA: 15,
      harmonicBackground: "5th-7th",
      reactanceRatePreset: "6",
      customReactanceRatePct: 6,
      capacitorNominalUnKv: 35,
    });

    expect(thirtyFiveKv.valid).toBe(true);
    expect(thirtyFiveKv.thduLimitPct).toBe(3.0);
    expect(thirtyFiveKv.thduCompliant).toBe(false);
    expect(thirtyFiveKv.currentTableStatus).toBe("unverified-table2");
    expect(thirtyFiveKv.allowedHarmonicCurrentA).toBeNull();
    expect(thirtyFiveKv.alerts.some((a) => a.id === "unverified-table2-limit")).toBe(true);
  });

  it("flags resonance risk and elevates LV capacitor rated voltage to 0.525 kV at 12%-14% reactance", () => {
    const mismatch = solveHarmonicReactorFilter({
      systemVoltageKv: 0.38,
      measuredThduPct: 4.5,
      measuredOddContentPct: 3.6,
      measuredEvenContentPct: 0.5,
      pccShortCircuitMva: 15,
      harmonicOrder: 3,
      measuredHarmonicCurrentA: 60,
      harmonicBackground: "3rd-heavy",
      reactanceRatePreset: "6",
      customReactanceRatePct: 6,
      capacitorNominalUnKv: 0.4,
    });

    expect(mismatch.overallSeverity).toBe("danger");
    expect(mismatch.alerts.some((a) => a.id === "reactance-3rd-resonance-risk" && a.level === "danger")).toBe(true);

    const k14 = solveHarmonicReactorFilter({
      systemVoltageKv: 0.38,
      measuredThduPct: 4.5,
      measuredOddContentPct: 3.6,
      measuredEvenContentPct: 0.5,
      pccShortCircuitMva: 15,
      harmonicOrder: 3,
      measuredHarmonicCurrentA: 60,
      harmonicBackground: "3rd-heavy",
      reactanceRatePreset: "14",
      customReactanceRatePct: 14,
      capacitorNominalUnKv: 0.4,
    });

    // fr = 50 * sqrt(1/0.14) = 133.63 Hz < 150 Hz; Uc = 0.40/0.86 = 0.4651 kV -> 0.525 kV rated
    expect(k14.tunedFrequencyHz).toBeCloseTo(133.6, 1);
    expect(k14.capacitorTerminalVoltageKv).toBeCloseTo(0.465, 3);
    expect(k14.recommendedLvCapacitorKv).toBe(0.525);
    expect(k14.overallSeverity).toBe("ok");
  });

  it("solves all harmonic presets cleanly", () => {
    for (const preset of HARMONIC_FILTER_PRESETS) {
      const res = solveHarmonicReactorFilter(preset.data);
      expect(res.valid).toBe(true);
    }
  });
});
