import {
  SQRT2,
  SQRT3,
  formatEngineeringNumber,
  overallAlertSeverity,
  parseNonNegativeNumber,
  parseNumberInRange,
  parsePositiveNumber,
  roundTo,
  type AlertLevel,
  type EngineeringAlert,
  type PresetItem,
} from "@/lib/engineering/common";
import { TRANSFORMER_CATALOG } from "./load-transformer";

// ============================================================================
// 1. 10kV/0.4kV 短路电流标幺值估算（short-circuit-current）
// ============================================================================

export type HvVoltageKv = 6 | 10 | 20 | 35;
export type FaultBusNode = "F1" | "F2";
export type VoltageFactorC = 1.0 | 1.05 | 1.1;

export interface ShortCircuitInput {
  readonly hvVoltageKv: HvVoltageKv;
  readonly faultBus: FaultBusNode;
  readonly upstreamMva: number;
  readonly hvLineLengthKm: number;
  readonly hvLineX0OhmPerKm: number;
  readonly transformerKva: number;
  readonly ukPercent: number;
  readonly lvLineLengthM: number;
  readonly lvLineX0OhmPerKm: number;
  readonly voltageFactorC: VoltageFactorC;
  readonly impulseFactorKappa: number;
  readonly hasHvSwitchFuseCombo: boolean;
}

export interface ShortCircuitReactanceRow {
  readonly id: "system" | "hv-line" | "transformer" | "lv-line";
  readonly label: string;
  readonly perUnitX: number;
  readonly sharePct: number;
  readonly includedInFault: boolean;
}

export interface ShortCircuitResult {
  readonly valid: boolean;
  readonly baseCapacityMva: 100;
  readonly baseVoltageKv: number;
  readonly baseCurrentKa: number;
  readonly xSysPu: number;
  readonly xHvLinePu: number;
  readonly xTransPu: number;
  readonly xLvLinePu: number;
  readonly xTotalPu: number;
  readonly ik3Ka: number | null;
  readonly ik2Ka: number | null;
  readonly ipKa: number | null;
  readonly skMva: number | null;
  readonly reactanceShares: readonly ShortCircuitReactanceRow[];
  readonly hvFuseTransferNote: string;
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const SHORT_CIRCUIT_BASE_MVA = 100 as const;

const HV_BASE_VOLTAGE_KV: Readonly<Record<HvVoltageKv, number>> = {
  6: 6.3,
  10: 10.5,
  20: 21.0,
  35: 37.0,
};

const LV_BASE_VOLTAGE_KV = 0.4;

export const SHORT_CIRCUIT_PRESETS: readonly PresetItem<ShortCircuitInput>[] = [
  {
    id: "10kv-bus-f1",
    label: "10 kV 开关柜进线母线（F1）",
    tag: "Sd 250 MVA · F1 高压母线",
    note: "典型城市 10 kV 环网/专变进线：1.5 km 交联电缆，校验 10 kV 断路器或负荷开关-熔断器组合电器",
    data: {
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
    },
  },
  {
    id: "04kv-1000kva-f2",
    label: "1000 kVA 配变低压母线（F2）",
    tag: "Uk 4.5% · F2 低压母线",
    note: "10/0.4 kV 1000 kVA 配电变压器二次侧低压总进线母线，用于主断路器分断能力初选",
    data: {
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
    },
  },
  {
    id: "04kv-2000kva-feeder",
    label: "2000 kVA 高容量配变 + 出线（F2）",
    tag: "Uk 6.0% · 含 15 m 低压母线",
    note: "大容量配电室采用 Uk=6% 限制低压短路水平并计及 15 m 低压密集母线槽电抗",
    data: {
      hvVoltageKv: 10,
      faultBus: "F2",
      upstreamMva: 350,
      hvLineLengthKm: 0.8,
      hvLineX0OhmPerKm: 0.08,
      transformerKva: 2000,
      ukPercent: 6.0,
      lvLineLengthM: 15,
      lvLineX0OhmPerKm: 0.07,
      voltageFactorC: 1.05,
      impulseFactorKappa: 1.35,
      hasHvSwitchFuseCombo: false,
    },
  },
  {
    id: "35kv-overhead-f1",
    label: "35 kV 工业总降压站进线（F1）",
    tag: "35 kV · 架空 5 km",
    note: "35 kV 5 km 架空进线（x0≈0.35 Ω/km），平均额定电压 Uj1 = 37 kV",
    data: {
      hvVoltageKv: 35,
      faultBus: "F1",
      upstreamMva: 500,
      hvLineLengthKm: 5.0,
      hvLineX0OhmPerKm: 0.35,
      transformerKva: 2500,
      ukPercent: 6.5,
      lvLineLengthM: 0,
      lvLineX0OhmPerKm: 0.08,
      voltageFactorC: 1.1,
      impulseFactorKappa: 1.85,
      hasHvSwitchFuseCombo: false,
    },
  },
];

/**
 * 依据 GB/T 15544.1 与实用标幺值法（Sj = 100 MVA）估算 6–35 kV / 0.4 kV 供配电系统短路电流。
 */
export function solveShortCircuitCurrent(input: ShortCircuitInput): ShortCircuitResult {
  const upstreamMva = parsePositiveNumber(input.upstreamMva);
  const hvLineLengthKm = parseNonNegativeNumber(input.hvLineLengthKm);
  const hvLineX0 = parseNonNegativeNumber(input.hvLineX0OhmPerKm);
  const transformerKva = parsePositiveNumber(input.transformerKva);
  const ukPercent = parseNumberInRange(input.ukPercent, 0.5, 25);
  const lvLineLengthM = parseNonNegativeNumber(input.lvLineLengthM);
  const lvLineX0 = parseNonNegativeNumber(input.lvLineX0OhmPerKm);
  const kappa = parseNumberInRange(input.impulseFactorKappa, 1.0, 2.0);

  const hvBaseKv = HV_BASE_VOLTAGE_KV[input.hvVoltageKv];
  const baseVoltageKv = input.faultBus === "F1" ? hvBaseKv : LV_BASE_VOLTAGE_KV;
  const baseCurrentKa = SHORT_CIRCUIT_BASE_MVA / (SQRT3 * baseVoltageKv);

  if (
    upstreamMva === null ||
    hvLineLengthKm === null ||
    hvLineX0 === null ||
    transformerKva === null ||
    ukPercent === null ||
    lvLineLengthM === null ||
    lvLineX0 === null ||
    kappa === null
  ) {
    return {
      valid: false,
      baseCapacityMva: SHORT_CIRCUIT_BASE_MVA,
      baseVoltageKv,
      baseCurrentKa: roundTo(baseCurrentKa, 2),
      xSysPu: Number.NaN,
      xHvLinePu: Number.NaN,
      xTransPu: Number.NaN,
      xLvLinePu: Number.NaN,
      xTotalPu: Number.NaN,
      ik3Ka: null,
      ik2Ka: null,
      ipKa: null,
      skMva: null,
      reactanceShares: [],
      hvFuseTransferNote:
        "请输入有效的上游短路容量 Sd、线路长度、变压器容量与阻抗电压 Uk%（冲击系数 κ 须在 1.0–2.0 之间）。",
      alerts: [
        {
          id: "invalid-short-circuit-input",
          level: "danger",
          title: "输入参数越界或无效",
          detail: "请检查 Sd > 0、变压器容量 > 0、0.5% ≤ Uk% ≤ 25%、线路长度 ≥ 0 且 1.0 ≤ κ ≤ 2.0。",
        },
      ],
      overallSeverity: "danger",
    };
  }

  const sj = SHORT_CIRCUIT_BASE_MVA;
  const xSysPu = sj / upstreamMva;
  const xHvLinePu = (hvLineX0 * hvLineLengthKm * sj) / (hvBaseKv * hvBaseKv);
  const transformerMva = transformerKva / 1000;
  const xTransPu = (ukPercent / 100) * (sj / transformerMva);
  const lvLengthKm = lvLineLengthM / 1000;
  const xLvLinePu = (lvLineX0 * lvLengthKm * sj) / (LV_BASE_VOLTAGE_KV * LV_BASE_VOLTAGE_KV);

  const isF2 = input.faultBus === "F2";
  const xTotalPu = isF2
    ? xSysPu + xHvLinePu + xTransPu + xLvLinePu
    : xSysPu + xHvLinePu;

  const c = input.voltageFactorC;
  // HV_BASE_VOLTAGE_KV 已按平均额定电压 Uj1（约 1.05·Un）基准化，故高压侧 F1 按 c / (Uj1/Un) 折算，避免重复乘以 1.05
  const effectiveC = isF2 ? c : c / (hvBaseKv / input.hvVoltageKv);
  const ik3Ka = (effectiveC * baseCurrentKa) / xTotalPu;
  const ik2Ka = (SQRT3 / 2) * ik3Ka;
  const ipKa = kappa * SQRT2 * ik3Ka;
  const skMva = (effectiveC * sj) / xTotalPu;

  const reactanceShares: ShortCircuitReactanceRow[] = [
    {
      id: "system",
      label: "上游电网系统电抗 Xs*",
      perUnitX: roundTo(xSysPu, 4),
      sharePct: roundTo((xSysPu / xTotalPu) * 100, 1),
      includedInFault: true,
    },
    {
      id: "hv-line",
      label: "高压进线线路电抗 XL1*",
      perUnitX: roundTo(xHvLinePu, 4),
      sharePct: roundTo((xHvLinePu / xTotalPu) * 100, 1),
      includedInFault: true,
    },
    {
      id: "transformer",
      label: "配电变压器电抗 XT*",
      perUnitX: roundTo(xTransPu, 4),
      sharePct: isF2 ? roundTo((xTransPu / xTotalPu) * 100, 1) : 0,
      includedInFault: isF2,
    },
    {
      id: "lv-line",
      label: "低压母线/出线电抗 XL2*",
      perUnitX: roundTo(xLvLinePu, 4),
      sharePct: isF2 ? roundTo((xLvLinePu / xTotalPu) * 100, 1) : 0,
      includedInFault: isF2,
    },
  ];

  const hvFuseTransferNote = input.hasHvSwitchFuseCombo
    ? "已启用高压负荷开关-限流熔断器组合电器配合提醒：须核对熔断器时间-电流曲线与负荷开关转移电流（Transfer Current），并强制配备撞击器三相联动脱扣防缺相。"
    : "高压侧若采用负荷开关-限流熔断器组合电器保护配变，须校核转移电流开断能力与撞击器三相联动，不可仅凭单相熔断器熔断。";

  const alerts: EngineeringAlert[] = [];

  if (input.hasHvSwitchFuseCombo) {
    alerts.push({
      id: "hv-fuse-transfer-current",
      level: "warn",
      title: "高压组合电器转移电流与撞击器联动提示",
      detail:
        "10/20 kV 环网柜或箱变采用负荷开关-限流熔断器组合电器时，小于转移电流由撞击器联动负荷开关三相分闸，大于转移电流由限流熔断器在 <10 ms 内限流切断；须严格匹配转移电流限值（GB 50053-2013 / GB 50062-2008）。",
    });
  }

  if (!isF2 && ik3Ka > 25) {
    alerts.push({
      id: "hv-high-fault-level",
      level: "warn",
      title: `高压母线 Ik(3) = ${formatEngineeringNumber(ik3Ka, 2)} kA 偏高`,
      detail: "建议核对所选开关柜额定短路开断电流（常见 20/25/31.5 kA）及峰值关合能力 ip。",
    });
  }

  if (isF2 && ik3Ka > 50) {
    alerts.push({
      id: "lv-high-fault-level",
      level: "warn",
      title: `0.4 kV 母线 Ik(3) = ${formatEngineeringNumber(ik3Ka, 1)} kA 偏高`,
      detail: "常规低压框架断路器分断档位多为 50/65/80 kA；可考虑选用高阻抗配变（Uk=6%–8%）或分段运行限制短路电流。",
    });
  }

  if (isF2 && lvLengthKm === 0) {
    alerts.push({
      id: "lv-pure-reactance-note",
      level: "ok",
      title: "F2 节点纯电抗估算（适合主母线开关初选）",
      detail:
        "本计算忽略了导体电阻分量（近端偏保守）；若校核低压末端或单相接地故障灵敏度，请使用「0.4kV 单相接地故障与灵敏度校验」计入 R+jX 复阻抗。",
    });
  } else if (alerts.length === 0) {
    alerts.push({
      id: "short-circuit-ok",
      level: "ok",
      title: `${input.faultBus} 节点短路估算完成：Ik(3) = ${formatEngineeringNumber(ik3Ka, 2)} kA`,
      detail: `峰值冲击电流 ip = ${formatEngineeringNumber(ipKa, 2)} kA，短路容量 Sk = ${formatEngineeringNumber(skMva, 1)} MVA；可带入热稳定校验核算电缆最小截面。`,
    });
  }

  return {
    valid: true,
    baseCapacityMva: SHORT_CIRCUIT_BASE_MVA,
    baseVoltageKv,
    baseCurrentKa: roundTo(baseCurrentKa, 2),
    xSysPu: roundTo(xSysPu, 4),
    xHvLinePu: roundTo(xHvLinePu, 4),
    xTransPu: roundTo(xTransPu, 4),
    xLvLinePu: roundTo(xLvLinePu, 4),
    xTotalPu: roundTo(xTotalPu, 4),
    ik3Ka: roundTo(ik3Ka, 2),
    ik2Ka: roundTo(ik2Ka, 2),
    ipKa: roundTo(ipKa, 2),
    skMva: roundTo(skMva, 1),
    reactanceShares,
    hvFuseTransferNote,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 2. 0.4kV 单相接地故障与灵敏度校验（lv-earth-fault-loop）
// ============================================================================

export type EarthingSystem = "TN-S" | "TN-C-S" | "TT";
export type TransformerSourceMode = "dyn11-catalog" | "custom";
export type ConductorMaterial = "copper" | "aluminum";
export type DisconnectionTimeLimit = 0.4 | 5.0;

export const LV_CONDUCTOR_SIZES_MM2 = [
  1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300,
] as const;

export const DYN11_CATALOG_CAPACITIES_KVA: readonly number[] = TRANSFORMER_CATALOG.filter(
  (entry) => entry.s20 !== null && !entry.s20.starred && entry.capacityKva >= 100,
).map((entry) => entry.capacityKva);

export interface LvEarthFaultLoopInput {
  readonly earthingSystem: EarthingSystem;
  readonly transformerSourceMode: TransformerSourceMode;
  readonly transformerKva: number;
  readonly customRtMohm: number;
  readonly customXtMohm: number;
  readonly phaseMaterial: ConductorMaterial;
  readonly phaseSizeMm2: number;
  readonly peMaterial: ConductorMaterial;
  readonly peSizeMm2: number;
  readonly lineLengthM: number;
  readonly loopX0MohmPerM: number;
  readonly instantTripCurrentA: number;
  readonly minSensitivityRatio: number;
  readonly maxDisconnectionTimeS: DisconnectionTimeLimit;
  readonly raOhm: number;
  readonly rbOhm: number;
  readonly rcdIdnMa: number;
}

export interface LvEarthFaultLoopResult {
  readonly valid: boolean;
  readonly rTransMohm: number | null;
  readonly xTransMohm: number | null;
  readonly rPhaseMohm: number | null;
  readonly rPeOrEarthMohm: number | null;
  readonly xLineMohm: number | null;
  readonly rTotalMohm: number | null;
  readonly xTotalMohm: number | null;
  readonly zsMohm: number | null;
  readonly rOverXRatio: number | null;
  readonly ik1A: number | null;
  readonly ik1PureReactanceA: number | null;
  readonly sensitivityRatio: number | null;
  readonly touchVoltageV: number | null;
  readonly disconnectionCompliant: boolean;
  readonly complianceLabel: string;
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

const LV_PHASE_VOLTAGE_V = 220;
// 低压最小单相短路电流按导体发热状态电阻率（GB 50054 / 供配电手册常用口径）
const HEATED_RESISTIVITY_MOHM_MM2_PER_M: Readonly<Record<ConductorMaterial, number>> = {
  copper: 22.5,
  aluminum: 36.0,
};

export const LV_EARTH_FAULT_PRESETS: readonly PresetItem<LvEarthFaultLoopInput>[] = [
  {
    id: "tns-power-feeder",
    label: "TN-S 动力配电支干线（80 m）",
    tag: "1000 kVA · 16 mm² Cu · Im=630 A",
    note: "办公/厂房配电箱出线，校验 0.4 s 瞬时脱扣灵敏度（Ik(1)/Im ≥ 1.3）",
    data: {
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
    },
  },
  {
    id: "tns-long-socket-fail",
    label: "长距离末端小截面（灵敏度不足示例）",
    tag: "630 kVA · 4 mm² · 120 m",
    note: "长距离小截面回路电阻主导 Zs，展示忽略电阻会严重高估 Ik(1) 的典型风险",
    data: {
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
    },
  },
  {
    id: "tncs-main-feeder",
    label: "TN-C-S 进线主干（PEN 分离点前）",
    tag: "800 kVA · 70/35 mm² Cu · 5.0 s",
    note: "进线 PEN 导体满足铜 ≥10 mm² 且严格遵守严禁断开 PEN 强条（GB 55024-2022 §4.3.4）",
    data: {
      earthingSystem: "TN-C-S",
      transformerSourceMode: "dyn11-catalog",
      transformerKva: 800,
      customRtMohm: 1.36,
      customXtMohm: 8.9,
      phaseMaterial: "copper",
      phaseSizeMm2: 70,
      peMaterial: "copper",
      peSizeMm2: 35,
      lineLengthM: 90,
      loopX0MohmPerM: 0.09,
      instantTripCurrentA: 1250,
      minSensitivityRatio: 1.3,
      maxDisconnectionTimeS: 5.0,
      raOhm: 4,
      rbOhm: 4,
      rcdIdnMa: 300,
    },
  },
  {
    id: "tt-outdoor-rcd",
    label: "TT 室外路灯/农网接地（依赖 RCD）",
    tag: "TT 制式 · Ra=4 Ω · IΔn=100 mA",
    note: "TT 制式故障电流经大地返回，单相电流通常仅数十安，必须由 RCD 满足 Ra×IΔn ≤ 50 V",
    data: {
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
    },
  },
];

function deriveDyn11TransformerImpedanceMohm(capacityKva: number): {
  readonly rMohm: number;
  readonly xMohm: number;
} | null {
  const row = TRANSFORMER_CATALOG.find((entry) => entry.capacityKva === capacityKva);
  const s20 = row?.s20;
  if (!row || !s20) return null;
  const ukPct = s20.ukPct ?? row.ukPct;
  // Z1 (mΩ) = (Uk% / 100) * (400^2 / Sn_VA) * 1000 = Uk% * 1600 / Sn_kVA
  const z1Mohm = (ukPct * 1600) / row.capacityKva;
  // R1 (mΩ) = Pk_W * (400^2 / Sn_VA^2) * 1000 = Pk_W * 160 / Sn_kVA^2
  const r1Mohm = (s20.pkW * 160) / (row.capacityKva * row.capacityKva);
  const x1Mohm = Math.sqrt(Math.max(0, z1Mohm * z1Mohm - r1Mohm * r1Mohm));
  return { rMohm: r1Mohm, xMohm: x1Mohm };
}

/**
 * 依据 GB 50054-2011 与 GB 55024-2022 核算 0.4 kV 单相接地故障复阻抗（R + jX）、Ik(1) 与脱扣灵敏度。
 */
export function solveLvEarthFaultLoop(input: LvEarthFaultLoopInput): LvEarthFaultLoopResult {
  const phaseSizeMm2 = parsePositiveNumber(input.phaseSizeMm2);
  const peSizeMm2 = parsePositiveNumber(input.peSizeMm2);
  const lineLengthM = parsePositiveNumber(input.lineLengthM);
  const loopX0 = parseNonNegativeNumber(input.loopX0MohmPerM);
  const instantTripCurrentA = parsePositiveNumber(input.instantTripCurrentA);
  const minSensitivityRatio = parseNumberInRange(input.minSensitivityRatio, 1.0, 5.0);
  const raOhm = parseNonNegativeNumber(input.raOhm);
  const rbOhm = parseNonNegativeNumber(input.rbOhm);
  const rcdIdnMa = parseNonNegativeNumber(input.rcdIdnMa);

  let rTransMohm: number | null = null;
  let xTransMohm: number | null = null;
  if (input.transformerSourceMode === "dyn11-catalog") {
    const derived = deriveDyn11TransformerImpedanceMohm(input.transformerKva);
    if (derived) {
      rTransMohm = derived.rMohm;
      xTransMohm = derived.xMohm;
    }
  } else {
    rTransMohm = parseNonNegativeNumber(input.customRtMohm);
    xTransMohm = parseNonNegativeNumber(input.customXtMohm);
  }

  if (
    rTransMohm === null ||
    xTransMohm === null ||
    phaseSizeMm2 === null ||
    peSizeMm2 === null ||
    lineLengthM === null ||
    loopX0 === null ||
    instantTripCurrentA === null ||
    minSensitivityRatio === null ||
    raOhm === null ||
    rbOhm === null ||
    rcdIdnMa === null
  ) {
    return {
      valid: false,
      rTransMohm: null,
      xTransMohm: null,
      rPhaseMohm: null,
      rPeOrEarthMohm: null,
      xLineMohm: null,
      rTotalMohm: null,
      xTotalMohm: null,
      zsMohm: null,
      rOverXRatio: null,
      ik1A: null,
      ik1PureReactanceA: null,
      sensitivityRatio: null,
      touchVoltageV: null,
      disconnectionCompliant: false,
      complianceLabel: "输入参数无效",
      alerts: [
        {
          id: "invalid-earth-fault-input",
          level: "danger",
          title: "输入参数无效或越界",
          detail: "请检查配变参数、相线与 PE/PEN 截面 (>0)、线路长度 (>0) 及脱扣电流整定值 (>0)。",
        },
      ],
      overallSeverity: "danger",
    };
  }

  const rPhaseMohm =
    (HEATED_RESISTIVITY_MOHM_MM2_PER_M[input.phaseMaterial] * lineLengthM) / phaseSizeMm2;
  const isTt = input.earthingSystem === "TT";
  const rPeOrEarthMohm = isTt
    ? (raOhm + rbOhm) * 1000
    : (HEATED_RESISTIVITY_MOHM_MM2_PER_M[input.peMaterial] * lineLengthM) / peSizeMm2;
  const xLineMohm = loopX0 * lineLengthM;

  const rTotalMohm = rTransMohm + rPhaseMohm + rPeOrEarthMohm;
  const xTotalMohm = xTransMohm + xLineMohm;
  const zsMohm = Math.hypot(rTotalMohm, xTotalMohm);
  const rOverXRatio = xTotalMohm > 0 ? rTotalMohm / xTotalMohm : null;

  const ik1A = (LV_PHASE_VOLTAGE_V * 1000) / zsMohm;
  const ik1PureReactanceA = xTotalMohm > 0 ? (LV_PHASE_VOLTAGE_V * 1000) / xTotalMohm : null;
  const sensitivityRatio = ik1A / instantTripCurrentA;
  const touchVoltageV = isTt ? raOhm * (rcdIdnMa / 1000) : null;

  const alerts: EngineeringAlert[] = [];
  let disconnectionCompliant = false;
  let complianceLabel = "";

  if (input.earthingSystem === "TN-C-S") {
    const minPenMm2 = input.peMaterial === "copper" ? 10 : 16;
    if (peSizeMm2 < minPenMm2) {
      alerts.push({
        id: "tncs-pen-min-section",
        level: "danger",
        title: `TN-C-S PEN 导体截面低于最小限值（${minPenMm2} mm²）`,
        detail: `GB 50054-2011 / GB 55024-2022 要求 PEN 线机械强度最低为铜 10 mm²、铝 16 mm²，且严禁断开 PEN 或装设可断开 PEN 的开关电器。`,
      });
    } else {
      alerts.push({
        id: "tncs-pen-rule",
        level: "warn",
        title: "TN-C-S PEN 导体强条提醒",
        detail: "PEN 导体严禁借用金属管道/外露可导电部分，严禁断开 PEN；分离点后 N 与 PE 须严格分开敷设。",
      });
    }
  }

  if (isTt) {
    if (rcdIdnMa <= 0) {
      disconnectionCompliant = false;
      complianceLabel = "TT 未配置 RCD";
      alerts.push({
        id: "tt-missing-rcd",
        level: "danger",
        title: "TT 制式单相接地仅靠过流开关无法可靠切断",
        detail: `当前大地返回总阻抗 Zs = ${formatEngineeringNumber(zsMohm / 1000, 2)} Ω，Ik(1) 仅 ${formatEngineeringNumber(ik1A, 1)} A，必须配置剩余电流动作保护器（RCD）并满足 Ra × IΔn ≤ 50 V。`,
      });
    } else if (touchVoltageV !== null && touchVoltageV > 50) {
      disconnectionCompliant = false;
      complianceLabel = "TT 接触电压超 50 V";
      alerts.push({
        id: "tt-touch-voltage-exceeded",
        level: "danger",
        title: `TT 接触电压 Ra × IΔn = ${formatEngineeringNumber(touchVoltageV, 1)} V > 50 V`,
        detail: `GB 50054-2011 第 5.2.8 条要求 Ra × IΔn ≤ 50 V；当前 Ra=${formatEngineeringNumber(raOhm, 1)} Ω、IΔn=${formatEngineeringNumber(rcdIdnMa, 0)} mA 超限，请降低接地电阻 Ra 或改用更小 IΔn 的 RCD。`,
      });
    } else {
      disconnectionCompliant = true;
      complianceLabel = "TT 满足 RCD 切断";
      alerts.push({
        id: "tt-rcd-ok",
        level: "ok",
        title: `TT 制式由 RCD 保护满足 Ra × IΔn = ${formatEngineeringNumber(touchVoltageV ?? 0, 2)} V ≤ 50 V`,
        detail: `纯过流脱扣 Ik(1)=${formatEngineeringNumber(ik1A, 1)} A 无法触发 Im=${formatEngineeringNumber(instantTripCurrentA, 0)} A，须依赖高灵敏 RCD 在 ≤${input.maxDisconnectionTimeS} s 内切断。`,
      });
    }
  } else {
    if (sensitivityRatio < 1.0) {
      disconnectionCompliant = false;
      complianceLabel = "灵敏度不足（拒动风险）";
      alerts.push({
        id: "tn-sensitivity-fail",
        level: "danger",
        title: `Ik(1) = ${formatEngineeringNumber(ik1A, 0)} A < 瞬时整定 Im = ${formatEngineeringNumber(instantTripCurrentA, 0)} A`,
        detail: `灵敏度比值 ${formatEngineeringNumber(sensitivityRatio, 2)} < 1.0，无法在 ${input.maxDisconnectionTimeS} s 内触发瞬时脱扣；建议增大相线/PE 截面、缩短距离、减小 Im 或改用短延时/RCD 保护。`,
      });
    } else if (sensitivityRatio < minSensitivityRatio) {
      disconnectionCompliant = false;
      complianceLabel = "灵敏度裕度不足";
      alerts.push({
        id: "tn-sensitivity-margin-low",
        level: "warn",
        title: `灵敏度比值 ${formatEngineeringNumber(sensitivityRatio, 2)} 低于目标 ${formatEngineeringNumber(minSensitivityRatio, 2)}`,
        detail: `虽略高于 Im（${formatEngineeringNumber(instantTripCurrentA, 0)} A），但计及故障点电弧电阻与温升裕度偏紧，建议使 Ik(1)/Im ≥ ${formatEngineeringNumber(minSensitivityRatio, 2)}。`,
      });
    } else {
      disconnectionCompliant = !alerts.some((a) => a.level === "danger");
      complianceLabel = disconnectionCompliant ? "满足灵敏度与切断要求" : "存在强条违例";
      alerts.push({
        id: "tn-sensitivity-ok",
        level: "ok",
        title: `单相接地灵敏度比值 ${formatEngineeringNumber(sensitivityRatio, 2)} ≥ ${formatEngineeringNumber(minSensitivityRatio, 2)}`,
        detail: `相保复阻抗 Zs = ${formatEngineeringNumber(zsMohm, 1)} mΩ（R=${formatEngineeringNumber(rTotalMohm, 1)} mΩ，X=${formatEngineeringNumber(xTotalMohm, 1)} mΩ），满足 ≤${input.maxDisconnectionTimeS} s 自动切断。`,
      });
    }
  }

  if (ik1PureReactanceA !== null && ik1PureReactanceA > ik1A * 1.5) {
    alerts.push({
      id: "lv-resistance-dominates-info",
      level: "ok",
      title: `复阻抗 R+jX 校核必要性（R/X = ${formatEngineeringNumber(rOverXRatio ?? 0, 2)}）`,
      detail: `若错误忽略低压电阻按纯电抗估算，电流将虚高至 ${formatEngineeringNumber(ik1PureReactanceA, 0)} A（实算 ${formatEngineeringNumber(ik1A, 0)} A），极易误判开关灵敏度合格。`,
    });
  }

  return {
    valid: true,
    rTransMohm: roundTo(rTransMohm, 2),
    xTransMohm: roundTo(xTransMohm, 2),
    rPhaseMohm: roundTo(rPhaseMohm, 2),
    rPeOrEarthMohm: roundTo(rPeOrEarthMohm, 2),
    xLineMohm: roundTo(xLineMohm, 2),
    rTotalMohm: roundTo(rTotalMohm, 2),
    xTotalMohm: roundTo(xTotalMohm, 2),
    zsMohm: roundTo(zsMohm, 2),
    rOverXRatio: rOverXRatio !== null ? roundTo(rOverXRatio, 2) : null,
    ik1A: roundTo(ik1A, 1),
    ik1PureReactanceA: ik1PureReactanceA !== null ? roundTo(ik1PureReactanceA, 1) : null,
    sensitivityRatio: roundTo(sensitivityRatio, 2),
    touchVoltageV: touchVoltageV !== null ? roundTo(touchVoltageV, 2) : null,
    disconnectionCompliant,
    complianceLabel,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 3. 电缆与母线热稳定最小截面校验（thermal-stability-sizing）
// ============================================================================

export type ThermalInsulationType =
  | "pvc"
  | "xlpe"
  | "rubber-60"
  | "mineral-pvc"
  | "custom";

export type ThermalProtectionType =
  | "breaker"
  | "current-limiting-fuse"
  | "non-limiting-fuse";

export const STANDARD_THERMAL_SECTIONS_MM2 = [
  1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630, 800, 1000,
  1200,
] as const;

export interface ThermalStabilityInput {
  readonly faultCurrentKa: number;
  readonly durationS: number;
  readonly material: ConductorMaterial;
  readonly insulation: ThermalInsulationType;
  readonly customC: number;
  readonly protectionType: ThermalProtectionType;
  readonly fuseRatedCurrentA: number;
  readonly cableAmpacityA: number;
  readonly endMinFaultCurrentA: number;
}

export interface ThermalExemptionCheck {
  readonly exempt: boolean;
  readonly clause: string;
  readonly summary: string;
}

export interface ThermalSectionCheckRow {
  readonly sectionMm2: number;
  readonly passes: boolean;
  readonly maxAllowableTimeS: number;
  readonly recommended: boolean;
}

export interface ThermalStabilityResult {
  readonly valid: boolean;
  readonly blockedNonAdiabatic: boolean;
  readonly pvcLargeSectionSwitched: boolean;
  readonly effectiveC: number | null;
  readonly minSectionMm2: number | null;
  readonly recommendedSectionMm2: number | null;
  readonly maxAllowableTimeAtRecommendedS: number | null;
  readonly thermalExemption: ThermalExemptionCheck;
  readonly sectionRows: readonly ThermalSectionCheckRow[];
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const THERMAL_C_TABLE: readonly {
  readonly insulation: Exclude<ThermalInsulationType, "custom">;
  readonly label: string;
  readonly condition: string;
  readonly initialTempC: number;
  readonly finalTempC: number;
  readonly copperC: number;
  readonly aluminumC: number | null;
}[] = [
  {
    insulation: "pvc",
    label: "聚氯乙烯（PVC）",
    condition: "≤ 300 mm²",
    initialTempC: 70,
    finalTempC: 160,
    copperC: 115,
    aluminumC: 76,
  },
  {
    insulation: "pvc",
    label: "聚氯乙烯（PVC）",
    condition: "> 300 mm²",
    initialTempC: 70,
    finalTempC: 140,
    copperC: 103,
    aluminumC: 68,
  },
  {
    insulation: "xlpe",
    label: "交联聚乙烯（XLPE / EPR）",
    condition: "全系列",
    initialTempC: 90,
    finalTempC: 250,
    copperC: 143,
    aluminumC: 94,
  },
  {
    insulation: "rubber-60",
    label: "60°C 橡胶绝缘",
    condition: "全系列",
    initialTempC: 60,
    finalTempC: 200,
    copperC: 141,
    aluminumC: 93,
  },
  {
    insulation: "mineral-pvc",
    label: "矿物绝缘（PVC 护套）",
    condition: "全系列（仅铜）",
    initialTempC: 70,
    finalTempC: 160,
    copperC: 115,
    aluminumC: null,
  },
];

export const THERMAL_STABILITY_PRESETS: readonly PresetItem<ThermalStabilityInput>[] = [
  {
    id: "10kv-xlpe-breaker",
    label: "10 kV XLPE 铜芯电缆（Ik=25 kA, 0.3 s）",
    tag: "Cu XLPE · C=143 · 断路器",
    note: "典型 10 kV 断路器配出线：S_min ≈ 95.8 mm²，向上归整国标 120 mm²",
    data: {
      faultCurrentKa: 25,
      durationS: 0.3,
      material: "copper",
      insulation: "xlpe",
      customC: 143,
      protectionType: "breaker",
      fuseRatedCurrentA: 63,
      cableAmpacityA: 300,
      endMinFaultCurrentA: 3000,
    },
  },
  {
    id: "large-pvc-switch",
    label: "大截面 PVC 电缆自动切换 C（>300 mm²）",
    tag: "Cu PVC · 38 kA, 1.0 s · C=103",
    note: "按 C=115 初算 >300 mm²，自动切换至 GB 50054-2011 表 A.0.7 大截面 C=103",
    data: {
      faultCurrentKa: 38,
      durationS: 1.0,
      material: "copper",
      insulation: "pvc",
      customC: 115,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 400,
      endMinFaultCurrentA: 5000,
    },
  },
  {
    id: "lv-fuse-exempt",
    label: "低压 60 A / 限流熔断器免校验回路",
    tag: "GB 50217 §3.6.7 免校验",
    note: "采用限流熔断器或 ≤60 A 熔断器保护的低压回路可免予最小热稳定截面校验",
    data: {
      faultCurrentKa: 15,
      durationS: 0.2,
      material: "copper",
      insulation: "pvc",
      customC: 115,
      protectionType: "current-limiting-fuse",
      fuseRatedCurrentA: 60,
      cableAmpacityA: 80,
      endMinFaultCurrentA: 900,
    },
  },
  {
    id: "al-xlpe-feeder",
    label: "铝合金/铝芯 XLPE 动力干线（20 kA, 0.5 s）",
    tag: "Al XLPE · C=94 · 185 mm²",
    note: "铝芯 XLPE 绝缘取 C=94，S_min ≈ 150.5 mm²，归整至 185 mm²",
    data: {
      faultCurrentKa: 20,
      durationS: 0.5,
      material: "aluminum",
      insulation: "xlpe",
      customC: 94,
      protectionType: "breaker",
      fuseRatedCurrentA: 100,
      cableAmpacityA: 250,
      endMinFaultCurrentA: 2500,
    },
  },
];

function evaluateThermalExemption(input: ThermalStabilityInput): ThermalExemptionCheck {
  if (input.protectionType === "current-limiting-fuse") {
    return {
      exempt: true,
      clause: "GB 50217-2018 第 3.6.7 条第 1 款",
      summary: "采用限流熔断器保护，符合免予校验最小热稳定截面条件（仍须校核载流量与保护配合）。",
    };
  }
  if (input.protectionType === "non-limiting-fuse") {
    const fuseA = parsePositiveNumber(input.fuseRatedCurrentA);
    const izA = parsePositiveNumber(input.cableAmpacityA);
    const ikMinA = parsePositiveNumber(input.endMinFaultCurrentA);
    if (fuseA !== null && fuseA <= 60) {
      return {
        exempt: true,
        clause: "GB 50217-2018 第 3.6.7 条第 1 款",
        summary: `熔断器额定电流 ${formatEngineeringNumber(fuseA, 0)} A ≤ 60 A，可免予校验热稳定最小截面。`,
      };
    }
    if (
      fuseA !== null &&
      izA !== null &&
      ikMinA !== null &&
      fuseA <= 2.5 * izA &&
      ikMinA > 5 * fuseA
    ) {
      return {
        exempt: true,
        clause: "GB 50217-2018 第 3.6.7 条第 2 款",
        summary: `满足熔断体额定电流 ≤ 2.5×Iz（${formatEngineeringNumber(2.5 * izA, 0)} A）且末端最小短路电流 > 5×In（${formatEngineeringNumber(5 * fuseA, 0)} A），可免予校验。`,
      };
    }
    return {
      exempt: false,
      clause: "GB 50217-2018 第 3.6.7 条",
      summary: "非限流熔断器 > 60 A 且未同时满足 IN ≤ 2.5 Iz 与 Ik,min > 5 IN，须按常规绝热公式校验热稳定截面。",
    };
  }
  return {
    exempt: false,
    clause: "GB 50217-2018 第 3.6.7 条",
    summary: "断路器保护回路不适用熔断器免校验条款，须按公式 S_min = I√t / C 校核。",
  };
}

/**
 * 依据 GB 50217-2018 与 GB 50054-2011 校验电缆与母线热稳定最小截面并归整至国标标称截面。
 */
export function solveThermalStabilitySizing(input: ThermalStabilityInput): ThermalStabilityResult {
  const faultCurrentKa = parsePositiveNumber(input.faultCurrentKa);
  const durationS = parsePositiveNumber(input.durationS);
  const customC = parsePositiveNumber(input.customC);
  const thermalExemption = evaluateThermalExemption(input);

  if (faultCurrentKa === null || durationS === null) {
    return {
      valid: false,
      blockedNonAdiabatic: false,
      pvcLargeSectionSwitched: false,
      effectiveC: null,
      minSectionMm2: null,
      recommendedSectionMm2: null,
      maxAllowableTimeAtRecommendedS: null,
      thermalExemption,
      sectionRows: [],
      alerts: [
        {
          id: "invalid-thermal-input",
          level: "danger",
          title: "输入参数无效",
          detail: "预期短路电流 I (kA) 与持续切断时间 t (s) 须为严格大于 0 的数值。",
        },
      ],
      overallSeverity: "danger",
    };
  }

  if (durationS > 5) {
    return {
      valid: false,
      blockedNonAdiabatic: true,
      pvcLargeSectionSwitched: false,
      effectiveC: null,
      minSectionMm2: null,
      recommendedSectionMm2: null,
      maxAllowableTimeAtRecommendedS: null,
      thermalExemption,
      sectionRows: [],
      alerts: [
        {
          id: "non-adiabatic-blocked",
          level: "danger",
          title: `短路持续时间 t = ${formatEngineeringNumber(durationS, 2)} s > 5 s（非绝热工况阻断）`,
          detail:
            "GB 50054-2011 第 6.2.4 条及 GB 50217-2018 附录 E 绝热公式 S_min = I√t / C 仅适用于 t ≤ 5 s；超过 5 s 散热不可忽略，严禁套用绝热公式，须核对保护整定时间并采用非绝热传热计算。",
        },
      ],
      overallSeverity: "danger",
    };
  }

  if (input.insulation === "mineral-pvc" && input.material === "aluminum") {
    return {
      valid: false,
      blockedNonAdiabatic: false,
      pvcLargeSectionSwitched: false,
      effectiveC: null,
      minSectionMm2: null,
      recommendedSectionMm2: null,
      maxAllowableTimeAtRecommendedS: null,
      thermalExemption,
      sectionRows: [],
      alerts: [
        {
          id: "mineral-aluminum-unsupported",
          level: "danger",
          title: "矿物绝缘（PVC 护套）未收录铝导体 C 值",
          detail: "GB 50054-2011 表 A.0.7 矿物绝缘电缆仅列明铜导体（C=115），请改选铜导体或切换至自定义 C 覆写。",
        },
      ],
      overallSeverity: "danger",
    };
  }

  if (input.insulation === "custom" && customC === null) {
    return {
      valid: false,
      blockedNonAdiabatic: false,
      pvcLargeSectionSwitched: false,
      effectiveC: null,
      minSectionMm2: null,
      recommendedSectionMm2: null,
      maxAllowableTimeAtRecommendedS: null,
      thermalExemption,
      sectionRows: [],
      alerts: [
        {
          id: "invalid-custom-c",
          level: "danger",
          title: "自定义热稳定系数 C 无效",
          detail: "请输入大于 0 的自定义 C 值（A·√s/mm²）。",
        },
      ],
      overallSeverity: "danger",
    };
  }

  const faultCurrentA = faultCurrentKa * 1000;
  const iSqrtT = faultCurrentA * Math.sqrt(durationS);
  let effectiveC: number;
  let pvcLargeSectionSwitched = false;

  if (input.insulation === "custom") {
    effectiveC = customC!;
  } else if (input.insulation === "pvc") {
    const cLe300 = input.material === "copper" ? 115 : 76;
    const cGt300 = input.material === "copper" ? 103 : 68;
    const preliminary = iSqrtT / cLe300;
    if (preliminary > 300) {
      effectiveC = cGt300;
      pvcLargeSectionSwitched = true;
    } else {
      effectiveC = cLe300;
    }
  } else if (input.insulation === "xlpe") {
    effectiveC = input.material === "copper" ? 143 : 94;
  } else if (input.insulation === "rubber-60") {
    effectiveC = input.material === "copper" ? 141 : 93;
  } else {
    // mineral-pvc copper
    effectiveC = 115;
  }

  const minSectionMm2 = iSqrtT / effectiveC;
  const recommendedSectionMm2 =
    STANDARD_THERMAL_SECTIONS_MM2.find((section) => section >= minSectionMm2) ?? null;
  const maxAllowableTimeAtRecommendedS =
    recommendedSectionMm2 !== null
      ? Math.pow((recommendedSectionMm2 * effectiveC) / faultCurrentA, 2)
      : null;

  const recIndex =
    recommendedSectionMm2 !== null
      ? STANDARD_THERMAL_SECTIONS_MM2.indexOf(recommendedSectionMm2)
      : STANDARD_THERMAL_SECTIONS_MM2.length - 1;
  const startIdx = Math.max(0, recIndex - 2);
  const endIdx = Math.min(STANDARD_THERMAL_SECTIONS_MM2.length, startIdx + 6);
  const sectionRows: ThermalSectionCheckRow[] = STANDARD_THERMAL_SECTIONS_MM2.slice(
    startIdx,
    endIdx,
  ).map((section) => ({
    sectionMm2: section,
    passes: section >= minSectionMm2,
    maxAllowableTimeS: roundTo(Math.pow((section * effectiveC) / faultCurrentA, 2), 3),
    recommended: section === recommendedSectionMm2,
  }));

  const alerts: EngineeringAlert[] = [];

  if (pvcLargeSectionSwitched) {
    alerts.push({
      id: "pvc-large-section-c-switched",
      level: "warn",
      title: `PVC 截面 > 300 mm² 自动切换 C = ${effectiveC}`,
      detail: `按 ≤300 mm² 初算已超过 300 mm²，依据 GB 50054-2011 表 A.0.7 自动切换最终温度限值 140°C 对应的 C=${effectiveC}（铜 103 / 铝 68）。`,
    });
  }

  if (thermalExemption.exempt) {
    alerts.push({
      id: "fuse-thermal-exempt",
      level: "ok",
      title: `满足热稳定免校验条件（${thermalExemption.clause}）`,
      detail: thermalExemption.summary,
    });
  }

  if (recommendedSectionMm2 === null) {
    alerts.push({
      id: "exceeds-single-core-max",
      level: "warn",
      title: `S_min = ${formatEngineeringNumber(minSectionMm2, 1)} mm² 超出单根常规标称截面（1200 mm²）`,
      detail: "建议缩短保护切除时间 t、采用多根并联电缆或换用大规格矩形铜/铝母线并自定义母线 C 值校核。",
    });
  } else if (!pvcLargeSectionSwitched && !thermalExemption.exempt) {
    alerts.push({
      id: "thermal-stability-ok",
      level: "ok",
      title: `最小热稳定截面 ${formatEngineeringNumber(minSectionMm2, 2)} mm² → 归整国标 ${recommendedSectionMm2} mm²`,
      detail: `选用 ${recommendedSectionMm2} mm² 时绝热允许最大短路时间 ${formatEngineeringNumber(maxAllowableTimeAtRecommendedS ?? 0, 3)} s ≥ ${formatEngineeringNumber(durationS, 2)} s。`,
    });
  }

  return {
    valid: true,
    blockedNonAdiabatic: false,
    pvcLargeSectionSwitched,
    effectiveC,
    minSectionMm2: roundTo(minSectionMm2, 2),
    recommendedSectionMm2,
    maxAllowableTimeAtRecommendedS:
      maxAllowableTimeAtRecommendedS !== null ? roundTo(maxAllowableTimeAtRecommendedS, 3) : null,
    thermalExemption,
    sectionRows,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}


