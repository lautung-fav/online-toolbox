import { describe, expect, it } from "vitest";
import {
  AC_POWER_PRESETS,
  LOAD_DEMAND_PRESETS,
  POWER_FACTOR_PRESETS,
  TARGET_PF_PRESETS,
  solveAcPowerCurrent,
  solveLoadDemandSummary,
  solvePowerFactorCompensation,
  type AcPowerInput,
} from "./power";

describe("solveAcPowerCurrent", () => {
  it("computes single-phase 220V and three-phase 380V currents, apparent power, and reactive power accurately", () => {
    const single = solveAcPowerCurrent({
      direction: "power-to-current",
      phase: "single",
      voltageV: 220,
      activePowerKw: 6.5,
      currentA: 0,
      powerFactor: 1,
    });
    expect(single.valid).toBe(true);
    expect(single.currentA).toBeCloseTo(29.55, 2);
    expect(single.activePowerKw).toBeCloseTo(6.5, 2);
    expect(single.apparentPowerKva).toBeCloseTo(6.5, 2);
    expect(single.reactivePowerKvar).toBeCloseTo(0, 2);
    expect(single.overallSeverity).toBe("ok");

    const three = solveAcPowerCurrent({
      direction: "power-to-current",
      phase: "three",
      voltageV: 380,
      activePowerKw: 15,
      currentA: 0,
      powerFactor: 0.85,
    });
    expect(three.valid).toBe(true);
    expect(three.currentA).toBeCloseTo(26.81, 2);
    expect(three.apparentPowerKva).toBeCloseTo(17.65, 2);
    expect(three.reactivePowerKvar).toBeCloseTo(9.3, 2);
    expect(three.overallSeverity).toBe("ok");
  });

  it("supports custom voltage and bidirectional P <-> Ib round-trips", () => {
    const forwardInput: AcPowerInput = {
      direction: "power-to-current",
      phase: "three",
      voltageV: 400,
      activePowerKw: 22,
      currentA: 0,
      powerFactor: 0.88,
    };
    const forward = solveAcPowerCurrent(forwardInput);
    expect(forward.valid).toBe(true);
    expect(forward.currentA).toBeCloseTo(36.08, 2);

    const reverse = solveAcPowerCurrent({
      direction: "current-to-power",
      phase: "three",
      voltageV: 400,
      activePowerKw: 0,
      currentA: forward.currentA!,
      powerFactor: 0.88,
    });
    expect(reverse.valid).toBe(true);
    expect(reverse.activePowerKw).toBeCloseTo(22, 2);
    expect(reverse.apparentPowerKva).toBeCloseTo(25, 2);
  });

  it("rejects non-positive inputs or out-of-range power factor with danger alerts", () => {
    const negPower = solveAcPowerCurrent({
      direction: "power-to-current",
      phase: "three",
      voltageV: 380,
      activePowerKw: -5,
      currentA: 0,
      powerFactor: 0.9,
    });
    expect(negPower.valid).toBe(false);
    expect(negPower.overallSeverity).toBe("danger");

    const badPfZero = solveAcPowerCurrent({
      direction: "power-to-current",
      phase: "single",
      voltageV: 220,
      activePowerKw: 2,
      currentA: 0,
      powerFactor: 0,
    });
    expect(badPfZero.valid).toBe(false);
    expect(badPfZero.overallSeverity).toBe("danger");

    const badPfHigh = solveAcPowerCurrent({
      direction: "current-to-power",
      phase: "single",
      voltageV: 220,
      activePowerKw: 0,
      currentA: 10,
      powerFactor: 1.05,
    });
    expect(badPfHigh.valid).toBe(false);
    expect(badPfHigh.overallSeverity).toBe("danger");
  });

  it("warns when cosφ < 0.70 or single-phase current exceeds 63 A, and validates all presets", () => {
    const lowPf = solveAcPowerCurrent({
      direction: "power-to-current",
      phase: "three",
      voltageV: 380,
      activePowerKw: 10,
      currentA: 0,
      powerFactor: 0.65,
    });
    expect(lowPf.valid).toBe(true);
    expect(lowPf.overallSeverity).toBe("warn");
    expect(lowPf.alerts.some((a) => a.id === "low-power-factor" && a.level === "warn")).toBe(true);

    const highSingle = solveAcPowerCurrent({
      direction: "power-to-current",
      phase: "single",
      voltageV: 220,
      activePowerKw: 16,
      currentA: 0,
      powerFactor: 0.95,
    });
    expect(highSingle.valid).toBe(true);
    expect(highSingle.alerts.some((a) => a.id === "single-over-63a" && a.level === "warn")).toBe(true);

    expect(AC_POWER_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of AC_POWER_PRESETS) {
      const res = solveAcPowerCurrent(preset.data);
      expect(res.valid).toBe(true);
      expect(res.overallSeverity).not.toBe("danger");
    }
  });
});

describe("solveLoadDemandSummary", () => {
  it("aggregates multi-circuit installed/calculated active, reactive, apparent power and main current", () => {
    const res = solveLoadDemandSummary({
      phase: "three",
      voltageV: 380,
      simultaneityFactor: 0.8,
      circuits: [
        { id: "c1", name: "动力回路", powerKw: 10, demandFactor: 0.8, powerFactor: 0.8 },
        { id: "c2", name: "加热回路", powerKw: 5, demandFactor: 0.6, powerFactor: 1.0 },
      ],
    });

    expect(res.valid).toBe(true);
    expect(res.installedPowerKw).toBeCloseTo(15, 2);
    expect(res.calculatedActiveKw).toBeCloseTo(8.8, 2);
    expect(res.calculatedReactiveKvar).toBeCloseTo(4.8, 2);
    expect(res.calculatedApparentKva).toBeCloseTo(10.024, 2);
    expect(res.equivalentPowerFactor).toBeCloseTo(0.878, 2);
    expect(res.totalCurrentA).toBeCloseTo(15.23, 2);
    expect(res.circuits).toHaveLength(2);
    expect(res.circuits[0].calculatedKw).toBeCloseTo(8, 2);
    expect(res.circuits[0].calculatedKvar).toBeCloseTo(6, 2);
    expect(res.unbalanceScopeNote).toContain("三相不平衡");
  });

  it("warns when single-phase incoming current exceeds 63 A", () => {
    const res = solveLoadDemandSummary({
      phase: "single",
      voltageV: 220,
      simultaneityFactor: 0.9,
      circuits: [
        { id: "c1", name: "全电厨房", powerKw: 10, demandFactor: 0.8, powerFactor: 0.98 },
        { id: "c2", name: "即热热水器+空调", powerKw: 12, demandFactor: 0.8, powerFactor: 0.9 },
      ],
    });
    expect(res.valid).toBe(true);
    expect(res.totalCurrentA).toBeGreaterThan(63);
    expect(res.alerts.some((a) => a.id === "single-over-63a" && a.level === "warn")).toBe(true);
  });

  it("rejects empty circuits, zero total power, and invalid coefficients", () => {
    const empty = solveLoadDemandSummary({
      phase: "single",
      voltageV: 220,
      simultaneityFactor: 0.8,
      circuits: [],
    });
    expect(empty.valid).toBe(false);
    expect(empty.overallSeverity).toBe("danger");

    const invalidKx = solveLoadDemandSummary({
      phase: "three",
      voltageV: 380,
      simultaneityFactor: 0.8,
      circuits: [{ id: "c1", name: "测试", powerKw: 5, demandFactor: 1.2, powerFactor: 0.9 }],
    });
    expect(invalidKx.valid).toBe(false);
    expect(invalidKx.overallSeverity).toBe("danger");

    const zeroTotal = solveLoadDemandSummary({
      phase: "single",
      voltageV: 220,
      simultaneityFactor: 0.8,
      circuits: [{ id: "c1", name: "备用", powerKw: 0, demandFactor: 0.8, powerFactor: 0.9 }],
    });
    expect(zeroTotal.valid).toBe(false);
    expect(zeroTotal.overallSeverity).toBe("danger");
  });

  it("provides residential, shop/office, and workshop templates that evaluate cleanly", () => {
    const labels = LOAD_DEMAND_PRESETS.map((p) => p.label);
    expect(labels.some((l) => l.includes("住宅"))).toBe(true);
    expect(labels.some((l) => l.includes("商铺"))).toBe(true);
    expect(labels.some((l) => l.includes("车间"))).toBe(true);

    for (const preset of LOAD_DEMAND_PRESETS) {
      const res = solveLoadDemandSummary(preset.data);
      expect(res.valid).toBe(true);
      expect(res.overallSeverity).not.toBe("danger");
    }
  });
});

describe("solvePowerFactorCompensation", () => {
  it("computes required Qc (kvar), before/after current, and current/line-loss reduction percentages", () => {
    const res = solvePowerFactorCompensation({
      activePowerKw: 100,
      currentCosPhi: 0.75,
      targetCosPhi: 0.92,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: false,
    });

    expect(res.valid).toBe(true);
    expect(res.requiredQcKvar).toBeCloseTo(45.59, 2);
    expect(res.beforeCurrentA).toBeCloseTo(202.59, 1);
    expect(res.afterCurrentA).toBeCloseTo(165.15, 1);
    expect(res.currentReductionPct).toBeCloseTo(18.48, 2);
    expect(res.lineLossReductionPct).toBeCloseTo(33.54, 2);
    expect(res.overallSeverity).toBe("ok");
  });

  it("warns when cosφ2 <= cosφ1, when cosφ2 > 0.98, and when harmonic sources are present", () => {
    const noNeed = solvePowerFactorCompensation({
      activePowerKw: 50,
      currentCosPhi: 0.92,
      targetCosPhi: 0.9,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: false,
    });
    expect(noNeed.valid).toBe(true);
    expect(noNeed.requiredQcKvar).toBe(0);
    expect(noNeed.currentReductionPct).toBe(0);
    expect(noNeed.lineLossReductionPct).toBe(0);
    expect(noNeed.alerts.some((a) => a.id === "target-not-higher" && a.level === "warn")).toBe(true);

    const overComp = solvePowerFactorCompensation({
      activePowerKw: 100,
      currentCosPhi: 0.88,
      targetCosPhi: 0.99,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: false,
    });
    expect(overComp.valid).toBe(true);
    expect(overComp.alerts.some((a) => a.id === "overcompensation-risk" && a.level === "warn")).toBe(true);

    const harmonic = solvePowerFactorCompensation({
      activePowerKw: 120,
      currentCosPhi: 0.72,
      targetCosPhi: 0.92,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: true,
    });
    expect(harmonic.valid).toBe(true);
    expect(harmonic.alerts.some((a) => a.id === "harmonic-reactor-required" && a.level === "warn")).toBe(true);
  });

  it("rejects invalid power, voltage, or out-of-range power factors", () => {
    const bad = solvePowerFactorCompensation({
      activePowerKw: 0,
      currentCosPhi: 1.1,
      targetCosPhi: 0,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: false,
    });
    expect(bad.valid).toBe(false);
    expect(bad.overallSeverity).toBe("danger");
  });

  it("exposes 0.90/0.92/0.95 target presets and valid scenario presets", () => {
    expect([...TARGET_PF_PRESETS]).toEqual([0.9, 0.92, 0.95]);
    expect(POWER_FACTOR_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of POWER_FACTOR_PRESETS) {
      const res = solvePowerFactorCompensation(preset.data);
      expect(res.valid).toBe(true);
      expect(res.overallSeverity).not.toBe("danger");
    }
  });
});
