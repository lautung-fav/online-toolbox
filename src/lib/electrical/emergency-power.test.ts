import { describe, expect, it } from "vitest";
import {
  BATTERY_BACKUP_PRESETS,
  DIESEL_GENERATOR_PRESETS,
  UPS_EPS_PRESETS,
  solveBatteryBackupSizing,
  solveDieselGeneratorSizing,
  solveUpsEpsSizing,
} from "./emergency-power";

describe("solveUpsEpsSizing", () => {
  it("computes single-unit UPS nominal capacity, recommended standard kVA, and DC bus power", () => {
    // PL = 80 kW, cosφ = 0.9, margin = 80% -> S_req = 80 / (0.9 * 0.8) = 111.11 kVA -> 120 kVA
    const res = solveUpsEpsSizing({
      systemType: "ups",
      activeLoadKw: 80,
      outputPowerFactor: 0.9,
      loadMarginRatePct: 80,
      topology: "single",
      nActiveUnits: 1,
      inverterEfficiency: 0.94,
      epsMaxMotorKw: 0,
      epsMotorStartingMultiplier: 6,
      epsInverterOverloadRatio: 1.2,
    });

    expect(res.valid).toBe(true);
    expect(res.requiredTotalKva).toBeCloseTo(111.11, 2);
    expect(res.perUnitMinKva).toBeCloseTo(111.11, 2);
    expect(res.totalUnits).toBe(1);
    expect(res.recommendedUnitKva).toBe(120);
    expect(res.totalInstalledKva).toBe(120);
    // Load rate = 80 / (120 * 0.9) = 74.07%
    expect(res.normalLoadRatePct).toBeCloseTo(74.1, 1);
    expect(res.faultLoadRatePct).toBeCloseTo(74.1, 1);
    // DC bus power at actual load = 80 / 0.94 = 85.11 kW
    expect(res.dcBusPowerKw).toBeCloseTo(85.11, 2);
    expect(res.overallSeverity).toBe("ok");
  });

  it("computes N+1 parallel redundancy and 2N dual-bus sizing accurately", () => {
    // PL = 180 kW, cosφ = 0.9, margin = 80% -> S_req = 250 kVA
    // N+1 with N=2 -> perUnitMin = 125 kVA -> 160 kVA per unit, totalUnits = 3 (480 kVA installed)
    const nPlusOne = solveUpsEpsSizing({
      systemType: "ups",
      activeLoadKw: 180,
      outputPowerFactor: 0.9,
      loadMarginRatePct: 80,
      topology: "n-plus-1",
      nActiveUnits: 2,
      inverterEfficiency: 0.95,
      epsMaxMotorKw: 0,
      epsMotorStartingMultiplier: 6,
      epsInverterOverloadRatio: 1.2,
    });

    expect(nPlusOne.valid).toBe(true);
    expect(nPlusOne.perUnitMinKva).toBeCloseTo(125, 2);
    expect(nPlusOne.totalUnits).toBe(3);
    expect(nPlusOne.activeUnits).toBe(2);
    expect(nPlusOne.recommendedUnitKva).toBe(160);
    // Normal (3 units share 180 kW): 180 / (3 * 160 * 0.9) = 41.7%
    expect(nPlusOne.normalLoadRatePct).toBeCloseTo(41.7, 1);
    // N-1 fault (2 units carry 180 kW): 180 / (2 * 160 * 0.9) = 62.5%
    expect(nPlusOne.faultLoadRatePct).toBeCloseTo(62.5, 1);

    const dualBus = solveUpsEpsSizing({
      systemType: "ups",
      activeLoadKw: 180,
      outputPowerFactor: 0.9,
      loadMarginRatePct: 80,
      topology: "dual-bus",
      nActiveUnits: 2,
      inverterEfficiency: 0.95,
      epsMaxMotorKw: 0,
      epsMotorStartingMultiplier: 6,
      epsInverterOverloadRatio: 1.2,
    });

    expect(dualBus.valid).toBe(true);
    expect(dualBus.perUnitMinKva).toBeCloseTo(250, 2);
    expect(dualBus.totalUnits).toBe(2);
    expect(dualBus.activeUnits).toBe(1);
    expect(dualBus.recommendedUnitKva).toBe(250);
    // Normal dual-bus 50/50 split: 180 / (2 * 250 * 0.9) = 40.0%
    expect(dualBus.normalLoadRatePct).toBeCloseTo(40.0, 1);
    // Single-bus fault (1 bus carries 180 kW): 180 / (250 * 0.9) = 80.0%
    expect(dualBus.faultLoadRatePct).toBeCloseTo(80.0, 1);
  });

  it("checks EPS motor starting surge overload and flags danger when exceeding inverter overload limit", () => {
    // EPS 60 kW total, max motor 30 kW with 6x DOL starting -> surge peak = 30 + 30*6 = 210 kW
    // Single EPS 80 kVA * 0.8 = 64 kW rated, 1.2x overload = 76.8 kW < 210 kW -> danger!
    const epsDanger = solveUpsEpsSizing({
      systemType: "eps",
      activeLoadKw: 60,
      outputPowerFactor: 0.8,
      loadMarginRatePct: 80,
      topology: "single",
      nActiveUnits: 1,
      inverterEfficiency: 0.92,
      epsMaxMotorKw: 30,
      epsMotorStartingMultiplier: 6,
      epsInverterOverloadRatio: 1.2,
    });

    expect(epsDanger.valid).toBe(true);
    expect(epsDanger.epsStartingPeakKw).toBeCloseTo(210, 1);
    expect(epsDanger.epsOverloadCompliant).toBe(false);
    expect(epsDanger.overallSeverity).toBe("danger");
    expect(epsDanger.alerts.some((a) => a.id === "eps-motor-surge-overload" && a.level === "danger")).toBe(true);

    // With VFD / soft-start multiplier 1.2x -> peak = 30 + 30*1.2 = 66 kW <= 80*0.8*1.2 = 96 kW (at 100 kVA)
    const epsOk = solveUpsEpsSizing({
      systemType: "eps",
      activeLoadKw: 60,
      outputPowerFactor: 0.8,
      loadMarginRatePct: 80,
      topology: "single",
      nActiveUnits: 1,
      inverterEfficiency: 0.92,
      epsMaxMotorKw: 30,
      epsMotorStartingMultiplier: 1.2,
      epsInverterOverloadRatio: 1.2,
    });

    expect(epsOk.valid).toBe(true);
    expect(epsOk.epsStartingPeakKw).toBeCloseTo(66, 1);
    expect(epsOk.epsOverloadCompliant).toBe(true);
    expect(epsOk.overallSeverity).not.toBe("danger");
  });

  it("rejects invalid parameters and validates all presets", () => {
    const badMotor = solveUpsEpsSizing({
      systemType: "eps",
      activeLoadKw: 40,
      outputPowerFactor: 0.8,
      loadMarginRatePct: 80,
      topology: "single",
      nActiveUnits: 1,
      inverterEfficiency: 0.92,
      epsMaxMotorKw: 50,
      epsMotorStartingMultiplier: 2,
      epsInverterOverloadRatio: 1.2,
    });
    expect(badMotor.valid).toBe(false);
    expect(badMotor.overallSeverity).toBe("danger");

    const badZero = solveUpsEpsSizing({
      systemType: "ups",
      activeLoadKw: 0,
      outputPowerFactor: 0.9,
      loadMarginRatePct: 80,
      topology: "single",
      nActiveUnits: 1,
      inverterEfficiency: 0.94,
      epsMaxMotorKw: 0,
      epsMotorStartingMultiplier: 6,
      epsInverterOverloadRatio: 1.2,
    });
    expect(badZero.valid).toBe(false);

    expect(UPS_EPS_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of UPS_EPS_PRESETS) {
      expect(solveUpsEpsSizing(preset.data).valid).toBe(true);
    }
  });
});

describe("solveBatteryBackupSizing (Empirical Ah + 25°C temp & aging dual correction)", () => {
  it("applies C10/C3/C1 temperature coefficients at 25°C reference and aging reserve 1.10-1.25", () => {
    // 40 kW, 480 V DC, η=0.94, T=1 h, Kdis=0.75, 15°C, C1 (0.01/°C) -> Kt=0.90, Kage=1.25
    // Idc = 40000 / (480 * 0.94) = 88.6525 A
    // C_req = 88.6525 * 1 / (0.75 * 0.90) * 1.25 = 164.17 Ah -> 1 string -> 200 Ah, 40×12V
    const c1Cold = solveBatteryBackupSizing({
      loadPowerKw: 40,
      dcVoltageV: 480,
      inverterEfficiency: 0.94,
      backupHours: 1,
      cellNominalVoltage: 12,
      dischargeRate: "C1",
      ambientTempC: 15,
      agingFactor: 1.25,
      dischargeCapacityFactor: 0.75,
      parallelStrings: 1,
    });

    expect(c1Cold.valid).toBe(true);
    expect(c1Cold.tempCoeffPerC).toBe(0.01);
    expect(c1Cold.effectiveTempFactorKt).toBeCloseTo(0.9, 4);
    expect(c1Cold.dcCurrentA).toBeCloseTo(88.65, 1);
    expect(c1Cold.requiredAh).toBeCloseTo(164.17, 1);
    expect(c1Cold.seriesCount).toBe(40);
    expect(c1Cold.totalBatteryCount).toBe(40);
    expect(c1Cold.recommendedPerStringAh).toBe(200);
    expect(c1Cold.curveProhibitionNotice).toContain("最终块数与型号须以厂家对应 V_end 恒功率放电表为准");
    expect(c1Cold.dlt5044BoundaryNote).toContain("DL/T 5044-2014");

    // Verify C10 (0.006/°C) and C3 (0.008/°C) at 15°C
    const c10 = solveBatteryBackupSizing({
      loadPowerKw: 40,
      dcVoltageV: 480,
      inverterEfficiency: 0.94,
      backupHours: 3,
      cellNominalVoltage: 2,
      dischargeRate: "C10",
      ambientTempC: 15,
      agingFactor: 1.1,
      dischargeCapacityFactor: 0.9,
      parallelStrings: 1,
    });
    expect(c10.tempCoeffPerC).toBe(0.006);
    expect(c10.effectiveTempFactorKt).toBeCloseTo(0.94, 4);
    expect(c10.seriesCount).toBe(240);

    const c3 = solveBatteryBackupSizing({
      loadPowerKw: 40,
      dcVoltageV: 480,
      inverterEfficiency: 0.94,
      backupHours: 2,
      cellNominalVoltage: 2,
      dischargeRate: "C3",
      ambientTempC: 15,
      agingFactor: 1.2,
      dischargeCapacityFactor: 0.85,
      parallelStrings: 2,
    });
    expect(c3.tempCoeffPerC).toBe(0.008);
    expect(c3.effectiveTempFactorKt).toBeCloseTo(0.92, 4);
    expect(c3.totalBatteryCount).toBe(480);
  });

  it("does not downsize capacity above 25°C and warns about elevated temperature aging", () => {
    const warm = solveBatteryBackupSizing({
      loadPowerKw: 50,
      dcVoltageV: 384,
      inverterEfficiency: 0.94,
      backupHours: 0.5,
      cellNominalVoltage: 12,
      dischargeRate: "C1",
      ambientTempC: 35,
      agingFactor: 1.25,
      dischargeCapacityFactor: 0.65,
      parallelStrings: 1,
    });

    expect(warm.valid).toBe(true);
    expect(warm.rawTempFactorKt).toBeCloseTo(1.1, 4);
    expect(warm.effectiveTempFactorKt).toBe(1);
    expect(warm.alerts.some((a) => a.id === "battery-high-temp-cap" && a.level === "warn")).toBe(true);
  });

  it("enforces aging reserve 1.10-1.25, integer series check, and validates all presets", () => {
    const lowAging = solveBatteryBackupSizing({
      loadPowerKw: 40,
      dcVoltageV: 480,
      inverterEfficiency: 0.94,
      backupHours: 1,
      cellNominalVoltage: 12,
      dischargeRate: "C1",
      ambientTempC: 25,
      agingFactor: 1.0,
      dischargeCapacityFactor: 0.75,
      parallelStrings: 1,
    });
    expect(lowAging.valid).toBe(false);
    expect(lowAging.overallSeverity).toBe("danger");

    const highAging = solveBatteryBackupSizing({
      loadPowerKw: 40,
      dcVoltageV: 480,
      inverterEfficiency: 0.94,
      backupHours: 1,
      cellNominalVoltage: 12,
      dischargeRate: "C1",
      ambientTempC: 25,
      agingFactor: 1.4,
      dischargeCapacityFactor: 0.75,
      parallelStrings: 1,
    });
    expect(highAging.valid).toBe(false);

    const nonIntegerVoltage = solveBatteryBackupSizing({
      loadPowerKw: 40,
      dcVoltageV: 400,
      inverterEfficiency: 0.94,
      backupHours: 1,
      cellNominalVoltage: 12,
      dischargeRate: "C1",
      ambientTempC: 25,
      agingFactor: 1.25,
      dischargeCapacityFactor: 0.75,
      parallelStrings: 1,
    });
    expect(nonIntegerVoltage.valid).toBe(false);
    expect(nonIntegerVoltage.alerts.some((a) => a.id === "dc-voltage-non-integer-cells")).toBe(true);

    expect(BATTERY_BACKUP_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of BATTERY_BACKUP_PRESETS) {
      expect(solveBatteryBackupSizing(preset.data).valid).toBe(true);
    }
  });
});

describe("solveDieselGeneratorSizing (GB 51348-2019 §6.1.3)", () => {
  it("computes steady-state derated sizing, SC3, and enforces 20% elevator vs 25% non-elevator redlines", () => {
    // Steady: 240 kW, cosφ=0.85 -> 282.35 kVA, at 85% limit -> 332.18 kVA -> auto steady picks 400 kVA
    // Motor: Pn=75 kW, K=6.5, DOL (C=1.0), Xd'=0.25
    // At 400 kVA: Δu = (6.5 * 1.0 * 75 * 0.25) / 400 = 0.3046875 -> 30.5%
    // With elevator (limit 20%): SC3 = 121.875 / 0.20 = 609.38 kVA -> danger!
    const withElevatorDanger = solveDieselGeneratorSizing({
      steadyActiveKw: 240,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 200,
      ambientTempC: 30,
      customDeratingFactor: 1,
      generatorCapacityMode: "auto-steady",
      selectedGeneratorKva: 400,
      maxMotorKw: 75,
      startingMultiplierK: 6.5,
      startingMethod: "dol",
      hasElevator: true,
      transientReactanceXdPrime: 0.25,
    });

    expect(withElevatorDanger.valid).toBe(true);
    expect(withElevatorDanger.evaluatedGeneratorKva).toBe(400);
    expect(withElevatorDanger.startingMethodFactorC).toBe(1.0);
    expect(withElevatorDanger.allowedDropLimitPct).toBe(20);
    expect(withElevatorDanger.sc3RequiredKva).toBeCloseTo(609.38, 1);
    expect(withElevatorDanger.transientDropPct).toBeCloseTo(30.5, 1);
    expect(withElevatorDanger.voltageDropCompliant).toBe(false);
    expect(withElevatorDanger.overallSeverity).toBe("danger");
    expect(
      withElevatorDanger.alerts.some(
        (a) => a.id === "genset-voltage-drop-redline" && a.level === "danger",
      ),
    ).toBe(true);

    // Boundary between 20% and 25%: Δu = 22.5% (at 500 kVA, Pn=75, K=6, C=1.0, Xd'=0.25 -> 112.5/500 = 22.5%)
    const elevatorFail = solveDieselGeneratorSizing({
      steadyActiveKw: 240,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 200,
      ambientTempC: 30,
      customDeratingFactor: 1,
      generatorCapacityMode: "custom",
      selectedGeneratorKva: 500,
      maxMotorKw: 75,
      startingMultiplierK: 6,
      startingMethod: "dol",
      hasElevator: true,
      transientReactanceXdPrime: 0.25,
    });
    expect(elevatorFail.transientDropPct).toBeCloseTo(22.5, 1);
    expect(elevatorFail.voltageDropCompliant).toBe(false);
    expect(elevatorFail.overallSeverity).toBe("danger");

    const noElevatorPass = solveDieselGeneratorSizing({
      steadyActiveKw: 240,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 200,
      ambientTempC: 30,
      customDeratingFactor: 1,
      generatorCapacityMode: "custom",
      selectedGeneratorKva: 500,
      maxMotorKw: 75,
      startingMultiplierK: 6,
      startingMethod: "dol",
      hasElevator: false,
      transientReactanceXdPrime: 0.25,
    });
    expect(noElevatorPass.allowedDropLimitPct).toBe(25);
    expect(noElevatorPass.transientDropPct).toBeCloseTo(22.5, 1);
    expect(noElevatorPass.voltageDropCompliant).toBe(true);
    expect(noElevatorPass.overallSeverity).not.toBe("danger");

    // Without elevator > 25% still triggers danger
    const noElevatorDanger = solveDieselGeneratorSizing({
      steadyActiveKw: 240,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 200,
      ambientTempC: 30,
      customDeratingFactor: 1,
      generatorCapacityMode: "custom",
      selectedGeneratorKva: 400,
      maxMotorKw: 75,
      startingMultiplierK: 6,
      startingMethod: "dol",
      hasElevator: false,
      transientReactanceXdPrime: 0.25,
    });
    expect(noElevatorDanger.transientDropPct).toBeCloseTo(28.1, 1);
    expect(noElevatorDanger.voltageDropCompliant).toBe(false);
    expect(noElevatorDanger.overallSeverity).toBe("danger");
  });

  it("applies Y-Δ and autotransformer 50%/65%/80% starting factors and altitude/temp derating", () => {
    // Same 400 kVA genset + 75 kW motor with Y-Δ (C=0.33) -> Δu = 30.47% * 0.33 = 10.05% <= 20%
    const yDelta = solveDieselGeneratorSizing({
      steadyActiveKw: 240,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 200,
      ambientTempC: 30,
      customDeratingFactor: 1,
      generatorCapacityMode: "auto-steady",
      selectedGeneratorKva: 400,
      maxMotorKw: 75,
      startingMultiplierK: 6.5,
      startingMethod: "y-delta",
      hasElevator: true,
      transientReactanceXdPrime: 0.25,
    });
    expect(yDelta.startingMethodFactorC).toBe(0.33);
    expect(yDelta.transientDropPct).toBeCloseTo(10.1, 1);
    expect(yDelta.voltageDropCompliant).toBe(true);
    expect(yDelta.startingMethodComparison).toHaveLength(5);

    const auto50 = solveDieselGeneratorSizing({
      ...yDelta.startingMethodComparison ? {
        steadyActiveKw: 240,
        steadyPowerFactor: 0.85,
        steadyLoadLimitPct: 85,
        deratingMode: "standard-env" as const,
        altitudeM: 2500, // (2500-1000)/100 * 1% = 15% derating -> factor 0.85
        ambientTempC: 45, // (45-40)/5 * 2% = 2% derating -> total factor 0.83
        customDeratingFactor: 0.8,
        generatorCapacityMode: "auto-steady" as const,
        selectedGeneratorKva: 400,
        maxMotorKw: 75,
        startingMultiplierK: 6.5,
        startingMethod: "autotransformer-50" as const,
        hasElevator: true,
        transientReactanceXdPrime: 0.25,
      } : ({} as never),
    });
    expect(auto50.startingMethodFactorC).toBe(0.25);
    expect(auto50.envDeratingFactor).toBeCloseTo(0.83, 2);
    expect(auto50.steadyRequiredKva!).toBeGreaterThan(390);
    expect(auto50.evaluatedGeneratorKva).toBeGreaterThanOrEqual(400);

    const auto65 = solveDieselGeneratorSizing({
      steadyActiveKw: 200,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "custom",
      altitudeM: 0,
      ambientTempC: 25,
      customDeratingFactor: 0.9,
      generatorCapacityMode: "custom",
      selectedGeneratorKva: 500,
      maxMotorKw: 55,
      startingMultiplierK: 6,
      startingMethod: "autotransformer-65",
      hasElevator: false,
      transientReactanceXdPrime: 0.25,
    });
    expect(auto65.startingMethodFactorC).toBe(0.42);
    expect(auto65.envDeratingFactor).toBe(0.9);

    const auto80 = solveDieselGeneratorSizing({
      steadyActiveKw: 200,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "custom",
      altitudeM: 0,
      ambientTempC: 25,
      customDeratingFactor: 0.9,
      generatorCapacityMode: "custom",
      selectedGeneratorKva: 500,
      maxMotorKw: 55,
      startingMultiplierK: 6,
      startingMethod: "autotransformer-80",
      hasElevator: false,
      transientReactanceXdPrime: 0.25,
    });
    expect(auto80.startingMethodFactorC).toBe(0.64);
  });

  it("rejects invalid inputs and validates all diesel generator presets", () => {
    const invalid = solveDieselGeneratorSizing({
      steadyActiveKw: -10,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 200,
      ambientTempC: 30,
      customDeratingFactor: 1,
      generatorCapacityMode: "auto-steady",
      selectedGeneratorKva: 400,
      maxMotorKw: 50,
      startingMultiplierK: 6,
      startingMethod: "dol",
      hasElevator: true,
      transientReactanceXdPrime: 0.25,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.overallSeverity).toBe("danger");

    expect(DIESEL_GENERATOR_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of DIESEL_GENERATOR_PRESETS) {
      expect(solveDieselGeneratorSizing(preset.data).valid).toBe(true);
    }
  });
});
