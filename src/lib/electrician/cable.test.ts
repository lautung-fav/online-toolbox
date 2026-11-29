import { describe, expect, it } from "vitest";
import {
  CABLE_AMPACITY_PRESETS,
  CABLE_OD_CATALOG,
  CONDUIT_SPECS,
  CONDUIT_TRAY_PRESETS,
  STANDARD_CABLE_SIZES,
  TRAY_SPECS,
  VOLTAGE_DROP_PRESETS,
  solveCableAmpacity,
  solveConduitTrayFill,
  solveVoltageDrop,
  type CableAmpacityInput,
  type VoltageDropInput,
} from "./cable";

describe("solveCableAmpacity", () => {
  it("looks up GB/T 16895.6-2014 30°C baseline ampacity accurately across copper/aluminum, PVC/XLPE, and B1/C/E", () => {
    // 铜芯 PVC 2.5 mm² 单相(2载流) B1 穿管 30°C 1回路 -> Itab = 24 A
    const cuPvcSingleB1 = solveCableAmpacity({
      mode: "by-size",
      phase: "single",
      currentA: 16,
      sizeMm2: 2.5,
      material: "copper",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: true,
    });
    expect(cuPvcSingleB1.valid).toBe(true);
    expect(cuPvcSingleB1.activeRow?.iTab).toBe(24);
    expect(cuPvcSingleB1.activeRow?.iZ).toBe(24);
    expect(cuPvcSingleB1.activeRow?.legacy25C).toBe(27);
    expect(cuPvcSingleB1.activeRow?.awgApprox).toContain("14");
    expect(cuPvcSingleB1.overallSeverity).toBe("ok");

    // 铜芯 PVC 3 载流 B1 25°C 旧表对照值与 Table 1.4 严格对齐
    const cuPvcThreeB1 = solveCableAmpacity({
      mode: "by-size",
      phase: "three",
      currentA: 25,
      sizeMm2: 4,
      material: "copper",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: true,
    });
    expect(cuPvcThreeB1.valid).toBe(true);
    const expectedThreeLegacy25C = new Map<number, number | null>([
      [1.5, 17],
      [2.5, 24],
      [4, 31],
      [6, 41],
      [10, 57],
      [16, 73],
      [25, 95],
      [35, 125],
      [50, null],
    ]);
    for (const [size, expectedLegacy] of expectedThreeLegacy25C) {
      const row = cuPvcThreeB1.allRows.find((r) => r.sizeMm2 === size);
      expect(row?.legacy25C).toBe(expectedLegacy);
    }

    // 铜芯 XLPE 25 mm² 三相(3载流) E 桥架 35°C 2回路 -> Itab = 127, k1 = 0.96, k2 = 0.88
    const cuXlpeThreeE = solveCableAmpacity({
      mode: "by-size",
      phase: "three",
      currentA: 80.4,
      sizeMm2: 25,
      material: "copper",
      insulation: "xlpe",
      method: "E",
      ambientC: 35,
      circuits: 2,
      showLegacy25C: false,
    });
    expect(cuXlpeThreeE.valid).toBe(true);
    expect(cuXlpeThreeE.k1).toBe(0.96);
    expect(cuXlpeThreeE.k2).toBe(0.88);
    expect(cuXlpeThreeE.activeRow?.iTab).toBe(127);
    // 127 * 0.96 * 0.88 = 107.2896 -> 107.3 A
    expect(cuXlpeThreeE.activeRow?.iZ).toBeCloseTo(107.3, 1);
    expect(cuXlpeThreeE.alerts.some((a) => a.id === "xlpe-terminal" && a.level === "warn")).toBe(true);
  });

  it("selects minimum compliant section by current and skips Al < 10 mm² and unlisted cells", () => {
    // 单相 29.5 A 铜芯 PVC B1 30°C 1回路：4 mm² (32 A) >= 29.5 A -> 推荐 4 mm²
    const byCurrent = solveCableAmpacity({
      mode: "by-current",
      phase: "single",
      currentA: 29.5,
      sizeMm2: 1.5,
      material: "copper",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: false,
    });
    expect(byCurrent.valid).toBe(true);
    expect(byCurrent.recommended?.sizeMm2).toBe(4);
    expect(byCurrent.recommended?.iZ).toBe(32);

    // 铝芯 按电流 20 A 选择：尽管 4 mm² 载流 25 A，但按 GB 50054-2011 固定敷设必须跳过 < 10 mm²，推荐 10 mm²
    const alMin10 = solveCableAmpacity({
      mode: "by-current",
      phase: "single",
      currentA: 20,
      sizeMm2: 10,
      material: "aluminum",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: false,
    });
    expect(alMin10.valid).toBe(true);
    expect(alMin10.recommended?.sizeMm2).toBe(10);
    expect(alMin10.alerts.some((a) => a.id === "al-min-10-note" && a.level === "warn")).toBe(true);
  });

  it("never interpolates unlisted standard cells and flags GB 50054 Al < 10 mm² ban in by-size mode", () => {
    // 铝芯 XLPE 三相 E 桥架 16 mm² -> 规范未列示 (null)，严禁插值
    const alXlpeGap = solveCableAmpacity({
      mode: "by-size",
      phase: "three",
      currentA: 55,
      sizeMm2: 16,
      material: "aluminum",
      insulation: "xlpe",
      method: "E",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: false,
    });
    expect(alXlpeGap.valid).toBe(true);
    expect(alXlpeGap.activeRow?.iTab).toBeNull();
    expect(alXlpeGap.activeRow?.iZ).toBeNull();
    expect(alXlpeGap.activeRow?.status).toBe("unlisted");
    expect(alXlpeGap.overallSeverity).toBe("danger");
    expect(alXlpeGap.alerts.some((a) => a.id === "unlisted-cell" && a.level === "danger")).toBe(true);

    // 铝芯 XLPE 1.5~10 mm² 全为空表位；单相 150~240 mm² 为空表位
    for (const smallSize of [1.5, 2.5, 4, 6, 10]) {
      const res = solveCableAmpacity({
        mode: "by-size",
        phase: "three",
        currentA: 20,
        sizeMm2: smallSize,
        material: "aluminum",
        insulation: "xlpe",
        method: "B1",
        ambientC: 30,
        circuits: 1,
        showLegacy25C: false,
      });
      expect(res.activeRow?.iTab).toBeNull();
      expect(res.activeRow?.status).toBe("unlisted");
    }
    for (const bigSingleAlXlpe of [150, 185, 240]) {
      const res = solveCableAmpacity({
        mode: "by-size",
        phase: "single",
        currentA: 100,
        sizeMm2: bigSingleAlXlpe,
        material: "aluminum",
        insulation: "xlpe",
        method: "B1",
        ambientC: 30,
        circuits: 1,
        showLegacy25C: false,
      });
      expect(res.activeRow?.iTab).toBeNull();
      expect(res.activeRow?.status).toBe("unlisted");
    }

    // 铝芯 PVC 4 mm² 固定敷设 -> 虽有 IEC 原表值 25 A，但触发 GB 50054-2011 禁用红线
    const alUnder10 = solveCableAmpacity({
      mode: "by-size",
      phase: "single",
      currentA: 18,
      sizeMm2: 4,
      material: "aluminum",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: false,
    });
    expect(alUnder10.activeRow?.iTab).toBe(25);
    expect(alUnder10.activeRow?.status).toBe("al-prohibited");
    expect(alUnder10.overallSeverity).toBe("danger");
    expect(alUnder10.alerts.some((a) => a.id === "al-under-10-error" && a.level === "danger")).toBe(true);
  });

  it("alerts when current exceeds 240 mm² single-run capacity, handles grouping >= 4, and validates presets & bad inputs", () => {
    const over240 = solveCableAmpacity({
      mode: "by-current",
      phase: "three",
      currentA: 650,
      sizeMm2: 240,
      material: "copper",
      insulation: "pvc",
      method: "B1",
      ambientC: 40,
      circuits: 4,
      showLegacy25C: false,
    });
    expect(over240.valid).toBe(true);
    expect(over240.recommended).toBeNull();
    expect(over240.overallSeverity).toBe("danger");
    expect(over240.alerts.some((a) => a.id === "exceed-240" && a.level === "danger")).toBe(true);
    expect(over240.alerts.some((a) => a.id === "bundle-k2" && a.level === "warn")).toBe(true);

    const badCurrent = solveCableAmpacity({
      mode: "by-current",
      phase: "single",
      currentA: 0,
      sizeMm2: 2.5,
      material: "copper",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: false,
    });
    expect(badCurrent.valid).toBe(false);
    expect(badCurrent.overallSeverity).toBe("danger");

    expect(STANDARD_CABLE_SIZES).toHaveLength(15);
    expect(CABLE_AMPACITY_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of CABLE_AMPACITY_PRESETS) {
      const res = solveCableAmpacity(preset.data as CableAmpacityInput);
      expect(res.valid).toBe(true);
    }
  });
});

describe("solveVoltageDrop", () => {
  it("computes forward voltage drop with 70°C vs 20°C resistivity, load-moment C comparison, and strict 3% / 5% alert tiers", () => {
    const base: VoltageDropInput = {
      mode: "forward",
      phase: "single",
      voltageV: 220,
      material: "copper",
      tempMode: "70C",
      loadMode: "by-current",
      currentA: 20,
      powerKw: 4.4,
      powerFactor: 1,
      lengthM: 60,
      sizeMm2: 10,
      maxDropPct: 3,
    };

    // S = 10 mm² -> ΔU = 5.4 V, 2.45% <= 3% -> ok
    const okCase = solveVoltageDrop(base);
    expect(okCase.valid).toBe(true);
    expect(okCase.reactanceEnabled).toBe(false);
    expect(okCase.reactancePerKm).toBe(0);
    expect(okCase.dropVolts).toBeCloseTo(5.4, 2);
    expect(okCase.dropPct).toBeCloseTo(2.45, 2);
    expect(okCase.loadMomentConstantC).toBe(12.8);
    expect(okCase.loadMomentDropPct).toBeCloseTo(2.06, 2);
    expect(okCase.overallSeverity).toBe("ok");

    // S = 6 mm² -> ΔU = 9.0 V, 4.09% in (3%, 5%] -> warn
    const warnCase = solveVoltageDrop({ ...base, sizeMm2: 6 });
    expect(warnCase.dropVolts).toBeCloseTo(9.0, 2);
    expect(warnCase.dropPct).toBeCloseTo(4.09, 2);
    expect(warnCase.overallSeverity).toBe("warn");

    // 切 20°C 常温电阻率 (0.0175) -> ΔU = 7.0 V, 3.18%
    const coldCase = solveVoltageDrop({ ...base, sizeMm2: 6, tempMode: "20C" });
    expect(coldCase.resistivity).toBe(0.0175);
    expect(coldCase.dropVolts).toBeCloseTo(7.0, 2);
    expect(coldCase.dropPct).toBeCloseTo(3.18, 2);

    // S = 4 mm² -> ΔU = 13.5 V, 6.14% > 5% -> danger
    const dangerCase = solveVoltageDrop({ ...base, sizeMm2: 4 });
    expect(dangerCase.dropVolts).toBeCloseTo(13.5, 2);
    expect(dangerCase.dropPct).toBeCloseTo(6.14, 2);
    expect(dangerCase.overallSeverity).toBe("danger");
  });

  it("automatically enables X0 = 0.08 Ω/km when S >= 35 mm² and supports reverse minimum-section selection", () => {
    // 三相 380V, Cu 70°C, 120 A, 120 m, S = 50 mm², cosφ = 0.85 -> 启用 X0 = 0.08 Ω/km
    const forwardLarge = solveVoltageDrop({
      mode: "forward",
      phase: "three",
      voltageV: 380,
      material: "copper",
      tempMode: "70C",
      loadMode: "by-current",
      currentA: 120,
      powerKw: 67.13,
      powerFactor: 0.85,
      lengthM: 120,
      sizeMm2: 50,
      maxDropPct: 3,
    });
    expect(forwardLarge.valid).toBe(true);
    expect(forwardLarge.reactanceEnabled).toBe(true);
    expect(forwardLarge.reactancePerKm).toBe(0.08);
    expect(forwardLarge.dropVolts).toBeCloseTo(10.59, 2);
    expect(forwardLarge.dropPct).toBeCloseTo(2.79, 2);
    expect(forwardLarge.loadMomentConstantC).toBe(77);
    expect(forwardLarge.overallSeverity).toBe("ok");

    // 反算最小截面（按功率 45 kW, 150 m, cosφ 0.90, 目标 <= 3% -> 50 mm²）
    const reverse = solveVoltageDrop({
      mode: "reverse",
      phase: "three",
      voltageV: 380,
      material: "copper",
      tempMode: "70C",
      loadMode: "by-power",
      currentA: 0,
      powerKw: 45,
      powerFactor: 0.9,
      lengthM: 150,
      sizeMm2: 16,
      maxDropPct: 3,
    });
    expect(reverse.valid).toBe(true);
    expect(reverse.selectedSizeMm2).toBe(50);
    expect(reverse.reactanceEnabled).toBe(true);
    expect(reverse.dropPct).toBeLessThanOrEqual(3);
    expect(reverse.overallSeverity).toBe("ok");
  });

  it("enforces GB 50054 Al < 10 mm² ban, rejects invalid inputs, and validates all presets", () => {
    const alSmall = solveVoltageDrop({
      mode: "forward",
      phase: "three",
      voltageV: 380,
      material: "aluminum",
      tempMode: "70C",
      loadMode: "by-current",
      currentA: 15,
      powerKw: 8,
      powerFactor: 0.85,
      lengthM: 20,
      sizeMm2: 6,
      maxDropPct: 3,
    });
    expect(alSmall.valid).toBe(true);
    expect(alSmall.overallSeverity).toBe("danger");
    expect(alSmall.alerts.some((a) => a.id === "al-under-10-error")).toBe(true);

    const badLength = solveVoltageDrop({
      mode: "forward",
      phase: "single",
      voltageV: 220,
      material: "copper",
      tempMode: "70C",
      loadMode: "by-current",
      currentA: 10,
      powerKw: 2,
      powerFactor: 0.9,
      lengthM: 0,
      sizeMm2: 4,
      maxDropPct: 3,
    });
    expect(badLength.valid).toBe(false);
    expect(badLength.overallSeverity).toBe("danger");

    expect(VOLTAGE_DROP_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of VOLTAGE_DROP_PRESETS) {
      const res = solveVoltageDrop(preset.data);
      expect(res.valid).toBe(true);
    }
  });
});

describe("solveConduitTrayFill", () => {
  it("computes conduit fill rate, supports mixed multi-cable rows and manual OD overrides, and recommends min conduit size", () => {
    // DN20 (inner 16.8 mm, area = 221.67 mm²) 穿 3 根 BV 2.5 (OD 3.6 mm -> 30.54 mm², 13.78%)
    const res = solveConduitTrayFill({
      racewayKind: "conduit",
      conduitMaterial: "pvc",
      conduitId: "dn20",
      trayService: "power",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [
        { id: "r1", specId: "bv-2.5", quantity: 2, customOdMm: null, isPeOnly: false },
        { id: "r2", specId: "bv-2.5", quantity: 1, customOdMm: null, isPeOnly: true },
      ],
    });
    expect(res.valid).toBe(true);
    expect(res.maxFillPct).toBe(40);
    expect(res.totalCableCount).toBe(3);
    expect(res.totalLiveConductors).toBe(2);
    expect(res.fillPct).toBeCloseTo(13.78, 1);
    expect(res.recommendedRacewayId).toBe("dn16");
    expect(res.overallSeverity).toBe("ok");
    expect(res.alerts.some((a) => a.id === "conduit-bundling-derate")).toBe(false);

    // 手动覆写厂家实测外径
    const overridden = solveConduitTrayFill({
      racewayKind: "conduit",
      conduitMaterial: "pvc",
      conduitId: "dn16",
      trayService: "power",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [
        { id: "r1", specId: "bv-2.5", quantity: 4, customOdMm: 4.5, isPeOnly: false },
      ],
    });
    expect(overridden.valid).toBe(true);
    expect(overridden.resolvedRows[0]?.isOverridden).toBe(true);
    expect(overridden.resolvedRows[0]?.effectiveOdMm).toBe(4.5);
    // 4 * pi * 2.25^2 = 63.617 mm², DN16 area 132.73 mm² -> 47.93% > 40%
    expect(overridden.fillPct).toBeCloseTo(47.93, 1);
    expect(overridden.overallSeverity).toBe("danger");
    expect(overridden.alerts.some((a) => a.id === "conduit-bundling-derate" && a.level === "warn")).toBe(true);
  });

  it("triggers eddy-current danger alert for single AC conductor in closed steel conduit, and distinguishes multi-core or PVC", () => {
    const steelSingleAc = solveConduitTrayFill({
      racewayKind: "conduit",
      conduitMaterial: "steel",
      conduitId: "dn25",
      trayService: "power",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [{ id: "r1", specId: "bv-16", quantity: 1, customOdMm: null }],
    });
    expect(steelSingleAc.valid).toBe(true);
    expect(steelSingleAc.overallSeverity).toBe("danger");
    expect(steelSingleAc.alerts.some((a) => a.id === "steel-single-ac-eddy" && a.level === "danger")).toBe(true);

    // 多芯电缆单根穿钢管不会产生单芯涡流问题
    const steelMultiCore = solveConduitTrayFill({
      racewayKind: "conduit",
      conduitMaterial: "steel",
      conduitId: "dn32",
      trayService: "power",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [{ id: "r1", specId: "yjv-3x4", quantity: 1, customOdMm: null }],
    });
    expect(steelMultiCore.alerts.some((a) => a.id === "steel-single-ac-eddy")).toBe(false);
  });

  it("applies 40% power vs 50% control fill limits in tray mode, rejects bad rows, and validates catalog/presets", () => {
    // 100x50 (5000 mm²) 桥架放 4 根 OD=26.76 mm (~562.4 mm²/根 -> 2250 mm² -> 45%)
    const powerTray = solveConduitTrayFill({
      racewayKind: "tray",
      conduitMaterial: "pvc",
      conduitId: "dn20",
      trayService: "power",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [{ id: "r1", specId: "yjv-4x35", quantity: 4, customOdMm: 26.76 }],
    });
    expect(powerTray.valid).toBe(true);
    expect(powerTray.maxFillPct).toBe(40);
    expect(powerTray.fillPct).toBeCloseTo(45, 0);
    expect(powerTray.overallSeverity).toBe("danger");
    expect(powerTray.recommendedRacewayId).toBe("100x75");

    const controlTray = solveConduitTrayFill({
      racewayKind: "tray",
      conduitMaterial: "pvc",
      conduitId: "dn20",
      trayService: "control",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [{ id: "r1", specId: "kvv-4x1.5", quantity: 32, customOdMm: 9.5 }],
    });
    expect(controlTray.valid).toBe(true);
    expect(controlTray.maxFillPct).toBe(50);
    // 32 * pi * 4.75^2 = 2268.2 mm² / 5000 = 45.36% (<= 50%, > 42.5% -> warn)
    expect(controlTray.fillPct).toBeCloseTo(45.36, 1);
    expect(controlTray.overallSeverity).toBe("warn");

    const emptyRows = solveConduitTrayFill({
      racewayKind: "conduit",
      conduitMaterial: "pvc",
      conduitId: "dn20",
      trayService: "power",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [],
    });
    expect(emptyRows.valid).toBe(false);
    expect(emptyRows.overallSeverity).toBe("danger");

    const customOdRow = solveConduitTrayFill({
      racewayKind: "conduit",
      conduitMaterial: "pvc",
      conduitId: "dn25",
      trayService: "power",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [{ id: "c1", specId: "custom", quantity: 2, customOdMm: 8.5, isSingleCoreOverride: true }],
    });
    expect(customOdRow.valid).toBe(true);
    expect(customOdRow.resolvedRows[0]?.effectiveOdMm).toBe(8.5);
    expect(customOdRow.resolvedRows[0]?.isOverridden).toBe(true);

    const invalidQty = solveConduitTrayFill({
      racewayKind: "conduit",
      conduitMaterial: "pvc",
      conduitId: "dn25",
      trayService: "power",
      trayId: "100x50",
      isAcCircuit: true,
      rows: [{ id: "c1", specId: "bv-2.5", quantity: 0, customOdMm: null }],
    });
    expect(invalidQty.valid).toBe(false);

    expect(CONDUIT_SPECS.length).toBeGreaterThanOrEqual(6);
    expect(TRAY_SPECS.length).toBeGreaterThanOrEqual(8);
    expect(CABLE_OD_CATALOG.length).toBeGreaterThanOrEqual(15);
    expect(CONDUIT_TRAY_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of CONDUIT_TRAY_PRESETS) {
      const res = solveConduitTrayFill(preset.data);
      expect(res.valid).toBe(true);
    }
  });
});
