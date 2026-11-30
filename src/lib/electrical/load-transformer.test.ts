import { describe, expect, it } from "vitest";
import {
  BINOMIAL_DEMAND_PRESETS,
  POWER_LOAD_PRESETS,
  STANDARD_TRANSFORMER_CAPACITIES,
  TRANSFORMER_CATALOG,
  TRANSFORMER_SIZING_PRESETS,
  solveBinomialDemandLoad,
  solvePowerLoadClassification,
  solveTransformerSizingLoss,
} from "./load-transformer";

describe("solvePowerLoadClassification (GB 55024-2022)", () => {
  it("validates special-grade load requiring dual independent sources plus dedicated emergency power", () => {
    const validSpecial = solvePowerLoadClassification({
      loadGrade: "special",
      circuitConfig: "dual-plus-emergency",
      switchingMode: "ups-eps-zero-ms",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "dedicated-fire-bus-auto-shed",
      overloadProtectionTripsDirectly: false,
    });
    expect(validSpecial.valid).toBe(true);
    expect(validSpecial.minimumCircuitCount).toBe(3);
    expect(validSpecial.isolationStatus).toBe("合规隔离");
    expect(validSpecial.overallSeverity).toBe("ok");

    const insufficientSpecial = solvePowerLoadClassification({
      loadGrade: "special",
      circuitConfig: "dual-independent",
      switchingMode: "ats-auto",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "none",
      overloadProtectionTripsDirectly: false,
    });
    expect(insufficientSpecial.valid).toBe(true);
    expect(insufficientSpecial.overallSeverity).toBe("danger");
    expect(insufficientSpecial.alerts.some((a) => a.level === "danger")).toBe(true);
  });

  it("raises danger alerts when emergency and standby power are mixed or shared fire diesel lacks dedicated circuit", () => {
    const mixedEmergency = solvePowerLoadClassification({
      loadGrade: "grade-1",
      circuitConfig: "dual-independent",
      switchingMode: "ats-auto",
      emergencyStandbyIsolation: "shared-bus-non-emergency",
      sharedFireDieselMode: "none",
      overloadProtectionTripsDirectly: false,
    });
    expect(mixedEmergency.isolationStatus).toBe("违反强条");
    expect(mixedEmergency.complianceSummary).toBe("违反强条");
    expect(mixedEmergency.overallSeverity).toBe("danger");
    expect(mixedEmergency.alerts.some((a) => a.id === "emergency-standby-violation" && a.level === "danger")).toBe(true);

    const mixedFireDiesel = solvePowerLoadClassification({
      loadGrade: "grade-1",
      circuitConfig: "dual-independent",
      switchingMode: "diesel-15s",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "mixed-without-shedding",
      overloadProtectionTripsDirectly: false,
    });
    expect(mixedFireDiesel.isolationStatus).toBe("违反强条");
    expect(mixedFireDiesel.overallSeverity).toBe("danger");
    expect(mixedFireDiesel.alerts.some((a) => a.id === "fire-diesel-isolation-violation" && a.level === "danger")).toBe(true);
  });

  it("checks grade-1/2/3 circuit requirements, overload trip warning, and presets", () => {
    const g1SameSub = solvePowerLoadClassification({
      loadGrade: "grade-1",
      circuitConfig: "dual-same-substation",
      switchingMode: "ats-auto",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "none",
      overloadProtectionTripsDirectly: true,
    });
    expect(g1SameSub.overallSeverity).toBe("danger");
    expect(g1SameSub.alerts.some((a) => a.id === "overload-alarm-only" && a.level === "warn")).toBe(true);

    const g2Single = solvePowerLoadClassification({
      loadGrade: "grade-2",
      circuitConfig: "single-circuit",
      switchingMode: "manual",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "none",
      overloadProtectionTripsDirectly: false,
    });
    expect(g2Single.minimumCircuitCount).toBe(2);
    expect(g2Single.overallSeverity).toBe("warn");

    const g3Single = solvePowerLoadClassification({
      loadGrade: "grade-3",
      circuitConfig: "single-circuit",
      switchingMode: "manual",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "none",
      overloadProtectionTripsDirectly: false,
    });
    expect(g3Single.minimumCircuitCount).toBe(1);
    expect(g3Single.overallSeverity).toBe("ok");

    expect(POWER_LOAD_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of POWER_LOAD_PRESETS) {
      const res = solvePowerLoadClassification(preset.data);
      expect(res.valid).toBe(true);
    }
  });
});

describe("solveBinomialDemandLoad", () => {
  it("computes binomial and demand-factor results simultaneously, reactive compensation, and transformer suggestion", () => {
    const res = solveBinomialDemandLoad({
      simultaneityFactor: 0.9,
      targetPowerFactor: 0.92,
      primaryMethod: "demand-factor",
      groups: [
        {
          id: "g1",
          name: "冲压机群",
          unitCount: 6,
          installedPowerKw: 100,
          bFactor: 0.25,
          cFactor: 0.6,
          peakGroupKw: 50,
          demandFactor: 0.55,
          powerFactor: 0.8,
        },
        {
          id: "g2",
          name: "机加工线",
          unitCount: 10,
          installedPowerKw: 80,
          bFactor: 0.4,
          cFactor: 0.3,
          peakGroupKw: 24,
          demandFactor: 0.6,
          powerFactor: 0.85,
        },
      ],
    });

    expect(res.valid).toBe(true);
    expect(res.totalUnits).toBe(16);
    expect(res.totalInstalledKw).toBeCloseTo(180, 2);
    expect(res.dominantPeakGroupName).toBe("冲压机群");

    // Binomial: Pc = 25 + 32 + 30 = 87 kW; Qc = 25*0.75 + 32*0.61974 + 30*0.75 = 61.08 kvar
    expect(res.binomial?.activePowerKw).toBeCloseTo(87, 2);
    expect(res.binomial?.reactivePowerKvar).toBeCloseTo(61.08, 1);
    expect(res.binomial?.apparentPowerKva).toBeCloseTo(106.3, 1);

    // Demand-factor: Pc = 0.9*(55+48) = 92.7 kW; Qc = 0.9*(41.25+29.748) = 63.90 kvar
    expect(res.demandFactor?.activePowerKw).toBeCloseTo(92.7, 2);
    expect(res.demandFactor?.reactivePowerKvar).toBeCloseTo(63.9, 1);
    expect(res.demandFactor?.apparentPowerKva).toBeCloseTo(112.59, 1);
    // Compensation to 0.92: tanφ_target ≈ 0.4260 -> Qc_after ≈ 92.7*0.4260 = 39.49 -> Qcomp ≈ 24.41 kvar
    expect(res.demandFactor?.compensationRequiredKvar).toBeCloseTo(24.41, 1);
    expect(res.demandFactor?.compensatedApparentKva).toBeCloseTo(92.7 / 0.92, 1); // 100.76 kVA
    expect(res.suggestedSingleTransformerKva).toBe(125); // 100.76 / 125 = 80.6% <= 85%
  });

  it("rejects empty groups, Px > Pe, and invalid coefficients with danger alerts", () => {
    const empty = solveBinomialDemandLoad({
      simultaneityFactor: 0.85,
      targetPowerFactor: 0.92,
      primaryMethod: "demand-factor",
      groups: [],
    });
    expect(empty.valid).toBe(false);
    expect(empty.overallSeverity).toBe("danger");

    const invalidPx = solveBinomialDemandLoad({
      simultaneityFactor: 0.85,
      targetPowerFactor: 0.92,
      primaryMethod: "binomial",
      groups: [
        {
          id: "g1",
          name: "测试组",
          unitCount: 3,
          installedPowerKw: 30,
          bFactor: 0.3,
          cFactor: 0.5,
          peakGroupKw: 40,
          demandFactor: 0.6,
          powerFactor: 0.85,
        },
      ],
    });
    expect(invalidPx.valid).toBe(false);
    expect(invalidPx.overallSeverity).toBe("danger");
  });

  it("evaluates all presets without danger errors", () => {
    expect(BINOMIAL_DEMAND_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of BINOMIAL_DEMAND_PRESETS) {
      const res = solveBinomialDemandLoad(preset.data);
      expect(res.valid).toBe(true);
      expect(res.overallSeverity).not.toBe("danger");
    }
  });
});

describe("solveTransformerSizingLoss", () => {
  it("computes normal/N-1 load rates and annual losses for discrete standard capacities", () => {
    const res = solveTransformerSizingLoss({
      apparentLoadKva: 1100,
      criticalLoadKva: 720,
      transformerCount: 2,
      series: "S20",
      selectedCapacityKva: 800,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3000,
      electricityPriceYuanPerKwh: 0.8,
      customP0W: 0,
      customPkW: 0,
      customUkPct: 0,
    });

    expect(res.valid).toBe(true);
    expect(res.isStandardCapacity).toBe(true);
    expect(res.normalLoadRatePct).toBeCloseTo(68.75, 2); // 1100 / (2*800) = 68.75%
    expect(res.nMinus1LoadRatePct).toBeCloseTo(90, 2); // 720 / 800 = 90% <= 120%
    expect(res.p0W).toBe(560);
    expect(res.pkW).toBe(5450);
    expect(res.ukPct).toBe(4.5);
    // Annual no-load: 2 * 0.56 * 8760 = 9811.2 kWh
    // Annual load: 2 * 5.45 * 0.6875^2 * 3000 = 15455.86 kWh -> 15455.9 kWh
    expect(res.annualNoLoadLossKwh).toBeCloseTo(9811.2, 1);
    expect(res.annualLoadLossKwh).toBeCloseTo(15455.9, 1);
    expect(res.seriesComparison).toHaveLength(3);
    expect(res.overallSeverity).toBe("ok");
  });

  it("hard-rejects linear interpolation for non-standard intermediate capacities", () => {
    const nonStandard = solveTransformerSizingLoss({
      apparentLoadKva: 600,
      criticalLoadKva: 400,
      transformerCount: 1,
      series: "S20",
      selectedCapacityKva: 750,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3000,
      electricityPriceYuanPerKwh: 0.8,
      customP0W: 0,
      customPkW: 0,
      customUkPct: 0,
    });
    expect(nonStandard.valid).toBe(false);
    expect(nonStandard.isStandardCapacity).toBe(false);
    expect(nonStandard.overallSeverity).toBe("danger");
    expect(nonStandard.alerts.some((a) => a.id === "non-standard-capacity-rejected" && a.level === "danger")).toBe(true);

    // Also reject uncommon SCB14-63 without silent interpolation
    const missingScb14 = solveTransformerSizingLoss({
      apparentLoadKva: 45,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "SCB14",
      selectedCapacityKva: 63,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3000,
      electricityPriceYuanPerKwh: 0.8,
      customP0W: 0,
      customPkW: 0,
      customUkPct: 0,
    });
    expect(missingScb14.valid).toBe(false);
    expect(missingScb14.overallSeverity).toBe("danger");
  });

  it("flags 0.4kV > 1250 kVA (GB 50053-2013), S20-30/2500 starred entries, N-1 violation, and custom override", () => {
    const over1250 = solveTransformerSizingLoss({
      apparentLoadKva: 1300,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "SCB14",
      selectedCapacityKva: 1600,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3000,
      electricityPriceYuanPerKwh: 0.8,
      customP0W: 0,
      customPkW: 0,
      customUkPct: 0,
    });
    expect(over1250.valid).toBe(true);
    expect(over1250.alerts.some((a) => a.id === "over-1250-kva" && a.level === "warn")).toBe(true);

    const starred2500 = solveTransformerSizingLoss({
      apparentLoadKva: 1900,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "S20",
      selectedCapacityKva: 2500,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3000,
      electricityPriceYuanPerKwh: 0.8,
      customP0W: 0,
      customPkW: 0,
      customUkPct: 0,
    });
    expect(starred2500.valid).toBe(true);
    expect(starred2500.isVerificationStarred).toBe(true);
    expect(starred2500.alerts.some((a) => a.id === "starred-spec-verify" && a.level === "warn")).toBe(true);

    const nMinus1Fail = solveTransformerSizingLoss({
      apparentLoadKva: 1100,
      criticalLoadKva: 1050,
      transformerCount: 2,
      series: "S20",
      selectedCapacityKva: 800,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3000,
      electricityPriceYuanPerKwh: 0.8,
      customP0W: 0,
      customPkW: 0,
      customUkPct: 0,
    });
    expect(nMinus1Fail.valid).toBe(true);
    expect(nMinus1Fail.nMinus1LoadRatePct).toBeCloseTo(131.25, 2);
    expect(nMinus1Fail.overallSeverity).toBe("danger");

    const customMode = solveTransformerSizingLoss({
      apparentLoadKva: 700,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "custom",
      selectedCapacityKva: 1000,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3500,
      electricityPriceYuanPerKwh: 0.85,
      customP0W: 520,
      customPkW: 6100,
      customUkPct: 6,
    });
    expect(customMode.valid).toBe(true);
    expect(customMode.p0W).toBe(520);
    expect(customMode.pkW).toBe(6100);
    expect(customMode.ukPct).toBe(6);

    const custom35Kv = solveTransformerSizingLoss({
      apparentLoadKva: 2400,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "custom",
      selectedCapacityKva: 3150,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3500,
      electricityPriceYuanPerKwh: 0.85,
      customP0W: 2600,
      customPkW: 19500,
      customUkPct: 7.0,
    });
    expect(custom35Kv.valid).toBe(true);
    expect(custom35Kv.selectedCapacityKva).toBe(3150);

    const customNonStandard = solveTransformerSizingLoss({
      apparentLoadKva: 3000,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "custom",
      selectedCapacityKva: 4500,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3500,
      electricityPriceYuanPerKwh: 0.85,
      customP0W: 3200,
      customPkW: 24000,
      customUkPct: 7.5,
    });
    expect(customNonStandard.valid).toBe(false);
    expect(customNonStandard.overallSeverity).toBe("danger");
  });

  it("exposes standard discrete capacities and clean presets", () => {
    expect(STANDARD_TRANSFORMER_CAPACITIES).toHaveLength(19);
    expect(TRANSFORMER_CATALOG).toHaveLength(19);
    expect(TRANSFORMER_SIZING_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of TRANSFORMER_SIZING_PRESETS) {
      const res = solveTransformerSizingLoss(preset.data);
      expect(res.valid).toBe(true);
    }
  });
});
