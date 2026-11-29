import { describe, expect, it } from "vitest";
import {
  BREAKER_PRESETS,
  CONDUCTOR_IZ_B1_30C,
  MOTOR_STAR_DELTA_PRESETS,
  SWITCH_TOPOLOGIES,
  evaluateSwitchWiring,
  solveBreakerRcdSelection,
  solveMotorStarDelta,
} from "./protection-motor";

describe("solveBreakerRcdSelection", () => {
  it("matches C-curve MCB rating, validates Ib <= In <= Iz, and requires 30mA RCD for socket/wet circuits", () => {
    const res = solveBreakerRcdSelection({
      phase: "single",
      loadScenario: "socket-wet",
      curveOverride: null,
      designCurrentA: 22,
      izSource: "quick",
      quickSizeMm2: 4,
      manualIzA: 32,
      manualInA: null,
      requireRcd30mA: true,
    });

    expect(res.valid).toBe(true);
    expect(res.recommendedCurve).toBe("C");
    expect(res.selectedInA).toBe(25);
    expect(res.breakerType).toBe("MCB");
    expect(res.resolvedIzA).toBe(32); // 4 mm² copper PVC single-phase B1 30°C
    expect(res.coexistsIbInIz).toBe(true);
    expect(res.rcdRecommendation).toBe("30mA-instant");
    expect(res.overallSeverity).toBe("ok");
  });

  it("triggers danger alert when selected In exceeds conductor Iz (In > Iz)", () => {
    const res = solveBreakerRcdSelection({
      phase: "three",
      loadScenario: "socket-wet",
      curveOverride: null,
      designCurrentA: 22,
      izSource: "quick",
      quickSizeMm2: 2.5, // 3-phase B1 30°C Iz = 21 A < 25 A
      manualIzA: 21,
      manualInA: null,
      requireRcd30mA: true,
    });

    expect(res.valid).toBe(true);
    expect(res.selectedInA).toBe(25);
    expect(res.resolvedIzA).toBe(21);
    expect(res.coexistsIbInIz).toBe(false);
    expect(res.overallSeverity).toBe("danger");
    expect(res.alerts.some((a) => a.level === "danger" && a.id === "in-gt-iz")).toBe(true);
  });

  it("switches to MCCB (160-630 A), forbids 30mA instantaneous RCD above 125 A, and flags ACB above 630 A", () => {
    const trunk = solveBreakerRcdSelection({
      phase: "three",
      loadScenario: "trunk-feeder",
      curveOverride: null,
      designCurrentA: 185,
      izSource: "manual",
      quickSizeMm2: 95,
      manualIzA: 207,
      manualInA: null,
      requireRcd30mA: true,
    });

    expect(trunk.valid).toBe(true);
    expect(trunk.selectedInA).toBe(200);
    expect(trunk.breakerType).toBe("MCCB");
    expect(trunk.rcdRecommendation).toBe("selective-delayed");
    expect(trunk.overallSeverity).toBe("danger");
    expect(trunk.alerts.some((a) => a.level === "danger" && a.id === "rcd-trunk-over-125")).toBe(true);

    const acb = solveBreakerRcdSelection({
      phase: "three",
      loadScenario: "trunk-feeder",
      curveOverride: null,
      designCurrentA: 720,
      izSource: "manual",
      quickSizeMm2: 240,
      manualIzA: 800,
      manualInA: null,
      requireRcd30mA: false,
    });

    expect(acb.valid).toBe(true);
    expect(acb.selectedInA).toBeNull();
    expect(acb.breakerType).toBe("ACB");
    expect(acb.alerts.some((a) => a.id === "acb-over-630")).toBe(true);
  });

  it("selects D-curve for direct-start motor, advises thermal relay, and links to motor-star-delta", () => {
    const motor = solveBreakerRcdSelection({
      phase: "three",
      loadScenario: "direct-motor",
      curveOverride: null,
      designCurrentA: 28,
      izSource: "quick",
      quickSizeMm2: 6,
      manualIzA: 36,
      manualInA: null,
      requireRcd30mA: false,
    });

    expect(motor.valid).toBe(true);
    expect(motor.recommendedCurve).toBe("D");
    expect(motor.selectedInA).toBe(32);
    expect(motor.suggestMotorStarDelta).toBe(true);
    expect(motor.alerts.some((a) => a.id === "direct-motor-thermal-relay")).toBe(true);
  });

  it("rejects non-positive design current or Iz and validates all presets", () => {
    const bad = solveBreakerRcdSelection({
      phase: "single",
      loadScenario: "resistive",
      curveOverride: null,
      designCurrentA: -10,
      izSource: "manual",
      quickSizeMm2: 2.5,
      manualIzA: 0,
      manualInA: null,
      requireRcd30mA: false,
    });

    expect(bad.valid).toBe(false);
    expect(bad.overallSeverity).toBe("danger");
    expect(CONDUCTOR_IZ_B1_30C.length).toBe(15);
    expect(BREAKER_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of BREAKER_PRESETS) {
      const res = solveBreakerRcdSelection(preset.data);
      expect(res.valid).toBe(true);
    }
  });
});

describe("solveMotorStarDelta", () => {
  it("computes exact nameplate IN vs 2 A/kW rule-of-thumb, DOL vs Y-Delta 1/3 starting current & torque, and contactor ratings", () => {
    const res = solveMotorStarDelta({
      ratedPowerKw: 30,
      voltageV: 380,
      efficiency: 0.92,
      powerFactor: 0.87,
      dolMultiplier: 6,
      loadType: "light-no-load",
      relayPlacement: "line-side",
    });

    expect(res.valid).toBe(true);
    // 30000 / (sqrt(3) * 380 * 0.92 * 0.87) = 56.938 A
    expect(res.exactRatedCurrentA).toBeCloseTo(56.94, 1);
    expect(res.ruleOfThumbCurrentA).toBe(60);
    expect(res.dolStartingCurrentA).toBeCloseTo(56.94 * 6, 0);
    expect(res.starDeltaStartingCurrentA).toBeCloseTo((56.94 * 6) / 3, 0);
    expect(res.starDeltaTorqueRatio).toBeCloseTo(1 / 3, 3);

    // Contactors: KM1 (main/branch) 0.58 IN, KM3 (delta) 0.58 IN, KM2 (star) 0.33 IN
    expect(res.contactorKm1CurrentA).toBeCloseTo(56.94 * 0.58, 1);
    expect(res.contactorKm3CurrentA).toBeCloseTo(56.94 * 0.58, 1);
    expect(res.contactorKm2CurrentA).toBeCloseTo(56.94 * 0.33, 1);
    expect(res.contactorKm1FrameA).toBeGreaterThanOrEqual(res.contactorKm1CurrentA!);
    expect(res.contactorKm2FrameA).toBeGreaterThanOrEqual(res.contactorKm2CurrentA!);

    // Thermal relay boundaries: line-side 1.0–1.05 IN vs phase-winding 0.58 IN
    expect(res.thermalRelayLineMinA).toBeCloseTo(56.94, 1);
    expect(res.thermalRelayLineMaxA).toBeCloseTo(56.94 * 1.05, 1);
    expect(res.thermalRelayWindingA).toBeCloseTo(56.94 * 0.58, 1);
    expect(res.alerts.some((a) => a.id === "star-delta-light-load-only")).toBe(true);
  });

  it("triggers danger warning for heavy-load starting and supports phase-winding thermal relay check", () => {
    const heavy = solveMotorStarDelta({
      ratedPowerKw: 45,
      voltageV: 380,
      efficiency: 0.93,
      powerFactor: 0.88,
      dolMultiplier: 6.5,
      loadType: "heavy-load",
      relayPlacement: "phase-winding",
    });

    expect(heavy.valid).toBe(true);
    expect(heavy.overallSeverity).toBe("danger");
    expect(heavy.alerts.some((a) => a.level === "danger" && a.id === "heavy-load-forbidden")).toBe(true);
    expect(heavy.alerts.some((a) => a.id === "relay-phase-winding-note")).toBe(true);
  });

  it("rejects invalid efficiency, power factor, or non-positive power and validates all presets", () => {
    const invalid = solveMotorStarDelta({
      ratedPowerKw: 0,
      voltageV: 380,
      efficiency: 1.2,
      powerFactor: 0,
      dolMultiplier: 6,
      loadType: "light-no-load",
      relayPlacement: "line-side",
    });

    expect(invalid.valid).toBe(false);
    expect(invalid.overallSeverity).toBe("danger");
    expect(MOTOR_STAR_DELTA_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of MOTOR_STAR_DELTA_PRESETS) {
      expect(solveMotorStarDelta(preset.data).valid).toBe(true);
    }
  });
});

describe("evaluateSwitchWiring", () => {
  it("evaluates single-1gang and two-way-1gang continuity and conduit wire counts", () => {
    expect(SWITCH_TOPOLOGIES.map((t) => t.id)).toEqual([
      "single-1gang",
      "two-way-1gang",
      "multi-way-3loc",
      "two-way-2gang",
    ]);

    const singleOn = evaluateSwitchWiring({
      topology: "single-1gang",
      s1Top: true,
      s2Top: true,
      midCross: false,
      s1BTop: false,
      s2BTop: true,
      faultNeutralSwitched: false,
    });
    expect(singleOn.lampALit).toBe(true);
    expect(singleOn.lampAHasLivePotential).toBe(true);
    expect(singleOn.lampBLit).toBeNull();
    expect(singleOn.conduitSegments.length).toBeGreaterThanOrEqual(2);

    const singleOff = evaluateSwitchWiring({
      topology: "single-1gang",
      s1Top: false,
      s2Top: true,
      midCross: false,
      s1BTop: false,
      s2BTop: true,
      faultNeutralSwitched: false,
    });
    expect(singleOff.lampALit).toBe(false);
    expect(singleOff.lampAHasLivePotential).toBe(false);

    const twoWayOff = evaluateSwitchWiring({
      topology: "two-way-1gang",
      s1Top: true,
      s2Top: false,
      midCross: false,
      s1BTop: false,
      s2BTop: true,
      faultNeutralSwitched: false,
    });
    expect(twoWayOff.lampALit).toBe(false);
    expect(twoWayOff.travelerA1TopLive).toBe(true);
    expect(twoWayOff.travelerA1BotLive).toBe(false);
  });

  it("evaluates multi-way-3loc intermediate crossover switch and two-way-2gang independent channels", () => {
    const midStraightOff = evaluateSwitchWiring({
      topology: "multi-way-3loc",
      s1Top: true,
      s2Top: false,
      midCross: false,
      s1BTop: false,
      s2BTop: true,
      faultNeutralSwitched: false,
    });
    expect(midStraightOff.lampALit).toBe(false);
    expect(midStraightOff.travelerA2TopLive).toBe(true);

    const midCrossOn = evaluateSwitchWiring({
      topology: "multi-way-3loc",
      s1Top: true,
      s2Top: false,
      midCross: true,
      s1BTop: false,
      s2BTop: true,
      faultNeutralSwitched: false,
    });
    expect(midCrossOn.lampALit).toBe(true);
    expect(midCrossOn.travelerA2TopLive).toBe(false);
    expect(midCrossOn.travelerA2BotLive).toBe(true);

    const twoGang = evaluateSwitchWiring({
      topology: "two-way-2gang",
      s1Top: true,
      s2Top: true,
      midCross: false,
      s1BTop: true,
      s2BTop: false,
      faultNeutralSwitched: false,
    });
    expect(twoGang.lampALit).toBe(true);
    expect(twoGang.lampBLit).toBe(false);
    expect(twoGang.lampBHasLivePotential).toBe(false);
    expect(twoGang.conduitSegments.some((seg) => seg.wireCount >= 4)).toBe(true);
  });

  it("flags live lamp socket hazard when neutral is mistakenly wired into switches", () => {
    const fault = evaluateSwitchWiring({
      topology: "two-way-2gang",
      s1Top: true,
      s2Top: false,
      midCross: false,
      s1BTop: false,
      s2BTop: true,
      faultNeutralSwitched: true,
    });

    expect(fault.lampALit).toBe(false);
    expect(fault.lampBLit).toBe(false);
    expect(fault.lampAHasLivePotential).toBe(true);
    expect(fault.lampBHasLivePotential).toBe(true);
    expect(fault.overallSeverity).toBe("danger");
    expect(fault.alerts.some((a) => a.level === "danger" && a.id === "fault-neutral-switched")).toBe(true);
  });
});
