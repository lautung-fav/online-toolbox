import { describe, expect, it } from "vitest";
import {
  DYN11_CATALOG_CAPACITIES_KVA,
  LV_EARTH_FAULT_PRESETS,
  SHORT_CIRCUIT_PRESETS,
  THERMAL_STABILITY_PRESETS,
  solveLvEarthFaultLoop,
  solveShortCircuitCurrent,
  solveThermalStabilitySizing,
} from "./short-circuit";

describe("solveShortCircuitCurrent (GB/T 15544.1 Sj=100 MVA)", () => {
  it("computes F1 high-voltage bus per-unit reactances, Ik3, Ik2, ip, Sk, and shares", () => {
    const res = solveShortCircuitCurrent({
      hvVoltageKv: 10,
      faultBus: "F1",
      upstreamMva: 250,
      hvLineLengthKm: 1.5,
      hvLineX0OhmPerKm: 0.08,
      transformerKva: 1000,
      ukPercent: 4.5,
      lvLineLengthM: 0,
      lvLineX0OhmPerKm: 0.08,
      voltageFactorC: 1.05,
      impulseFactorKappa: 1.8,
      hasHvSwitchFuseCombo: true,
    });

    expect(res.valid).toBe(true);
    expect(res.baseCapacityMva).toBe(100);
    expect(res.baseVoltageKv).toBe(10.5);
    expect(res.baseCurrentKa).toBeCloseTo(5.5, 2);
    expect(res.xSysPu).toBeCloseTo(0.4, 3);
    expect(res.xHvLinePu).toBeCloseTo(0.1088, 3);
    expect(res.xTotalPu).toBeCloseTo(0.5088, 3);

    expect(res.ik3Ka).toBeCloseTo(10.81, 1);
    expect(res.ik2Ka).toBeCloseTo(9.36, 1);
    expect(res.ipKa).toBeCloseTo(27.51, 1);
    expect(res.skMva).toBeCloseTo(196.54, 0);

    // Zero HV feeder length at F1 with c=1.05 must reproduce upstream Sd without double-multiplying 1.05
    const f1Direct = solveShortCircuitCurrent({
      hvVoltageKv: 10,
      faultBus: "F1",
      upstreamMva: 250,
      hvLineLengthKm: 0,
      hvLineX0OhmPerKm: 0.08,
      transformerKva: 1000,
      ukPercent: 4.5,
      lvLineLengthM: 0,
      lvLineX0OhmPerKm: 0.08,
      voltageFactorC: 1.05,
      impulseFactorKappa: 1.8,
      hasHvSwitchFuseCombo: false,
    });
    expect(f1Direct.skMva).toBeCloseTo(250, 1);

    const includedShares = res.reactanceShares
      .filter((row) => row.includedInFault)
      .reduce((sum, row) => sum + row.sharePct, 0);
    expect(includedShares).toBeCloseTo(100, 1);
    expect(res.alerts.some((a) => a.id === "hv-fuse-transfer-current")).toBe(true);
  });

  it("computes F2 0.4 kV bus short-circuit current including transformer and LV feeder reactance", () => {
    const res = solveShortCircuitCurrent({
      hvVoltageKv: 10,
      faultBus: "F2",
      upstreamMva: 250,
      hvLineLengthKm: 1.5,
      hvLineX0OhmPerKm: 0.08,
      transformerKva: 1000,
      ukPercent: 4.5,
      lvLineLengthM: 0,
      lvLineX0OhmPerKm: 0.08,
      voltageFactorC: 1.05,
      impulseFactorKappa: 1.3,
      hasHvSwitchFuseCombo: false,
    });

    expect(res.valid).toBe(true);
    expect(res.baseVoltageKv).toBe(0.4);
    expect(res.baseCurrentKa).toBeCloseTo(144.34, 1);
    expect(res.xTransPu).toBeCloseTo(4.5, 3);
    expect(res.xTotalPu).toBeCloseTo(5.0088, 3);
    expect(res.ik3Ka).toBeCloseTo(30.26, 1);
    expect(res.ik2Ka).toBeCloseTo(26.2, 1);
    expect(res.ipKa).toBeCloseTo(55.63, 1);
    expect(res.skMva).toBeCloseTo(20.96, 1);

    // Adding 16 m of LV cable (0.08 Ω/km) at 0.4 kV adds 0.08 * 0.016 * 100 / 0.16 = 0.80 p.u.
    const withLvLine = solveShortCircuitCurrent({
      hvVoltageKv: 10,
      faultBus: "F2",
      upstreamMva: 250,
      hvLineLengthKm: 1.5,
      hvLineX0OhmPerKm: 0.08,
      transformerKva: 1000,
      ukPercent: 4.5,
      lvLineLengthM: 16,
      lvLineX0OhmPerKm: 0.08,
      voltageFactorC: 1.05,
      impulseFactorKappa: 1.3,
      hasHvSwitchFuseCombo: false,
    });
    expect(withLvLine.xLvLinePu).toBeCloseTo(0.8, 3);
    expect(withLvLine.ik3Ka!).toBeLessThan(res.ik3Ka!);
  });

  it("supports 6/20/35 kV levels, voltage factors 1.00/1.05/1.10, presets, and rejects invalid parameters", () => {
    const res35 = solveShortCircuitCurrent({
      hvVoltageKv: 35,
      faultBus: "F1",
      upstreamMva: 500,
      hvLineLengthKm: 5,
      hvLineX0OhmPerKm: 0.35,
      transformerKva: 2500,
      ukPercent: 6.5,
      lvLineLengthM: 0,
      lvLineX0OhmPerKm: 0.08,
      voltageFactorC: 1.1,
      impulseFactorKappa: 1.85,
      hasHvSwitchFuseCombo: false,
    });
    expect(res35.valid).toBe(true);
    expect(res35.baseVoltageKv).toBe(37);

    const invalid = solveShortCircuitCurrent({
      hvVoltageKv: 10,
      faultBus: "F2",
      upstreamMva: 0,
      hvLineLengthKm: -1,
      hvLineX0OhmPerKm: 0.08,
      transformerKva: 1000,
      ukPercent: 4.5,
      lvLineLengthM: 0,
      lvLineX0OhmPerKm: 0.08,
      voltageFactorC: 1.05,
      impulseFactorKappa: 2.5,
      hasHvSwitchFuseCombo: false,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.overallSeverity).toBe("danger");

    expect(SHORT_CIRCUIT_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of SHORT_CIRCUIT_PRESETS) {
      expect(solveShortCircuitCurrent(preset.data).valid).toBe(true);
    }
  });
});

describe("solveLvEarthFaultLoop (0.4 kV R+jX complex loop impedance)", () => {
  it("computes complex impedance R+jX (never ignoring LV resistance), Ik(1), and sensitivity ratio in TN-S", () => {
    const res = solveLvEarthFaultLoop({
      earthingSystem: "TN-S",
      transformerSourceMode: "dyn11-catalog",
      transformerKva: 1000,
      customRtMohm: 1.17,
      customXtMohm: 7.1,
      phaseMaterial: "copper",
      phaseSizeMm2: 16,
      peMaterial: "copper",
      peSizeMm2: 16,
      lineLengthM: 80,
      loopX0MohmPerM: 0.1,
      instantTripCurrentA: 630,
      minSensitivityRatio: 1.3,
      maxDisconnectionTimeS: 0.4,
      raOhm: 4,
      rbOhm: 4,
      rcdIdnMa: 30,
    });

    expect(res.valid).toBe(true);
    // R_T(1000kVA S20) ≈ 1.17 mΩ, X_T ≈ 7.10 mΩ
    // R_ph = 22.5 * 80 / 16 = 112.5 mΩ, R_pe = 112.5 mΩ -> R_total ≈ 226.17 mΩ
    // X_line = 0.1 * 80 = 8.0 mΩ -> X_total ≈ 15.10 mΩ
    // |Zs| = sqrt(226.17^2 + 15.10^2) ≈ 226.67 mΩ -> Ik(1) = 220000 / 226.67 ≈ 970.6 A
    expect(res.rTotalMohm).toBeCloseTo(226.17, 0);
    expect(res.xTotalMohm).toBeCloseTo(15.1, 1);
    expect(res.zsMohm).toBeCloseTo(226.67, 0);
    expect(res.ik1A).toBeCloseTo(970.6, 0);
    expect(res.sensitivityRatio).toBeCloseTo(970.6 / 630, 2); // ~1.54 >= 1.3
    expect(res.disconnectionCompliant).toBe(true);
    expect(res.overallSeverity).toBe("ok");

    // Proves resistance dominates LV loop: pure reactance would vastly overestimate Ik(1)
    expect(res.ik1PureReactanceA!).toBeGreaterThan(res.ik1A! * 10);
  });

  it("flags danger when sensitivity ratio < 1.0 or when TN-C-S PEN section violates minimum", () => {
    const tooLong = solveLvEarthFaultLoop({
      earthingSystem: "TN-S",
      transformerSourceMode: "dyn11-catalog",
      transformerKva: 630,
      customRtMohm: 1.81,
      customXtMohm: 11.29,
      phaseMaterial: "copper",
      phaseSizeMm2: 4,
      peMaterial: "copper",
      peSizeMm2: 4,
      lineLengthM: 120,
      loopX0MohmPerM: 0.1,
      instantTripCurrentA: 320,
      minSensitivityRatio: 1.3,
      maxDisconnectionTimeS: 0.4,
      raOhm: 4,
      rbOhm: 4,
      rcdIdnMa: 30,
    });
    expect(tooLong.valid).toBe(true);
    expect(tooLong.sensitivityRatio!).toBeLessThan(1.0);
    expect(tooLong.disconnectionCompliant).toBe(false);
    expect(tooLong.overallSeverity).toBe("danger");

    const smallPen = solveLvEarthFaultLoop({
      earthingSystem: "TN-C-S",
      transformerSourceMode: "custom",
      transformerKva: 630,
      customRtMohm: 1.8,
      customXtMohm: 11.3,
      phaseMaterial: "copper",
      phaseSizeMm2: 6,
      peMaterial: "copper",
      peSizeMm2: 6,
      lineLengthM: 30,
      loopX0MohmPerM: 0.1,
      instantTripCurrentA: 200,
      minSensitivityRatio: 1.3,
      maxDisconnectionTimeS: 5.0,
      raOhm: 4,
      rbOhm: 4,
      rcdIdnMa: 30,
    });
    expect(smallPen.overallSeverity).toBe("danger");
    expect(smallPen.alerts.some((a) => a.id === "tncs-pen-min-section")).toBe(true);
  });

  it("handles TT earthing with Ra + Rb earth return and Ra*IΔn <= 50V RCD check", () => {
    const ttOk = solveLvEarthFaultLoop({
      earthingSystem: "TT",
      transformerSourceMode: "dyn11-catalog",
      transformerKva: 400,
      customRtMohm: 3.25,
      customXtMohm: 15.67,
      phaseMaterial: "copper",
      phaseSizeMm2: 16,
      peMaterial: "copper",
      peSizeMm2: 16,
      lineLengthM: 60,
      loopX0MohmPerM: 0.1,
      instantTripCurrentA: 320,
      minSensitivityRatio: 1.3,
      maxDisconnectionTimeS: 0.4,
      raOhm: 4,
      rbOhm: 4,
      rcdIdnMa: 100,
    });
    expect(ttOk.valid).toBe(true);
    expect(ttOk.zsMohm!).toBeGreaterThan(8000);
    expect(ttOk.ik1A!).toBeLessThan(30);
    expect(ttOk.touchVoltageV).toBeCloseTo(0.4, 2);
    expect(ttOk.disconnectionCompliant).toBe(true);

    const ttTouchDanger = solveLvEarthFaultLoop({
      earthingSystem: "TT",
      transformerSourceMode: "dyn11-catalog",
      transformerKva: 400,
      customRtMohm: 3.25,
      customXtMohm: 15.67,
      phaseMaterial: "copper",
      phaseSizeMm2: 16,
      peMaterial: "copper",
      peSizeMm2: 16,
      lineLengthM: 60,
      loopX0MohmPerM: 0.1,
      instantTripCurrentA: 320,
      minSensitivityRatio: 1.3,
      maxDisconnectionTimeS: 0.4,
      raOhm: 120,
      rbOhm: 4,
      rcdIdnMa: 500,
    });
    expect(ttTouchDanger.touchVoltageV).toBeCloseTo(60, 1);
    expect(ttTouchDanger.disconnectionCompliant).toBe(false);
    expect(ttTouchDanger.overallSeverity).toBe("danger");

    expect(LV_EARTH_FAULT_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of LV_EARTH_FAULT_PRESETS) {
      expect(solveLvEarthFaultLoop(preset.data).valid).toBe(true);
    }
    expect(DYN11_CATALOG_CAPACITIES_KVA.length).toBeGreaterThanOrEqual(10);
    for (const cap of DYN11_CATALOG_CAPACITIES_KVA) {
      const res = solveLvEarthFaultLoop({
        ...LV_EARTH_FAULT_PRESETS[0].data,
        transformerSourceMode: "dyn11-catalog",
        transformerKva: cap,
      });
      expect(res.valid).toBe(true);
      expect(res.rTransMohm).toBeGreaterThan(0);
      expect(res.xTransMohm).toBeGreaterThan(0);
    }
  });
});

describe("solveThermalStabilitySizing (GB 50217-2018 / GB 50054-2011)", () => {
  it("computes S_min and rounds up to standard GB nominal cross-section for XLPE and PVC", () => {
    // 25 kA, 0.3 s, Cu XLPE (C=143): S_min = 25000 * sqrt(0.3) / 143 = 95.75 mm² -> rounds up to 120 mm²
    const xlpe = solveThermalStabilitySizing({
      faultCurrentKa: 25,
      durationS: 0.3,
      material: "copper",
      insulation: "xlpe",
      customC: 143,
      protectionType: "breaker",
      fuseRatedCurrentA: 63,
      cableAmpacityA: 300,
      endMinFaultCurrentA: 3000,
    });
    expect(xlpe.valid).toBe(true);
    expect(xlpe.blockedNonAdiabatic).toBe(false);
    expect(xlpe.effectiveC).toBe(143);
    expect(xlpe.pvcLargeSectionSwitched).toBe(false);
    expect(xlpe.minSectionMm2).toBeCloseTo(95.75, 1);
    expect(xlpe.recommendedSectionMm2).toBe(120);
    expect(xlpe.thermalExemption.exempt).toBe(false);

    // 20 kA, 0.5 s, Al XLPE (C=94): S_min = 20000 * sqrt(0.5) / 94 = 150.45 mm² -> rounds up to 185 mm²
    const alXlpe = solveThermalStabilitySizing({
      faultCurrentKa: 20,
      durationS: 0.5,
      material: "aluminum",
      insulation: "xlpe",
      customC: 94,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 250,
      endMinFaultCurrentA: 2000,
    });
    expect(alXlpe.effectiveC).toBe(94);
    expect(alXlpe.minSectionMm2).toBeCloseTo(150.45, 1);
    expect(alXlpe.recommendedSectionMm2).toBe(185);
  });

  it("automatically switches PVC >300 mm² to C=103 (Cu) / C=68 (Al)", () => {
    // Cu PVC: 38 kA, 1.0 s -> 38000 / 115 = 330.4 > 300 -> switches to C=103 -> 38000 / 103 = 368.93 mm² -> 400 mm²
    const cuLargePvc = solveThermalStabilitySizing({
      faultCurrentKa: 38,
      durationS: 1.0,
      material: "copper",
      insulation: "pvc",
      customC: 115,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 400,
      endMinFaultCurrentA: 5000,
    });
    expect(cuLargePvc.pvcLargeSectionSwitched).toBe(true);
    expect(cuLargePvc.effectiveC).toBe(103);
    expect(cuLargePvc.minSectionMm2).toBeCloseTo(368.93, 1);
    expect(cuLargePvc.recommendedSectionMm2).toBe(400);

    // Al PVC: 25 kA, 1.0 s -> 25000 / 76 = 328.9 > 300 -> switches to C=68 -> 25000 / 68 = 367.65 mm² -> 400 mm²
    const alLargePvc = solveThermalStabilitySizing({
      faultCurrentKa: 25,
      durationS: 1.0,
      material: "aluminum",
      insulation: "pvc",
      customC: 76,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 300,
      endMinFaultCurrentA: 5000,
    });
    expect(alLargePvc.pvcLargeSectionSwitched).toBe(true);
    expect(alLargePvc.effectiveC).toBe(68);
    expect(alLargePvc.minSectionMm2).toBeCloseTo(367.65, 1);
    expect(alLargePvc.recommendedSectionMm2).toBe(400);
  });

  it("triggers non-adiabatic danger block when t > 5 s and rejects mineral-pvc aluminum", () => {
    const nonAdiabatic = solveThermalStabilitySizing({
      faultCurrentKa: 10,
      durationS: 5.5,
      material: "copper",
      insulation: "xlpe",
      customC: 143,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 200,
      endMinFaultCurrentA: 2000,
    });
    expect(nonAdiabatic.valid).toBe(false);
    expect(nonAdiabatic.blockedNonAdiabatic).toBe(true);
    expect(nonAdiabatic.minSectionMm2).toBeNull();
    expect(nonAdiabatic.recommendedSectionMm2).toBeNull();
    expect(nonAdiabatic.overallSeverity).toBe("danger");
    expect(nonAdiabatic.alerts.some((a) => a.id === "non-adiabatic-blocked" && a.level === "danger")).toBe(true);

    // Boundary t = 5.0 s is allowed
    const boundary5s = solveThermalStabilitySizing({
      faultCurrentKa: 10,
      durationS: 5.0,
      material: "copper",
      insulation: "xlpe",
      customC: 143,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 200,
      endMinFaultCurrentA: 2000,
    });
    expect(boundary5s.valid).toBe(true);
    expect(boundary5s.blockedNonAdiabatic).toBe(false);

    // Mineral-pvc with aluminum is invalid
    const mineralAl = solveThermalStabilitySizing({
      faultCurrentKa: 10,
      durationS: 0.3,
      material: "aluminum",
      insulation: "mineral-pvc",
      customC: 115,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 200,
      endMinFaultCurrentA: 2000,
    });
    expect(mineralAl.valid).toBe(false);
    expect(mineralAl.overallSeverity).toBe("danger");
  });

  it("evaluates GB 50217-2018 §3.6.7 fuse thermal stability exemptions and custom C", () => {
    const currentLimitingFuse = solveThermalStabilitySizing({
      faultCurrentKa: 15,
      durationS: 0.2,
      material: "copper",
      insulation: "xlpe",
      customC: 143,
      protectionType: "current-limiting-fuse",
      fuseRatedCurrentA: 125,
      cableAmpacityA: 150,
      endMinFaultCurrentA: 1200,
    });
    expect(currentLimitingFuse.thermalExemption.exempt).toBe(true);

    const fuse60A = solveThermalStabilitySizing({
      faultCurrentKa: 10,
      durationS: 0.2,
      material: "copper",
      insulation: "pvc",
      customC: 115,
      protectionType: "non-limiting-fuse",
      fuseRatedCurrentA: 60,
      cableAmpacityA: 80,
      endMinFaultCurrentA: 500,
    });
    expect(fuse60A.thermalExemption.exempt).toBe(true);

    const fuseCond2 = solveThermalStabilitySizing({
      faultCurrentKa: 10,
      durationS: 0.2,
      material: "copper",
      insulation: "pvc",
      customC: 115,
      protectionType: "non-limiting-fuse",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 50,
      endMinFaultCurrentA: 600,
    });
    // 100 <= 2.5*50 (125) and 600 > 5*100 (500) -> exempt
    expect(fuseCond2.thermalExemption.exempt).toBe(true);

    const customC = solveThermalStabilitySizing({
      faultCurrentKa: 30,
      durationS: 0.5,
      material: "copper",
      insulation: "custom",
      customC: 176,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 300,
      endMinFaultCurrentA: 3000,
    });
    expect(customC.effectiveC).toBe(176);
    expect(customC.minSectionMm2).toBeCloseTo((30000 * Math.SQRT1_2) / 176, 1);

    expect(THERMAL_STABILITY_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of THERMAL_STABILITY_PRESETS) {
      expect(solveThermalStabilitySizing(preset.data).valid).toBe(true);
    }
  });
});


