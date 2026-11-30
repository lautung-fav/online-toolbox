import {
  clampNumber,
  formatEngineeringNumber,
  overallAlertSeverity,
  parseNonNegativeNumber,
  parseNumberInRange,
  parsePositiveNumber,
  parseUnitFactor,
  roundTo,
  type AlertLevel,
  type EngineeringAlert,
  type PresetItem,
} from "@/lib/engineering/common";

// ============================================================================
// 1. UPS/EPS 容量选型与冗余校核（ups-eps-sizing）
// ============================================================================

export type EmergencySystemType = "ups" | "eps";
export type UpsEpsTopology = "single" | "n-plus-1" | "dual-bus";

export const STANDARD_UPS_EPS_CAPACITIES_KVA = [
  10, 15, 20, 30, 40, 50, 60, 80, 100, 120, 160, 200, 250, 300, 400, 500, 600, 800, 1000, 1200,
] as const;

export interface UpsEpsSizingInput {
  readonly systemType: EmergencySystemType;
  readonly activeLoadKw: number;
  readonly outputPowerFactor: number;
  readonly loadMarginRatePct: number;
  readonly topology: UpsEpsTopology;
  readonly nActiveUnits: number;
  readonly inverterEfficiency: number;
  readonly epsMaxMotorKw: number;
  readonly epsMotorStartingMultiplier: number;
  readonly epsInverterOverloadRatio: number;
}

export interface UpsEpsTopologyRow {
  readonly topology: UpsEpsTopology;
  readonly label: string;
  readonly unitConfig: string;
  readonly perUnitKva: number | null;
  readonly totalInstalledKva: number | null;
  readonly normalLoadRatePct: number | null;
  readonly singleFaultLoadRatePct: number | null;
}

export interface UpsEpsSizingResult {
  readonly valid: boolean;
  readonly systemType: EmergencySystemType;
  readonly requiredTotalKva: number | null;
  readonly perUnitMinKva: number | null;
  readonly activeUnits: number;
  readonly totalUnits: number;
  readonly recommendedUnitKva: number | null;
  readonly totalInstalledKva: number | null;
  readonly normalLoadRatePct: number | null;
  readonly faultLoadRatePct: number | null;
  readonly dcBusPowerKw: number | null;
  readonly ratedDcBusPowerKw: number | null;
  readonly epsStartingPeakKw: number | null;
  readonly epsOverloadCapacityKw: number | null;
  readonly epsSurgeRatio: number | null;
  readonly epsOverloadCompliant: boolean | null;
  readonly topologyComparison: readonly UpsEpsTopologyRow[];
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const UPS_EPS_PRESETS: readonly PresetItem<UpsEpsSizingInput>[] = [
  {
    id: "datacenter-n-plus-1",
    label: "数据机房 N+1 并联高频 UPS",
    tag: "180 kW · 2+1 冗余 · cosφ=0.9",
    note: "关键信息机房：高频机输出 cosφ=0.9，按 N=2 承担全载+1 台冗余校核单机标准容量",
    data: {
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
    },
  },
  {
    id: "hospital-dual-bus",
    label: "医院核心机房 2N 双总线 UPS",
    tag: "120 kW · 2N 双总线 · 2×100%",
    note: "双总线各自独立配置全额容量，任一母线故障时另一总线承担 100% 关键负荷",
    data: {
      systemType: "ups",
      activeLoadKw: 120,
      outputPowerFactor: 0.9,
      loadMarginRatePct: 80,
      topology: "dual-bus",
      nActiveUnits: 2,
      inverterEfficiency: 0.94,
      epsMaxMotorKw: 0,
      epsMotorStartingMultiplier: 6,
      epsInverterOverloadRatio: 1.2,
    },
  },
  {
    id: "fire-lighting-eps",
    label: "应急照明与疏散指示 EPS（单机）",
    tag: "45 kW · EPS · cosφ=0.8",
    note: "纯应急照明/疏散负荷（无大功率电机冲击），按工频/专用 EPS 0.8 输出功率因数校核",
    data: {
      systemType: "eps",
      activeLoadKw: 45,
      outputPowerFactor: 0.8,
      loadMarginRatePct: 80,
      topology: "single",
      nActiveUnits: 1,
      inverterEfficiency: 0.92,
      epsMaxMotorKw: 0,
      epsMotorStartingMultiplier: 1.5,
      epsInverterOverloadRatio: 1.2,
    },
  },
  {
    id: "fire-pump-eps-vfd",
    label: "消防风机变频启动 EPS",
    tag: "75 kW · 30 kW 风机 1.3× 软起",
    note: "含 30 kW 消防排烟风机采用变频/软起动（1.3 倍冲击），校核 EPS 逆变器短时过载裕度",
    data: {
      systemType: "eps",
      activeLoadKw: 75,
      outputPowerFactor: 0.8,
      loadMarginRatePct: 80,
      topology: "single",
      nActiveUnits: 1,
      inverterEfficiency: 0.92,
      epsMaxMotorKw: 30,
      epsMotorStartingMultiplier: 1.3,
      epsInverterOverloadRatio: 1.2,
    },
  },
];

function pickStandardCapacityKva(requiredKva: number): number | null {
  for (const cap of STANDARD_UPS_EPS_CAPACITIES_KVA) {
    if (cap >= requiredKva - 1e-9) return cap;
  }
  return null;
}

function buildTopologyRow(
  topology: UpsEpsTopology,
  activeLoadKw: number,
  outputPowerFactor: number,
  requiredTotalKva: number,
  nActiveUnits: number,
): UpsEpsTopologyRow {
  if (topology === "single") {
    const unitKva = pickStandardCapacityKva(requiredTotalKva);
    const loadRate =
      unitKva !== null ? (activeLoadKw / (unitKva * outputPowerFactor)) * 100 : null;
    return {
      topology,
      label: "单机运行 (1N)",
      unitConfig: "1 台",
      perUnitKva: unitKva,
      totalInstalledKva: unitKva,
      normalLoadRatePct: loadRate !== null ? roundTo(loadRate, 1) : null,
      singleFaultLoadRatePct: loadRate !== null ? roundTo(loadRate, 1) : null,
    };
  }

  if (topology === "n-plus-1") {
    const safeN = Math.max(1, nActiveUnits);
    const unitKva = pickStandardCapacityKva(requiredTotalKva / safeN);
    const totalUnits = safeN + 1;
    const normalRate =
      unitKva !== null ? (activeLoadKw / (totalUnits * unitKva * outputPowerFactor)) * 100 : null;
    const faultRate =
      unitKva !== null ? (activeLoadKw / (safeN * unitKva * outputPowerFactor)) * 100 : null;
    return {
      topology,
      label: `并联冗余 (${safeN}+1)`,
      unitConfig: `${totalUnits} 台（${safeN} 用 1 备）`,
      perUnitKva: unitKva,
      totalInstalledKva: unitKva !== null ? unitKva * totalUnits : null,
      normalLoadRatePct: normalRate !== null ? roundTo(normalRate, 1) : null,
      singleFaultLoadRatePct: faultRate !== null ? roundTo(faultRate, 1) : null,
    };
  }

  const unitKva = pickStandardCapacityKva(requiredTotalKva);
  const normalRate =
    unitKva !== null ? (activeLoadKw / (2 * unitKva * outputPowerFactor)) * 100 : null;
  const faultRate =
    unitKva !== null ? (activeLoadKw / (unitKva * outputPowerFactor)) * 100 : null;
  return {
    topology: "dual-bus",
    label: "双总线 (2N)",
    unitConfig: "2 套独立主机",
    perUnitKva: unitKva,
    totalInstalledKva: unitKva !== null ? unitKva * 2 : null,
    normalLoadRatePct: normalRate !== null ? roundTo(normalRate, 1) : null,
    singleFaultLoadRatePct: faultRate !== null ? roundTo(faultRate, 1) : null,
  };
}

/** 依据 DL/T 5044-2014 与工程选型口径核算 UPS/EPS 标称容量、冗余负载率、直流侧功率与 EPS 电机启动过载裕度。 */
export function solveUpsEpsSizing(input: UpsEpsSizingInput): UpsEpsSizingResult {
  const activeLoadKw = parsePositiveNumber(input.activeLoadKw);
  const outputPowerFactor = parseNumberInRange(input.outputPowerFactor, 0.5, 1);
  const loadMarginRatePct = parseNumberInRange(input.loadMarginRatePct, 20, 100);
  const inverterEfficiency = parseNumberInRange(input.inverterEfficiency, 0.5, 1);
  const nUnitsParsed = parseNumberInRange(input.nActiveUnits, 1, 16);
  const epsMaxMotorKw = parseNonNegativeNumber(input.epsMaxMotorKw);
  const epsMultiplier = parseNumberInRange(input.epsMotorStartingMultiplier, 1, 12);
  const epsOverloadRatio = parseNumberInRange(input.epsInverterOverloadRatio, 1, 3);

  const invalidResult = (title: string, detail: string): UpsEpsSizingResult => ({
    valid: false,
    systemType: input.systemType,
    requiredTotalKva: null,
    perUnitMinKva: null,
    activeUnits: 1,
    totalUnits: 1,
    recommendedUnitKva: null,
    totalInstalledKva: null,
    normalLoadRatePct: null,
    faultLoadRatePct: null,
    dcBusPowerKw: null,
    ratedDcBusPowerKw: null,
    epsStartingPeakKw: null,
    epsOverloadCapacityKw: null,
    epsSurgeRatio: null,
    epsOverloadCompliant: null,
    topologyComparison: [],
    alerts: [{ id: "invalid-ups-eps-input", level: "danger", title, detail }],
    overallSeverity: "danger",
  });

  if (
    activeLoadKw === null ||
    outputPowerFactor === null ||
    loadMarginRatePct === null ||
    inverterEfficiency === null ||
    nUnitsParsed === null ||
    epsMaxMotorKw === null ||
    epsMultiplier === null ||
    epsOverloadRatio === null
  ) {
    return invalidResult(
      "输入参数越界或无效",
      "请确认负载有功 > 0、0.5 ≤ cosφ ≤ 1.0、20% ≤ 负载率裕度 ≤ 100%、0.5 ≤ 逆变效率 ≤ 1.0。",
    );
  }

  const nActive = Math.max(1, Math.round(nUnitsParsed));
  if (input.systemType === "eps" && epsMaxMotorKw > activeLoadKw) {
    return invalidResult(
      "EPS 单台电机功率大于总负载",
      `最大单台电机功率 ${epsMaxMotorKw} kW 不得大于总计算有功负载 ${activeLoadKw} kW。`,
    );
  }

  const kLoad = loadMarginRatePct / 100;
  const requiredTotalKva = activeLoadKw / (outputPowerFactor * kLoad);

  const activeUnits = input.topology === "n-plus-1" ? nActive : 1;
  const totalUnits =
    input.topology === "n-plus-1" ? nActive + 1 : input.topology === "dual-bus" ? 2 : 1;
  const perUnitMinKva = requiredTotalKva / activeUnits;
  const recommendedUnitKva = pickStandardCapacityKva(perUnitMinKva);
  const totalInstalledKva = recommendedUnitKva !== null ? recommendedUnitKva * totalUnits : null;

  const normalLoadRatePct =
    totalInstalledKva !== null
      ? (activeLoadKw / (totalInstalledKva * outputPowerFactor)) * 100
      : null;
  const faultLoadRatePct =
    recommendedUnitKva !== null
      ? (activeLoadKw / (activeUnits * recommendedUnitKva * outputPowerFactor)) * 100
      : null;

  const dcBusPowerKw = activeLoadKw / inverterEfficiency;
  const ratedDcBusPowerKw =
    recommendedUnitKva !== null
      ? (activeUnits * recommendedUnitKva * outputPowerFactor) / inverterEfficiency
      : null;

  let epsStartingPeakKw: number | null = null;
  let epsOverloadCapacityKw: number | null = null;
  let epsSurgeRatio: number | null = null;
  let epsOverloadCompliant: boolean | null = null;

  const alerts: EngineeringAlert[] = [];

  if (recommendedUnitKva === null) {
    alerts.push({
      id: "ups-eps-exceeds-single-catalog",
      level: "warn",
      title: "单台所需容量超出 1200 kVA 常规单机档位",
      detail: `单台最低计算容量 ${formatEngineeringNumber(perUnitMinKva, 1)} kVA，建议改用多台并联（N+1）或拆分子系统供电。`,
    });
  }

  if (input.systemType === "eps") {
    const nonMotorBaseKw = activeLoadKw - epsMaxMotorKw;
    epsStartingPeakKw = nonMotorBaseKw + epsMaxMotorKw * epsMultiplier;

    if (recommendedUnitKva !== null) {
      const epsActiveRatedKw = activeUnits * recommendedUnitKva * outputPowerFactor;
      epsOverloadCapacityKw = epsActiveRatedKw * epsOverloadRatio;
      epsSurgeRatio = epsStartingPeakKw / epsActiveRatedKw;
      epsOverloadCompliant = epsStartingPeakKw <= epsOverloadCapacityKw + 1e-9;

      if (!epsOverloadCompliant) {
        alerts.push({
          id: "eps-motor-surge-overload",
          level: "danger",
          title: "EPS 电机启动冲击超逆变器过载能力",
          detail: `启动瞬时冲击需求 ${formatEngineeringNumber(epsStartingPeakKw, 1)} kW（${formatEngineeringNumber(epsSurgeRatio, 2)}× 额定有功）超过逆变器允许过载上限 ${formatEngineeringNumber(epsOverloadCapacityKw, 1)} kW，存在过流切旁路风险；建议改用变频/软起动或放大 EPS 容量。`,
        });
      } else if (epsSurgeRatio > 1.0) {
        alerts.push({
          id: "eps-motor-short-overload",
          level: "warn",
          title: "EPS 电机启动进入短时过载区间",
          detail: `启动冲击需 ${formatEngineeringNumber(epsStartingPeakKw, 1)} kW（${formatEngineeringNumber(epsSurgeRatio, 2)}× 额定），虽在 ${epsOverloadRatio}× 允许值内，仍须核对厂家逆变器过载持续时间曲线。`,
        });
      } else {
        alerts.push({
          id: "eps-motor-surge-ok",
          level: "ok",
          title: "EPS 电机启动冲击满足逆变器裕度",
          detail: `启动峰值 ${formatEngineeringNumber(epsStartingPeakKw, 1)} kW 未超过额定有功输出 ${formatEngineeringNumber(epsActiveRatedKw, 1)} kW。`,
        });
      }
    }
  } else {
    alerts.push({
      id: "ups-sizing-ok",
      level: "ok",
      title:
        input.topology === "single"
          ? "单机 UPS 选型完成"
          : input.topology === "n-plus-1"
            ? `N+1 并联冗余（${nActive}+1）校核完成`
            : "2N 双总线独立冗余校核完成",
      detail: `蓄电池直流侧实际满载需求功率约 ${formatEngineeringNumber(dcBusPowerKw, 1)} kW，可带入蓄电池组估算工具进一步核算后备容量。`,
    });
  }

  if (loadMarginRatePct > 85) {
    alerts.push({
      id: "ups-high-load-margin",
      level: "warn",
      title: "设定负载率裕度偏高（>85%）",
      detail: "长期运行负载率建议控制在 70%–80% 以内，避免谐波畸变或扩容裕度不足。",
    });
  }

  const topologyComparison: UpsEpsTopologyRow[] = [
    buildTopologyRow("single", activeLoadKw, outputPowerFactor, requiredTotalKva, nActive),
    buildTopologyRow("n-plus-1", activeLoadKw, outputPowerFactor, requiredTotalKva, nActive),
    buildTopologyRow("dual-bus", activeLoadKw, outputPowerFactor, requiredTotalKva, nActive),
  ];

  return {
    valid: true,
    systemType: input.systemType,
    requiredTotalKva: roundTo(requiredTotalKva, 2),
    perUnitMinKva: roundTo(perUnitMinKva, 2),
    activeUnits,
    totalUnits,
    recommendedUnitKva,
    totalInstalledKva,
    normalLoadRatePct: normalLoadRatePct !== null ? roundTo(normalLoadRatePct, 1) : null,
    faultLoadRatePct: faultLoadRatePct !== null ? roundTo(faultLoadRatePct, 1) : null,
    dcBusPowerKw: roundTo(dcBusPowerKw, 2),
    ratedDcBusPowerKw: ratedDcBusPowerKw !== null ? roundTo(ratedDcBusPowerKw, 2) : null,
    epsStartingPeakKw: epsStartingPeakKw !== null ? roundTo(epsStartingPeakKw, 2) : null,
    epsOverloadCapacityKw: epsOverloadCapacityKw !== null ? roundTo(epsOverloadCapacityKw, 2) : null,
    epsSurgeRatio: epsSurgeRatio !== null ? roundTo(epsSurgeRatio, 2) : null,
    epsOverloadCompliant,
    topologyComparison,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 2. 蓄电池组容量与后备时间估算（battery-backup-sizing）
// ============================================================================

export type BatteryCellVoltage = 2 | 12;
export type BatteryDischargeRate = "C10" | "C3" | "C1";

export const BATTERY_TEMP_COEFFICIENTS: Readonly<Record<BatteryDischargeRate, number>> = {
  C10: 0.006,
  C3: 0.008,
  C1: 0.01,
};

export const STANDARD_BATTERY_AH_12V = [24, 38, 65, 100, 120, 150, 200, 250] as const;
export const STANDARD_BATTERY_AH_2V = [
  100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 2500, 3000,
] as const;

export const BATTERY_CURVE_PROHIBITION_NOTICE =
  "严禁虚构或线性插值拟合不同品牌蓄电池恒功率放电曲线；本计算采用经验安时法与温度/老化双修正给出初选范围，最终块数与型号须以厂家对应 V_end 恒功率放电表为准。" as const;

export const BATTERY_DLT5044_BOUNDARY_NOTE =
  "适用边界：本工具面向 UPS/EPS 单时段后备时间初估；变电站/配电所直流屏多阶梯事故冲击负荷须按 DL/T 5044-2014 阶梯容量换算系数法核算（不纳入本工具）。" as const;

export interface BatteryBackupSizingInput {
  readonly loadPowerKw: number;
  readonly dcVoltageV: number;
  readonly inverterEfficiency: number;
  readonly backupHours: number;
  readonly cellNominalVoltage: BatteryCellVoltage;
  readonly dischargeRate: BatteryDischargeRate;
  readonly ambientTempC: number;
  readonly agingFactor: number;
  readonly dischargeCapacityFactor: number;
  readonly parallelStrings: number;
}

export interface BatteryBackupSizingResult {
  readonly valid: boolean;
  readonly dcCurrentA: number | null;
  readonly tempCoeffPerC: number;
  readonly rawTempFactorKt: number | null;
  readonly effectiveTempFactorKt: number | null;
  readonly requiredAh: number | null;
  readonly perStringRequiredAh: number | null;
  readonly recommendedPerStringAh: number | null;
  readonly totalRecommendedAh: number | null;
  readonly seriesCount: number | null;
  readonly parallelStrings: number;
  readonly totalBatteryCount: number | null;
  readonly estimatedPowerPerCellW: number | null;
  readonly recommendedEndVoltageNote: string;
  readonly curveProhibitionNotice: string;
  readonly dlt5044BoundaryNote: string;
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const BATTERY_BACKUP_PRESETS: readonly PresetItem<BatteryBackupSizingInput>[] = [
  {
    id: "ups-30min-12v",
    label: "机房 UPS 30 分钟后备（12V 阀控）",
    tag: "80 kW · 384 V · 0.5 h · C1",
    note: "典型数据机房 UPS 短时高倍率后备：2 组并联 12V 蓄电池，环境 20°C，老化系数 1.25",
    data: {
      loadPowerKw: 80,
      dcVoltageV: 384,
      inverterEfficiency: 0.94,
      backupHours: 0.5,
      cellNominalVoltage: 12,
      dischargeRate: "C1",
      ambientTempC: 20,
      agingFactor: 1.25,
      dischargeCapacityFactor: 0.6,
      parallelStrings: 2,
    },
  },
  {
    id: "eps-90min-2v",
    label: "消防应急照明 EPS 90 分钟（2V 电池）",
    tag: "45 kW · 240 V · 1.5 h · C3",
    note: "消防应急照明与疏散指示系统：90 min（1.5 h）后备，120 节 2V 单体串联，15°C 低温修正",
    data: {
      loadPowerKw: 45,
      dcVoltageV: 240,
      inverterEfficiency: 0.92,
      backupHours: 1.5,
      cellNominalVoltage: 2,
      dischargeRate: "C3",
      ambientTempC: 15,
      agingFactor: 1.25,
      dischargeCapacityFactor: 0.8,
      parallelStrings: 1,
    },
  },
  {
    id: "eps-3h-long",
    label: "长延时应急电源 3 小时后备（2V 电池）",
    tag: "30 kW · 480 V · 3 h · C10",
    note: "长延时重要负荷后备 3 h，按 C10 温度系数 0.006/°C 与 1.20 老化储备估算",
    data: {
      loadPowerKw: 30,
      dcVoltageV: 480,
      inverterEfficiency: 0.93,
      backupHours: 3,
      cellNominalVoltage: 2,
      dischargeRate: "C10",
      ambientTempC: 25,
      agingFactor: 1.2,
      dischargeCapacityFactor: 0.9,
      parallelStrings: 1,
    },
  },
];

function pickStandardBatteryAh(requiredPerStringAh: number, cellVoltage: BatteryCellVoltage): number | null {
  const catalog = cellVoltage === 12 ? STANDARD_BATTERY_AH_12V : STANDARD_BATTERY_AH_2V;
  for (const ah of catalog) {
    if (ah >= requiredPerStringAh - 1e-9) return ah;
  }
  return null;
}

/**
 * 依据经验安时法 + 25°C 温度修正（C10=0.006/C3=0.008/C1=0.01）与老化系数（1.10–1.25）估算蓄电池组容量。
 * 严禁虚构品牌恒功率放电曲线插值；最终块数与型号须以厂家对应 V_end 恒功率放电表为准。
 */
export function solveBatteryBackupSizing(input: BatteryBackupSizingInput): BatteryBackupSizingResult {
  const loadPowerKw = parsePositiveNumber(input.loadPowerKw);
  const dcVoltageV = parsePositiveNumber(input.dcVoltageV);
  const inverterEfficiency = parseNumberInRange(input.inverterEfficiency, 0.5, 1);
  const backupHours = parseNumberInRange(input.backupHours, 0.05, 24);
  const ambientTempC = parseNumberInRange(input.ambientTempC, -20, 50);
  const agingFactor = parseNumberInRange(input.agingFactor, 1.1, 1.25);
  const dischargeCapacityFactor = parseUnitFactor(input.dischargeCapacityFactor);
  const parallelParsed = parseNumberInRange(input.parallelStrings, 1, 8);
  const tempCoeffPerC = BATTERY_TEMP_COEFFICIENTS[input.dischargeRate];

  const invalidResult = (
    id: string,
    title: string,
    detail: string,
  ): BatteryBackupSizingResult => ({
    valid: false,
    dcCurrentA: null,
    tempCoeffPerC,
    rawTempFactorKt: null,
    effectiveTempFactorKt: null,
    requiredAh: null,
    perStringRequiredAh: null,
    recommendedPerStringAh: null,
    totalRecommendedAh: null,
    seriesCount: null,
    parallelStrings: Math.max(1, Math.round(input.parallelStrings || 1)),
    totalBatteryCount: null,
    estimatedPowerPerCellW: null,
    recommendedEndVoltageNote: "—",
    curveProhibitionNotice: BATTERY_CURVE_PROHIBITION_NOTICE,
    dlt5044BoundaryNote: BATTERY_DLT5044_BOUNDARY_NOTE,
    alerts: [{ id, level: "danger", title, detail }],
    overallSeverity: "danger",
  });

  if (
    loadPowerKw === null ||
    dcVoltageV === null ||
    inverterEfficiency === null ||
    backupHours === null ||
    ambientTempC === null ||
    agingFactor === null ||
    dischargeCapacityFactor === null ||
    parallelParsed === null
  ) {
    return invalidResult(
      "invalid-battery-input",
      "蓄电池参数越界或无效",
      "请检查负载功率 > 0、直流电压 > 0、0.5 ≤ 逆变效率 ≤ 1.0、环境温度 -20–50°C、老化储备系数 1.10–1.25、0 < Kdis ≤ 1.0。",
    );
  }

  const parallelStrings = Math.max(1, Math.round(parallelParsed));
  const seriesRatio = dcVoltageV / input.cellNominalVoltage;
  if (Math.abs(seriesRatio - Math.round(seriesRatio)) > 1e-6) {
    return invalidResult(
      "dc-voltage-non-integer-cells",
      "直流母线电压非单体电压整数倍",
      `直流电压 ${dcVoltageV} V 无法由标称 ${input.cellNominalVoltage} V 蓄电池整数串联组成，请调整为整数倍（如 12 V 系列常用 192/240/384/480 V）。`,
    );
  }
  const seriesCount = Math.round(seriesRatio);

  const rawTempFactorKt = 1 + tempCoeffPerC * (ambientTempC - 25);
  if (rawTempFactorKt <= 0.2) {
    return invalidResult(
      "battery-extreme-cold",
      "环境温度过低导致容量修正系数异常",
      "低温使可用容量大幅衰减，建议采取机房保温或采暖措施。",
    );
  }

  // 高于 25°C 不下调选型容量（避免高温削减冗余并加速寿命衰减）
  const effectiveTempFactorKt = Math.min(1, rawTempFactorKt);
  const dcCurrentA = (loadPowerKw * 1000) / (dcVoltageV * inverterEfficiency);
  const requiredAh =
    ((dcCurrentA * backupHours) / (dischargeCapacityFactor * effectiveTempFactorKt)) * agingFactor;
  const perStringRequiredAh = requiredAh / parallelStrings;
  const recommendedPerStringAh = pickStandardBatteryAh(
    perStringRequiredAh,
    input.cellNominalVoltage,
  );
  const totalRecommendedAh =
    recommendedPerStringAh !== null ? recommendedPerStringAh * parallelStrings : null;
  const totalBatteryCount = seriesCount * parallelStrings;
  const estimatedPowerPerCellW = (loadPowerKw * 1000) / (inverterEfficiency * totalBatteryCount);

  const recommendedEndVoltageNote =
    backupHours <= 1
      ? "短时高倍率（≤1 h）：2V 单体约 1.67–1.70 V（12V 整块约 10.0–10.2 V）"
      : "长延时放电（>1 h）：2V 单体约 1.75–1.85 V（12V 整块约 10.5–11.1 V）";

  const alerts: EngineeringAlert[] = [];

  if (ambientTempC > 25) {
    alerts.push({
      id: "battery-high-temp-cap",
      level: "warn",
      title: `环境温度 ${ambientTempC}°C 高于 25°C 基准`,
      detail: `理论式算得 Kt=${formatEngineeringNumber(rawTempFactorKt, 3)}，但工程上按 Kt=1.000 封顶不予减容；高温将显著缩短铅酸电池浮充寿命，建议将机房控温在 20–25°C。`,
    });
  } else if (ambientTempC < 15) {
    alerts.push({
      id: "battery-low-temp-derating",
      level: "warn",
      title: `低温环境（${ambientTempC}°C）容量显著折减`,
      detail: `按 ${input.dischargeRate}（K=${tempCoeffPerC}/°C）折算 Kt=${formatEngineeringNumber(effectiveTempFactorKt, 3)}，所需标称容量已相应放大。`,
    });
  }

  if (recommendedPerStringAh === null) {
    alerts.push({
      id: "battery-exceeds-single-string",
      level: "warn",
      title: `单组需 ${formatEngineeringNumber(perStringRequiredAh, 1)} Ah，超出 ${input.cellNominalVoltage} V 单体常规单支上限`,
      detail:
        input.cellNominalVoltage === 12
          ? "12 V 阀控电池单支常规上限为 250 Ah，建议增加并联组数或改选 2 V 单体电池系列。"
          : "2 V 蓄电池单支常规上限为 3000 Ah，建议增加并联组数。",
    });
  }

  if (parallelStrings > 4) {
    alerts.push({
      id: "battery-too-many-strings",
      level: "warn",
      title: `并联组数达 ${parallelStrings} 组，需注意环流与均流风险`,
      detail: "一般工程建议阀控铅酸蓄电池并联不宜超过 4 组，容量较大时优先改选 2 V 大容量单体。",
    });
  }

  alerts.push({
    id: "battery-vendor-table-required",
    level: alerts.some((a) => a.level === "warn") ? "warn" : "ok",
    title: "须以厂家恒功率放电表复核最终型号",
    detail: `${BATTERY_CURVE_PROHIBITION_NOTICE} 当前参考每${input.cellNominalVoltage === 12 ? "块(12V)" : "节(2V)"}恒功率负荷约 ${formatEngineeringNumber(estimatedPowerPerCellW, 1)} W。`,
  });

  return {
    valid: true,
    dcCurrentA: roundTo(dcCurrentA, 2),
    tempCoeffPerC,
    rawTempFactorKt: roundTo(rawTempFactorKt, 4),
    effectiveTempFactorKt: roundTo(effectiveTempFactorKt, 4),
    requiredAh: roundTo(requiredAh, 2),
    perStringRequiredAh: roundTo(perStringRequiredAh, 2),
    recommendedPerStringAh,
    totalRecommendedAh,
    seriesCount,
    parallelStrings,
    totalBatteryCount,
    estimatedPowerPerCellW: roundTo(estimatedPowerPerCellW, 1),
    recommendedEndVoltageNote,
    curveProhibitionNotice: BATTERY_CURVE_PROHIBITION_NOTICE,
    dlt5044BoundaryNote: BATTERY_DLT5044_BOUNDARY_NOTE,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 3. 柴油发电机容量与启动压降校核（diesel-generator-sizing）
// ============================================================================

export type MotorStartingMethod =
  | "dol"
  | "y-delta"
  | "autotransformer-50"
  | "autotransformer-65"
  | "autotransformer-80";

export type GeneratorDeratingMode = "standard-env" | "custom";
export type GeneratorCapacityMode = "auto-steady" | "custom";

export interface StartingMethodSpec {
  readonly method: MotorStartingMethod;
  readonly label: string;
  readonly factorC: number;
  readonly note: string;
}

export const MOTOR_STARTING_METHOD_TABLE: readonly StartingMethodSpec[] = [
  { method: "dol", label: "全压直接启动 (DOL)", factorC: 1.0, note: "起动冲击最大，仅适合小容量电机" },
  { method: "y-delta", label: "星-三角降压 (Y-Δ)", factorC: 0.33, note: "起动电流降至全压的 1/3" },
  { method: "autotransformer-50", label: "自耦变压器 50% 抽头", factorC: 0.25, note: "压降最低，需核对起动转矩" },
  { method: "autotransformer-65", label: "自耦变压器 65% 抽头", factorC: 0.42, note: "常规风机/水泵常用折中档" },
  { method: "autotransformer-80", label: "自耦变压器 80% 抽头", factorC: 0.64, note: "重载启动保留较高起动转矩" },
] as const;

function getStartingFactorC(method: MotorStartingMethod): number {
  const spec = MOTOR_STARTING_METHOD_TABLE.find((entry) => entry.method === method);
  if (!spec) {
    throw new Error(`Unknown motor starting method: ${method}`);
  }
  return spec.factorC;
}

export const STANDARD_DIESEL_GENERATOR_CAPACITIES_KVA = [
  100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1500, 1600, 2000, 2500,
] as const;

export interface DieselGeneratorInput {
  readonly steadyActiveKw: number;
  readonly steadyPowerFactor: number;
  readonly steadyLoadLimitPct: number;
  readonly deratingMode: GeneratorDeratingMode;
  readonly altitudeM: number;
  readonly ambientTempC: number;
  readonly customDeratingFactor: number;
  readonly generatorCapacityMode: GeneratorCapacityMode;
  readonly selectedGeneratorKva: number;
  readonly maxMotorKw: number;
  readonly startingMultiplierK: number;
  readonly startingMethod: MotorStartingMethod;
  readonly hasElevator: boolean;
  readonly transientReactanceXdPrime: number;
}

export interface StartingMethodComparisonRow {
  readonly method: MotorStartingMethod;
  readonly label: string;
  readonly factorC: number;
  readonly sc3RequiredKva: number;
  readonly transientDropPct: number;
  readonly compliant: boolean;
}

export interface DieselGeneratorResult {
  readonly valid: boolean;
  readonly steadyApparentKva: number | null;
  readonly envDeratingFactor: number | null;
  readonly steadyRequiredKva: number | null;
  readonly startingMethodFactorC: number;
  readonly allowedDropLimitPct: 20 | 25;
  readonly sc3RequiredKva: number | null;
  readonly evaluatedGeneratorKva: number | null;
  readonly deratedGeneratorKva: number | null;
  readonly steadyLoadRatePct: number | null;
  readonly transientDropPct: number | null;
  readonly voltageDropCompliant: boolean | null;
  readonly recommendedReducedStartingNote: string;
  readonly startingMethodComparison: readonly StartingMethodComparisonRow[];
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const DIESEL_GENERATOR_PRESETS: readonly PresetItem<DieselGeneratorInput>[] = [
  {
    id: "office-elevator-yd",
    label: "含消防电梯办公楼（Y-Δ 降压起动）",
    tag: "240 kW · 75 kW 泵 Y-Δ · 含电梯 ≤20%",
    note: "有电梯负荷母线瞬态压降红线 ≤20%，采用 Y-Δ（C=0.33）使 400 kVA 机组满足启动压降",
    data: {
      steadyActiveKw: 240,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 200,
      ambientTempC: 30,
      customDeratingFactor: 1.0,
      generatorCapacityMode: "auto-steady",
      selectedGeneratorKva: 400,
      maxMotorKw: 75,
      startingMultiplierK: 6.5,
      startingMethod: "y-delta",
      hasElevator: true,
      transientReactanceXdPrime: 0.25,
    },
  },
  {
    id: "fire-pump-dol-redline",
    label: "消防泵全压直接起动越限对照",
    tag: "240 kW · 75 kW DOL · 触发 >20% 红线",
    note: "演示按稳态负荷选型 400 kVA 后全压 DOL 起动大功率泵时，触发 GB 51348-2019 §6.1.3 压降红线",
    data: {
      steadyActiveKw: 240,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 200,
      ambientTempC: 30,
      customDeratingFactor: 1.0,
      generatorCapacityMode: "auto-steady",
      selectedGeneratorKva: 400,
      maxMotorKw: 75,
      startingMultiplierK: 6.5,
      startingMethod: "dol",
      hasElevator: true,
      transientReactanceXdPrime: 0.25,
    },
  },
  {
    id: "plateau-industrial-no-elevator",
    label: "高海拔工厂备发（无电梯 ≤25%）",
    tag: "320 kW · 海拔 2200 m · 自耦 65%",
    note: "海拔 2200 m 降容叠加 110 kW 风机自耦 65% 抽头起动（无电梯按 ≤25% 限值校核）",
    data: {
      steadyActiveKw: 320,
      steadyPowerFactor: 0.85,
      steadyLoadLimitPct: 85,
      deratingMode: "standard-env",
      altitudeM: 2200,
      ambientTempC: 35,
      customDeratingFactor: 0.88,
      generatorCapacityMode: "auto-steady",
      selectedGeneratorKva: 630,
      maxMotorKw: 110,
      startingMultiplierK: 6.0,
      startingMethod: "autotransformer-65",
      hasElevator: false,
      transientReactanceXdPrime: 0.25,
    },
  },
];

function pickStandardGeneratorKva(requiredKva: number): number | null {
  for (const cap of STANDARD_DIESEL_GENERATOR_CAPACITIES_KVA) {
    if (cap >= requiredKva - 1e-9) return cap;
  }
  return null;
}

function computeEnvDeratingFactor(altitudeM: number, ambientTempC: number): number {
  // 工程常用环境降容：海拔 >1000 m 每升高 100 m 降容约 1%；机房进气温度 >40°C 每升高 5°C 降容约 2%
  const altLoss = altitudeM > 1000 ? ((altitudeM - 1000) / 100) * 0.01 : 0;
  const tempLoss = ambientTempC > 40 ? ((ambientTempC - 40) / 5) * 0.02 : 0;
  return clampNumber(1 - altLoss - tempLoss, 0.4, 1.0);
}

/**
 * 依据 GB 51348-2019 第 6.1.3 条估算柴油发电机稳态降容容量、启动压降校验容量 SC3 与母线瞬态压降 Δu%。
 * 落实有电梯 ≤20% 与无电梯 ≤25% 强制红线及降压启动建议。
 */
export function solveDieselGeneratorSizing(input: DieselGeneratorInput): DieselGeneratorResult {
  const steadyActiveKw = parsePositiveNumber(input.steadyActiveKw);
  const steadyPowerFactor = parseNumberInRange(input.steadyPowerFactor, 0.5, 1);
  const steadyLoadLimitPct = parseNumberInRange(input.steadyLoadLimitPct, 40, 100);
  const altitudeM = parseNumberInRange(input.altitudeM, 0, 5000);
  const ambientTempC = parseNumberInRange(input.ambientTempC, -20, 60);
  const customDerating = parseNumberInRange(input.customDeratingFactor, 0.3, 1);
  const customSelectedKva = parsePositiveNumber(input.selectedGeneratorKva);
  const maxMotorKw = parseNonNegativeNumber(input.maxMotorKw);
  const startingMultiplierK = parseNumberInRange(input.startingMultiplierK, 1, 12);
  const xdPrime = parseNumberInRange(input.transientReactanceXdPrime, 0.05, 0.6);

  const startingMethodFactorC = getStartingFactorC(input.startingMethod);
  const allowedDropLimitPct: 20 | 25 = input.hasElevator ? 20 : 25;
  const allowedDropLimitRatio = allowedDropLimitPct / 100;

  if (
    steadyActiveKw === null ||
    steadyPowerFactor === null ||
    steadyLoadLimitPct === null ||
    altitudeM === null ||
    ambientTempC === null ||
    customDerating === null ||
    (input.generatorCapacityMode === "custom" && customSelectedKva === null) ||
    maxMotorKw === null ||
    startingMultiplierK === null ||
    xdPrime === null
  ) {
    return {
      valid: false,
      steadyApparentKva: null,
      envDeratingFactor: null,
      steadyRequiredKva: null,
      startingMethodFactorC,
      allowedDropLimitPct,
      sc3RequiredKva: null,
      evaluatedGeneratorKva: null,
      deratedGeneratorKva: null,
      steadyLoadRatePct: null,
      transientDropPct: null,
      voltageDropCompliant: null,
      recommendedReducedStartingNote: "请输入有效的稳态负荷、环境降容系数、电机功率及暂态电抗参数。",
      startingMethodComparison: [],
      alerts: [
        {
          id: "invalid-genset-input",
          level: "danger",
          title: "柴油发电机参数越界或无效",
          detail:
            "请确认稳态有功 > 0、0.5 ≤ cosφ ≤ 1.0、40% ≤ 稳态负载率上限 ≤ 100%、0.05 ≤ Xd' ≤ 0.60。",
        },
      ],
      overallSeverity: "danger",
    };
  }

  const envDeratingFactor =
    input.deratingMode === "custom"
      ? customDerating
      : computeEnvDeratingFactor(altitudeM, ambientTempC);

  const steadyApparentKva = steadyActiveKw / steadyPowerFactor;
  const steadyRequiredKva = steadyApparentKva / (envDeratingFactor * (steadyLoadLimitPct / 100));

  const autoSteadyKva = pickStandardGeneratorKva(steadyRequiredKva);
  const evaluatedGeneratorKva =
    input.generatorCapacityMode === "custom"
      ? customSelectedKva!
      : (autoSteadyKva ?? Math.ceil(steadyRequiredKva / 100) * 100);

  const deratedGeneratorKva = evaluatedGeneratorKva * envDeratingFactor;
  const steadyLoadRatePct = (steadyApparentKva / deratedGeneratorKva) * 100;

  // GB 51348-2019 第 6.1.3 条条文说明：SC3 = (K · C · Pn · Xd') / E；Δu = (K · C · Pn · Xd') / SG
  const sc3RequiredKva =
    (startingMultiplierK * startingMethodFactorC * maxMotorKw * xdPrime) / allowedDropLimitRatio;
  const transientDropPct =
    ((startingMultiplierK * startingMethodFactorC * maxMotorKw * xdPrime) / evaluatedGeneratorKva) *
    100;

  const voltageDropCompliant = transientDropPct <= allowedDropLimitPct + 1e-9;

  const startingMethodComparison: StartingMethodComparisonRow[] = MOTOR_STARTING_METHOD_TABLE.map(
    (spec) => {
      const sc3 =
        (startingMultiplierK * spec.factorC * maxMotorKw * xdPrime) / allowedDropLimitRatio;
      const dropPct =
        ((startingMultiplierK * spec.factorC * maxMotorKw * xdPrime) / evaluatedGeneratorKva) *
        100;
      return {
        method: spec.method,
        label: spec.label,
        factorC: spec.factorC,
        sc3RequiredKva: roundTo(sc3, 1),
        transientDropPct: roundTo(dropPct, 1),
        compliant: dropPct <= allowedDropLimitPct + 1e-9,
      };
    },
  );

  const compliantReducedMethod = startingMethodComparison.find(
    (row) => row.method !== "dol" && row.compliant,
  );
  const recommendedReducedStartingNote = !voltageDropCompliant
    ? compliantReducedMethod
      ? `建议优先改为「${compliantReducedMethod.label}」（Δu ≈ ${formatEngineeringNumber(compliantReducedMethod.transientDropPct, 1)}% ≤ ${allowedDropLimitPct}%）或变频/软启动，而非盲目放大柴油机容量导致长期轻载积碳。`
      : "当前所选机组的瞬态压降仍超限，建议采用软启动/变频启动、分批错峰启动或提高机组额定容量。"
    : sc3RequiredKva > steadyRequiredKva
      ? "当前启动方式已满足压降红线，但启动需求容量 SC3 仍高于稳态需求；多机投切时宜采用错峰/降压启动控制。"
      : "稳态与最大单台电机启动瞬态压降均落在合理区间内。";

  const alerts: EngineeringAlert[] = [];

  if (!voltageDropCompliant) {
    alerts.push({
      id: "genset-voltage-drop-redline",
      level: "danger",
      title: `启动瞬态压降 Δu = ${formatEngineeringNumber(transientDropPct, 1)}% 超过 ${allowedDropLimitPct}% 红线（GB 51348-2019 §6.1.3）`,
      detail: `${input.hasElevator ? "含电梯负荷时母线电压不应低于额定电压 80%（Δu ≤ 20%）" : "无电梯负荷时母线电压不应低于额定电压 75%（Δu ≤ 25%）"}。按当前启动方式至少需 SC3 = ${formatEngineeringNumber(sc3RequiredKva, 1)} kVA；${recommendedReducedStartingNote}`,
    });
  } else if (transientDropPct > allowedDropLimitPct - 2) {
    alerts.push({
      id: "genset-voltage-drop-tight",
      level: "warn",
      title: `瞬态压降 ${formatEngineeringNumber(transientDropPct, 1)}% 接近 ${allowedDropLimitPct}% 限值`,
      detail: "建议核对发电机实测暂态电抗 Xd'、励磁强励倍数及低压开关失压脱扣整定延时，或优先采用降压/变频启动。",
    });
  }

  if (steadyLoadRatePct > 100) {
    alerts.push({
      id: "genset-steady-overload",
      level: "danger",
      title: `稳态负载率 ${formatEngineeringNumber(steadyLoadRatePct, 1)}% 超出降容后有效容量`,
      detail: `降容后有效容量 ${formatEngineeringNumber(deratedGeneratorKva, 1)} kVA 小于稳态计算视在负荷 ${formatEngineeringNumber(steadyApparentKva, 1)} kVA，须放大发电机容量。`,
    });
  } else if (steadyLoadRatePct > steadyLoadLimitPct + 1e-6) {
    alerts.push({
      id: "genset-steady-above-limit",
      level: "warn",
      title: `稳态负载率 ${formatEngineeringNumber(steadyLoadRatePct, 1)}% 高于设定上限 ${steadyLoadLimitPct}%`,
      detail: "建议核对发电机组常载/备载功率口径及消防联动切非逻辑。",
    });
  } else if (steadyLoadRatePct < 30 && maxMotorKw > 0) {
    alerts.push({
      id: "genset-light-load-carbon",
      level: "warn",
      title: `稳态负载率仅 ${formatEngineeringNumber(steadyLoadRatePct, 1)}%（偏轻载）`,
      detail: "柴油发电机长期低于 30% 负载运行易造成积碳与排温偏低，请勿仅靠放大机组应对大电机全压启动。",
    });
  }

  if (envDeratingFactor < 1 && input.deratingMode === "standard-env") {
    alerts.push({
      id: "genset-env-derating-note",
      level: "warn",
      title: `已计入环境降容系数 ${formatEngineeringNumber(envDeratingFactor, 3)}`,
      detail: `海拔 ${altitudeM} m、进气温度 ${ambientTempC}°C 估算折减，最终降容曲线应以厂家涡轮增压机组样本核定。`,
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "genset-sizing-ok",
      level: "ok",
      title: `校核通过：${evaluatedGeneratorKva} kVA 机组瞬态压降 ${formatEngineeringNumber(transientDropPct, 1)}% ≤ ${allowedDropLimitPct}%`,
      detail: `降容后稳态负载率 ${formatEngineeringNumber(steadyLoadRatePct, 1)}%，满足 GB 51348-2019 第 6.1.3 条启动压降要求。`,
    });
  }

  return {
    valid: true,
    steadyApparentKva: roundTo(steadyApparentKva, 1),
    envDeratingFactor: roundTo(envDeratingFactor, 3),
    steadyRequiredKva: roundTo(steadyRequiredKva, 1),
    startingMethodFactorC,
    allowedDropLimitPct,
    sc3RequiredKva: roundTo(sc3RequiredKva, 1),
    evaluatedGeneratorKva: roundTo(evaluatedGeneratorKva, 0),
    deratedGeneratorKva: roundTo(deratedGeneratorKva, 1),
    steadyLoadRatePct: roundTo(steadyLoadRatePct, 1),
    transientDropPct: roundTo(transientDropPct, 1),
    voltageDropCompliant,
    recommendedReducedStartingNote,
    startingMethodComparison,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}
