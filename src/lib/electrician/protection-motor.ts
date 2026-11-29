import {
  COPPER_PVC_B1_30C_OPTIONS,
  type ConductorB1Entry,
} from "./cable";
import {
  overallAlertSeverity,
  parsePositiveNumber,
  parsePowerFactor,
  roundTo,
  SQRT3,
  type AlertLevel,
  type ElectricianAlert,
  type LoadCurve,
  type PhaseMode,
  type PresetItem,
} from "./common";

// ============================================================================
// 1. 断路器与漏保选型（breaker-rcd-selector）
// ============================================================================

export type BreakerLoadScenario =
  | "resistive"
  | "lighting"
  | "socket-wet"
  | "direct-motor"
  | "transformer-welder"
  | "trunk-feeder";

export type BreakerDeviceType = "MCB" | "MCCB" | "ACB";
export type RcdRecommendation = "30mA-instant" | "selective-delayed" | "optional";
export type IzSourceMode = "quick" | "manual";

export { COPPER_PVC_B1_30C_OPTIONS as CONDUCTOR_IZ_B1_30C, type ConductorB1Entry };

export const MCB_PREFERRED_RATINGS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125] as const;
export const MCCB_PREFERRED_RATINGS = [160, 200, 250, 315, 400, 500, 630] as const;
export const ALL_PREFERRED_BREAKER_RATINGS = [
  ...MCB_PREFERRED_RATINGS,
  ...MCCB_PREFERRED_RATINGS,
] as const;

export interface ScenarioCurveMeta {
  readonly scenario: BreakerLoadScenario;
  readonly label: string;
  readonly defaultCurve: LoadCurve;
  readonly defaultRcd30mA: boolean;
  readonly note: string;
}

export const BREAKER_SCENARIOS: readonly ScenarioCurveMeta[] = [
  {
    scenario: "resistive",
    label: "纯阻性负载 / 电加热 / 电阻炉",
    defaultCurve: "B",
    defaultRcd30mA: false,
    note: "无冲击电流，推荐 B 型曲线（3–5 In）实现更灵敏短路保护",
  },
  {
    scenario: "lighting",
    label: "照明回路（LED / 荧光灯）",
    defaultCurve: "C",
    defaultRcd30mA: false,
    note: "含驱动器合闸涌流，常规采用 C 型曲线（5–10 In）",
  },
  {
    scenario: "socket-wet",
    label: "插座 / 家用电器 / 潮湿及手持设备",
    defaultCurve: "C",
    defaultRcd30mA: true,
    note: "GB 51348-2019 第 7.5.5 条强制要求装设 ≤ 30 mA 瞬时 RCD/RCBO",
  },
  {
    scenario: "direct-motor",
    label: "直接起动三相电机",
    defaultCurve: "D",
    defaultRcd30mA: false,
    note: "起动冲击 5–7 IN，需 D 型曲线并单独配合热继电器过载保护",
  },
  {
    scenario: "transformer-welder",
    label: "控制变压器 / 焊机 / 高感性冲击负荷",
    defaultCurve: "D",
    defaultRcd30mA: false,
    note: "励磁涌流或瞬时冲击大，推荐 D 型曲线（10–20 In）",
  },
  {
    scenario: "trunk-feeder",
    label: "配电总开关 / 二级干线",
    defaultCurve: "C",
    defaultRcd30mA: false,
    note: "干线重点关注上下级选择性与 >125 A 禁用 30 mA 瞬时漏保",
  },
];

export interface BreakerRcdInput {
  readonly phase: PhaseMode;
  readonly loadScenario: BreakerLoadScenario;
  readonly curveOverride: LoadCurve | null;
  readonly designCurrentA: number;
  readonly izSource: IzSourceMode;
  readonly quickSizeMm2: number;
  readonly manualIzA: number;
  readonly manualInA: number | null;
  readonly requireRcd30mA: boolean;
}

export interface BreakerRcdResult {
  readonly valid: boolean;
  readonly recommendedCurve: LoadCurve;
  readonly magneticRangeLabel: string;
  readonly selectedInA: number | null;
  readonly breakerType: BreakerDeviceType;
  readonly resolvedIzA: number | null;
  readonly coexistsIbInIz: boolean;
  readonly i2LimitA: number | null;
  readonly rcdRecommendation: RcdRecommendation;
  readonly rcdLabel: string;
  readonly suggestMotorStarDelta: boolean;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

export const BREAKER_PRESETS: readonly PresetItem<BreakerRcdInput>[] = [
  {
    id: "home-socket-20a",
    label: "厨房插座 4 mm² 回路",
    tag: "单相 · C25 + 30mA",
    note: "单相 220V 22 A 负荷配合 4 mm² 铜线 (Iz=32 A) 与 30 mA RCBO",
    data: {
      phase: "single",
      loadScenario: "socket-wet",
      curveOverride: null,
      designCurrentA: 22,
      izSource: "quick",
      quickSizeMm2: 4,
      manualIzA: 32,
      manualInA: null,
      requireRcd30mA: true,
    },
  },
  {
    id: "heater-b-curve",
    label: "纯阻性电采暖 6.5 kW",
    tag: "单相 · B32",
    note: "无冲击电流阻性负载匹配 B 型瞬时脱扣曲线（3–5 In）",
    data: {
      phase: "single",
      loadScenario: "resistive",
      curveOverride: null,
      designCurrentA: 29.5,
      izSource: "quick",
      quickSizeMm2: 6,
      manualIzA: 41,
      manualInA: null,
      requireRcd30mA: false,
    },
  },
  {
    id: "motor-15kw-d",
    label: "15 kW 水泵直接起动",
    tag: "三相 · D32 + 热继",
    note: "直接起动三相电机匹配 D 型曲线，提示配合热继电器与星三角评估",
    data: {
      phase: "three",
      loadScenario: "direct-motor",
      curveOverride: null,
      designCurrentA: 28,
      izSource: "quick",
      quickSizeMm2: 6,
      manualIzA: 36,
      manualInA: null,
      requireRcd30mA: false,
    },
  },
  {
    id: "in-gt-iz-fault",
    label: "In > Iz 失配红线演示",
    tag: "保护失配告警",
    note: "22 A 负荷选 2.5 mm² 三相穿管（Iz=21 A），空开 25 A 大于导线载流量",
    data: {
      phase: "three",
      loadScenario: "socket-wet",
      curveOverride: null,
      designCurrentA: 22,
      izSource: "quick",
      quickSizeMm2: 2.5,
      manualIzA: 21,
      manualInA: null,
      requireRcd30mA: true,
    },
  },
  {
    id: "trunk-185a-mccb",
    label: "185 A 干线 MCCB 漏保校验",
    tag: "三相 · 禁 30mA",
    note: "> 125 A 干线勾选 30 mA 瞬时漏保时触发禁止提示，引导改选分级延时 RCD",
    data: {
      phase: "three",
      loadScenario: "trunk-feeder",
      curveOverride: null,
      designCurrentA: 185,
      izSource: "quick",
      quickSizeMm2: 95,
      manualIzA: 207,
      manualInA: null,
      requireRcd30mA: true,
    },
  },
];

function magneticRangeForCurve(curve: LoadCurve, breakerType: BreakerDeviceType): string {
  if (breakerType !== "MCB") {
    return breakerType === "MCCB"
      ? "MCCB 可调瞬时/短延时脱扣（GB/T 14048.2）"
      : "ACB 框架断路器三段保护整定（GB/T 14048.2）";
  }
  if (curve === "B") return "B 型曲线：3 In ~ 5 In";
  if (curve === "C") return "C 型曲线：5 In ~ 10 In";
  return "D 型曲线：10 In ~ 20 In";
}

function lookupQuickIz(sizeMm2: number, phase: PhaseMode): number | null {
  const row = COPPER_PVC_B1_30C_OPTIONS.find((item) => item.sizeMm2 === sizeMm2);
  if (!row) return null;
  return phase === "single" ? row.singleIzA : row.threeIzA;
}

function resolvePreferredIn(ib: number, manualInA: number | null): { inA: number | null; type: BreakerDeviceType } {
  if (manualInA !== null && Number.isFinite(manualInA) && manualInA > 0) {
    const type: BreakerDeviceType =
      manualInA <= 125 ? "MCB" : manualInA <= 630 ? "MCCB" : "ACB";
    return { inA: manualInA, type };
  }
  for (const rating of ALL_PREFERRED_BREAKER_RATINGS) {
    if (rating >= ib) {
      return { inA: rating, type: rating <= 125 ? "MCB" : "MCCB" };
    }
  }
  return { inA: null, type: "ACB" };
}

/**
 * 求解断路器 B/C/D 曲线、MCB/MCCB/ACB 额定电流、Ib <= In <= Iz 配合及 RCD 漏保配置。
 */
export function solveBreakerRcdSelection(input: BreakerRcdInput): BreakerRcdResult {
  const alerts: ElectricianAlert[] = [];
  const scenarioMeta =
    BREAKER_SCENARIOS.find((item) => item.scenario === input.loadScenario) ?? BREAKER_SCENARIOS[2];
  const recommendedCurve = input.curveOverride ?? scenarioMeta.defaultCurve;

  const ib = parsePositiveNumber(input.designCurrentA);
  const iz =
    input.izSource === "quick"
      ? lookupQuickIz(input.quickSizeMm2, input.phase)
      : parsePositiveNumber(input.manualIzA);

  if (ib === null) {
    alerts.push({
      id: "invalid-ib",
      level: "danger",
      title: "计算电流 Ib 无效",
      detail: "请输入大于 0 A 的回路计算电流 Ib，以便匹配额定电流 In 与校验过负荷配合。",
    });
  }
  if (iz === null) {
    alerts.push({
      id: "invalid-iz",
      level: "danger",
      title: "导线参考载流量 Iz 无效",
      detail: "请选择有效标称截面或手填大于 0 A 的导线校正后允许载流量 Iz。",
    });
  }

  if (ib === null || iz === null) {
    return {
      valid: false,
      recommendedCurve,
      magneticRangeLabel: magneticRangeForCurve(recommendedCurve, "MCB"),
      selectedInA: null,
      breakerType: "MCB",
      resolvedIzA: iz,
      coexistsIbInIz: false,
      i2LimitA: null,
      rcdRecommendation: input.requireRcd30mA ? "30mA-instant" : "optional",
      rcdLabel: "待输入有效电流后判定",
      suggestMotorStarDelta: input.loadScenario === "direct-motor",
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const { inA, type } = resolvePreferredIn(ib, input.manualInA);
  const magneticRangeLabel = magneticRangeForCurve(recommendedCurve, type);
  const suggestMotorStarDelta =
    input.loadScenario === "direct-motor" || recommendedCurve === "D";

  if (type === "ACB" && inA === null) {
    alerts.push({
      id: "acb-over-630",
      level: "warn",
      title: `计算电流 Ib (${ib} A) > 630 A，需改用 ACB 框架断路器`,
      detail: "常规 MCB（6–125 A）与 MCCB（160–630 A）已无法覆盖，应按 GB/T 14048.2-2020 选用 800–6300 A 框架断路器（ACB），并由设计院核算短路分断能力与母线排规格。",
    });
  }

  let coexistsIbInIz = false;
  if (inA !== null) {
    if (inA < ib) {
      alerts.push({
        id: "in-lt-ib",
        level: "danger",
        title: `额定电流偏小：断路器 In (${inA} A) < 计算电流 Ib (${ib} A)`,
        detail: "断路器将在正常运行电流下过载热脱扣跳闸，请上调断路器 In 档位至 ≥ Ib。",
      });
    } else if (inA > iz) {
      alerts.push({
        id: "in-gt-iz",
        level: "danger",
        title: `保护失配红线：In (${inA} A) > 导线载流量 Iz (${iz} A)`,
        detail: "违反 GB 50054-2011 第 6.3.3 条 Ib ≤ In ≤ Iz：线路长期过载发热而断路器不脱扣，请增大导线标称截面或降低断路器整定电流。",
      });
    } else {
      coexistsIbInIz = true;
    }
  }

  const isOver125 = ib > 125 || (inA !== null && inA > 125);
  let rcdRecommendation: RcdRecommendation = "optional";
  let rcdLabel = "按场所要求选配 RCD";

  if (isOver125) {
    rcdRecommendation = "selective-delayed";
    rcdLabel = "100–300 mA 选择型延时 RCD（0.1–0.3 s）";
    if (input.requireRcd30mA) {
      alerts.push({
        id: "rcd-trunk-over-125",
        level: "danger",
        title: "大电流干线（> 125 A）禁止装设 30 mA 瞬时漏保",
        detail: "GB/T 13955-2017 指出干线固有对地泄漏电流必然导致 30 mA 瞬时漏保误跳闸；干线应改用 100–300 mA（0.1–0.3 s 延时）选择型 RCD，在末端支路分设 ≤ 30 mA 瞬时型形成级差配合。",
      });
    } else {
      alerts.push({
        id: "rcd-trunk-selective",
        level: "warn",
        title: "干线（> 125 A）漏保须采用分级延时配合",
        detail: "若干线设置火灾或接地故障漏电保护，请选用 100–300 mA 且带 0.1–0.3 s 延时的选择型 RCD，严禁装设 30 mA 瞬时型。",
      });
    }
  } else if (input.requireRcd30mA) {
    rcdRecommendation = "30mA-instant";
    rcdLabel = "≤ 30 mA 瞬时型 RCD / RCBO";
    alerts.push({
      id: "rcd-30ma-ok",
      level: "ok",
      title: "末端电击附加防护：配置 ≤ 30 mA 瞬时型 RCD / RCBO",
      detail: "符合 GB 51348-2019 第 7.5.5 条与 GB/T 16916.1/16917.1（IΔn0 = 15 mA 不动作，5 IΔn 下 ≤ 0.04 s 分断）；注意 RCD 仅作附加防护，不可替代 PE 保护接地（GB 50054-2011 第 5.1.12 条）。",
    });
  } else if (input.loadScenario === "socket-wet") {
    rcdRecommendation = "30mA-instant";
    rcdLabel = "强制要求 ≤ 30 mA 瞬时 RCD";
    alerts.push({
      id: "rcd-socket-mandatory",
      level: "danger",
      title: "插座/潮湿/手持回路必须配置 ≤ 30 mA RCD",
      detail: "依据 GB 51348-2019 第 7.5.5 条强制规定，家用电器及插座、手持/移动/室外设备末端回路须设置 ≤ 30 mA 剩余电流保护。",
    });
  }

  if (input.loadScenario === "direct-motor") {
    alerts.push({
      id: "direct-motor-thermal-relay",
      level: "warn",
      title: "直接起动电机请配合热继电器做过载保护",
      detail: "D 型断路器仅承担短路与起动涌流避让，无法替代电机精确过载热保护；请配合热继电器整定，若功率较大需评估星三角降压起动（详见「三相电机与星三角起动」）。",
    });
  } else if (recommendedCurve === "D") {
    alerts.push({
      id: "d-curve-sensitivity",
      level: "warn",
      title: "D 型曲线瞬时脱扣门槛高（10–20 In），需核对末端短路灵敏度",
      detail: "依据 GB 50054-2011 第 6.2.4 条，回路末端最小短路电流须 ≥ 1.3 倍瞬时脱扣上限电流；长距离配电务必核查短路阻抗，电机负荷应另配热继电器。",
    });
  }

  if (coexistsIbInIz && inA !== null && !alerts.some((a) => a.level === "danger")) {
    alerts.unshift({
      id: "ib-in-iz-ok",
      level: "ok",
      title: `配合校验通过：Ib (${ib} A) ≤ In (${inA} A) ≤ Iz (${iz} A)`,
      detail:
        type === "MCB"
          ? `满足 GB 50054-2011 第 6.3.3 条：约定动作电流 I2 = 1.45×In = ${roundTo(1.45 * inA, 1)} A ≤ 1.45×Iz (${roundTo(1.45 * iz, 1)} A)。`
          : `满足 GB 50054-2011 第 6.3.3 条 Ib ≤ In ≤ Iz；塑壳长延时及 I2 动作倍数请按厂家脱扣曲线核定。`,
    });
  }

  return {
    valid: true,
    recommendedCurve,
    magneticRangeLabel,
    selectedInA: inA,
    breakerType: type,
    resolvedIzA: iz,
    coexistsIbInIz,
    i2LimitA: inA !== null && type === "MCB" ? roundTo(1.45 * inA, 1) : null,
    rcdRecommendation,
    rcdLabel,
    suggestMotorStarDelta,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 2. 三相电机与星三角起动（motor-star-delta）
// ============================================================================

export type MotorLoadType = "light-no-load" | "heavy-load";
export type ThermalRelayPlacement = "line-side" | "phase-winding";

export interface MotorStarDeltaInput {
  readonly ratedPowerKw: number;
  readonly voltageV: number;
  readonly efficiency: number;
  readonly powerFactor: number;
  readonly dolMultiplier: number;
  readonly loadType: MotorLoadType;
  readonly relayPlacement: ThermalRelayPlacement;
}

export interface MotorStarDeltaResult {
  readonly valid: boolean;
  readonly exactRatedCurrentA: number | null;
  readonly ruleOfThumbCurrentA: number | null;
  readonly estimateDiffPct: number | null;
  readonly dolStartingCurrentA: number | null;
  readonly dolStartingMinA: number | null;
  readonly dolStartingMaxA: number | null;
  readonly starDeltaStartingCurrentA: number | null;
  readonly starDeltaStartingMinA: number | null;
  readonly starDeltaStartingMaxA: number | null;
  readonly starDeltaTorqueRatio: number;
  readonly contactorKm1CurrentA: number | null;
  readonly contactorKm2CurrentA: number | null;
  readonly contactorKm3CurrentA: number | null;
  readonly contactorKm1FrameA: number | null;
  readonly contactorKm2FrameA: number | null;
  readonly contactorKm3FrameA: number | null;
  readonly thermalRelayLineMinA: number | null;
  readonly thermalRelayLineMaxA: number | null;
  readonly thermalRelayWindingA: number | null;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

const CONTACTOR_AC3_FRAMES = [9, 12, 18, 25, 32, 38, 40, 50, 65, 80, 95, 115, 150, 170, 205, 245, 300, 400, 500, 630] as const;

function pickContactorFrame(currentA: number): number | null {
  for (const frame of CONTACTOR_AC3_FRAMES) {
    if (frame >= currentA) return frame;
  }
  return null;
}

export const MOTOR_STAR_DELTA_PRESETS: readonly PresetItem<MotorStarDeltaInput>[] = [
  {
    id: "pump-15kw",
    label: "15 kW 离心水泵",
    tag: "轻载 · Y-Δ 起动",
    note: "常见 15 kW 380V 离心水泵（η=0.90, cosφ=0.86），星三角空载/轻载起动",
    data: {
      ratedPowerKw: 15,
      voltageV: 380,
      efficiency: 0.9,
      powerFactor: 0.86,
      dolMultiplier: 6,
      loadType: "light-no-load",
      relayPlacement: "line-side",
    },
  },
  {
    id: "fan-30kw",
    label: "30 kW 排风机",
    tag: "轻载 · 热继相内 0.58 IN",
    note: "对比 2 A/kW 经验估算 (60 A) 与铭牌精算额定电流，演示热继电器相内整定",
    data: {
      ratedPowerKw: 30,
      voltageV: 380,
      efficiency: 0.92,
      powerFactor: 0.87,
      dolMultiplier: 6,
      loadType: "light-no-load",
      relayPlacement: "phase-winding",
    },
  },
  {
    id: "chiller-55kw",
    label: "55 kW 空压机/循环泵",
    tag: "大功率 · 2 A/kW 差异",
    note: "大功率高效率电机实际电流常略低于 2 A/kW 经验口诀",
    data: {
      ratedPowerKw: 55,
      voltageV: 380,
      efficiency: 0.94,
      powerFactor: 0.89,
      dolMultiplier: 6.5,
      loadType: "light-no-load",
      relayPlacement: "line-side",
    },
  },
  {
    id: "crusher-45kw-heavy",
    label: "45 kW 破碎机重载边界",
    tag: "重载禁用 Y-Δ",
    note: "重载起动设备选 Y-Δ 会因转矩跌落至 1/3 而堵转，触发改选软起/变频器强告警",
    data: {
      ratedPowerKw: 45,
      voltageV: 380,
      efficiency: 0.93,
      powerFactor: 0.88,
      dolMultiplier: 6.5,
      loadType: "heavy-load",
      relayPlacement: "line-side",
    },
  },
];

/**
 * 求解三相异步电动机 2 A/kW 经验电流 vs 铭牌精算额定电流、DOL vs Y-Δ 起动电流/转矩、
 * KM1/KM2/KM3 接触器选型参考与热继电器主线 (1.0–1.05 IN) / 绕组相内 (0.58 IN) 整定边界。
 */
export function solveMotorStarDelta(input: MotorStarDeltaInput): MotorStarDeltaResult {
  const alerts: ElectricianAlert[] = [];

  const powerKw = parsePositiveNumber(input.ratedPowerKw);
  const voltageV = parsePositiveNumber(input.voltageV);
  const efficiency = parsePowerFactor(input.efficiency);
  const powerFactor = parsePowerFactor(input.powerFactor);
  const dolMultiplier = parsePositiveNumber(input.dolMultiplier);

  if (powerKw === null) {
    alerts.push({
      id: "invalid-power",
      level: "danger",
      title: "电机额定功率无效",
      detail: "请输入大于 0 kW 的电机额定功率 PN。",
    });
  }
  if (voltageV === null) {
    alerts.push({
      id: "invalid-voltage",
      level: "danger",
      title: "额定电压无效",
      detail: "请输入大于 0 V 的三相线电压（常规为 380 V）。",
    });
  }
  if (efficiency === null || powerFactor === null) {
    alerts.push({
      id: "invalid-eta-pf",
      level: "danger",
      title: "效率 η 或功率因数 cosφ 越界",
      detail: "效率 η 与功率因数 cosφ 均须位于 (0, 1] 区间内。",
    });
  }
  if (dolMultiplier === null) {
    alerts.push({
      id: "invalid-dol",
      level: "danger",
      title: "全压起动倍数无效",
      detail: "全压直接起动电流倍数一般取 5 ~ 7 倍额定电流 IN。",
    });
  }

  if (
    powerKw === null ||
    voltageV === null ||
    efficiency === null ||
    powerFactor === null ||
    dolMultiplier === null
  ) {
    return {
      valid: false,
      exactRatedCurrentA: null,
      ruleOfThumbCurrentA: null,
      estimateDiffPct: null,
      dolStartingCurrentA: null,
      dolStartingMinA: null,
      dolStartingMaxA: null,
      starDeltaStartingCurrentA: null,
      starDeltaStartingMinA: null,
      starDeltaStartingMaxA: null,
      starDeltaTorqueRatio: 1 / 3,
      contactorKm1CurrentA: null,
      contactorKm2CurrentA: null,
      contactorKm3CurrentA: null,
      contactorKm1FrameA: null,
      contactorKm2FrameA: null,
      contactorKm3FrameA: null,
      thermalRelayLineMinA: null,
      thermalRelayLineMaxA: null,
      thermalRelayWindingA: null,
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const exactIn = (powerKw * 1000) / (SQRT3 * voltageV * efficiency * powerFactor);
  const ruleIn = powerKw * 2;
  const estimateDiffPct = ((ruleIn - exactIn) / exactIn) * 100;

  const dolCurrent = exactIn * dolMultiplier;
  const ydCurrent = dolCurrent / 3;

  const km1Current = exactIn * 0.58;
  const km3Current = exactIn * 0.58;
  const km2Current = exactIn * 0.33;

  const lineMin = exactIn * 1.0;
  const lineMax = exactIn * 1.05;
  const winding = exactIn * 0.58;

  if (input.loadType === "heavy-load") {
    alerts.push({
      id: "heavy-load-forbidden",
      level: "danger",
      title: "重载起动工况严禁采用星三角（Y-Δ）降压起动",
      detail: "Y-Δ 起动转矩仅剩全压起动的 1/3（33.3%），带载或重载机械（如破碎机、满载输送机、活塞压缩机）极易堵转烧毁绕组；请改用软起动器或变频器。",
    });
  }

  alerts.push({
    id: "star-delta-light-load-only",
    level: "warn",
    title: "仅适用于空载/轻载且额定 Δ 接法电机",
    detail: "星三角起动要求电机铭牌在 380 V 下为三角形（Δ）接法且引出 6 根绕组端子；起动转矩同步降至全压的 1/3，仅适合离心泵、风机等空载或轻载起动。",
  });

  if (input.relayPlacement === "phase-winding") {
    alerts.push({
      id: "relay-phase-winding-note",
      level: "ok",
      title: `热继电器装于绕组相内（KM1 支路）：整定为 0.58 IN ≈ ${roundTo(winding, 2)} A`,
      detail: `相内仅流过相电流（IN / √3 ≈ 0.58 IN）。若改装在进线主干线上，则必须按主线电流 1.0–1.05 IN（${roundTo(lineMin, 2)}–${roundTo(lineMax, 2)} A）整定；两者严禁混淆！`,
    });
  } else {
    alerts.push({
      id: "relay-line-side-note",
      level: "ok",
      title: `热继电器装于主线进线侧：整定为 1.0–1.05 IN ≈ ${roundTo(lineMin, 2)}–${roundTo(lineMax, 2)} A`,
      detail: `主线流过全额线电流。若热继电器串联在 KM1 支路（绕组相内），则须按 0.58 IN（${roundTo(winding, 2)} A）整定，否则热继电器无法在堵转时及时动作。`,
    });
  }

  if (dolMultiplier < 5 || dolMultiplier > 7) {
    alerts.push({
      id: "dol-range-note",
      level: "warn",
      title: `当前全压起动倍数 ${dolMultiplier} IN 超出常见 5–7 IN 区间`,
      detail: "常规鼠笼式三相异步电动机全压直接起动电流约为额定电流 IN 的 5–7 倍，具体以电机样本或实测堵转电流为准。",
    });
  }

  return {
    valid: true,
    exactRatedCurrentA: roundTo(exactIn, 2),
    ruleOfThumbCurrentA: roundTo(ruleIn, 2),
    estimateDiffPct: roundTo(estimateDiffPct, 2),
    dolStartingCurrentA: roundTo(dolCurrent, 2),
    dolStartingMinA: roundTo(exactIn * 5, 2),
    dolStartingMaxA: roundTo(exactIn * 7, 2),
    starDeltaStartingCurrentA: roundTo(ydCurrent, 2),
    starDeltaStartingMinA: roundTo((exactIn * 5) / 3, 2),
    starDeltaStartingMaxA: roundTo((exactIn * 7) / 3, 2),
    starDeltaTorqueRatio: roundTo(1 / 3, 3),
    contactorKm1CurrentA: roundTo(km1Current, 2),
    contactorKm2CurrentA: roundTo(km2Current, 2),
    contactorKm3CurrentA: roundTo(km3Current, 2),
    contactorKm1FrameA: pickContactorFrame(km1Current),
    contactorKm2FrameA: pickContactorFrame(km2Current),
    contactorKm3FrameA: pickContactorFrame(km3Current),
    thermalRelayLineMinA: roundTo(lineMin, 2),
    thermalRelayLineMaxA: roundTo(lineMax, 2),
    thermalRelayWindingA: roundTo(winding, 2),
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 3. 双控与多控开关接线仿真（two-way-switch-wiring）
// ============================================================================

export type SwitchTopologyId =
  | "single-1gang"
  | "two-way-1gang"
  | "multi-way-3loc"
  | "two-way-2gang";

export interface SwitchTopologyMeta {
  readonly id: SwitchTopologyId;
  readonly label: string;
  readonly shortDesc: string;
  readonly switchSummary: string;
}

export const SWITCH_TOPOLOGIES: readonly SwitchTopologyMeta[] = [
  {
    id: "single-1gang",
    label: "一开单控",
    shortDesc: "1 个单极开关控制 1 盏灯",
    switchSummary: "1 只单开单控开关（L 进 COM，L1 出灯控线）",
  },
  {
    id: "two-way-1gang",
    label: "一开双控",
    shortDesc: "2 地双控（如门厅与床头）",
    switchSummary: "2 只单开双控开关（S1/S2 之间敷设 2 根双联控制跳线）",
  },
  {
    id: "multi-way-3loc",
    label: "三地多控（含中途开关）",
    shortDesc: "3 地或以上控制同一灯具",
    switchSummary: "2 只单开双控（首末端）+ 1 只中途开关（4 端子直通/交叉切换）",
  },
  {
    id: "two-way-2gang",
    label: "双开双控",
    shortDesc: "2 地各自独立控制 2 路灯具",
    switchSummary: "2 只双开双控面板（A/B 两路各自敷设 2 根跳线，底盒间共 4 根跳线）",
  },
];

export interface SwitchWiringInput {
  readonly topology: SwitchTopologyId;
  readonly s1Top: boolean;
  readonly s2Top: boolean;
  readonly midCross: boolean;
  readonly s1BTop: boolean;
  readonly s2BTop: boolean;
  readonly faultNeutralSwitched: boolean;
}

export interface ConduitSegmentCount {
  readonly segment: string;
  readonly wireCount: number;
  readonly conductors: string;
  readonly colorNote: string;
}

export interface SwitchWiringResult {
  readonly topology: SwitchTopologyId;
  readonly lampALit: boolean;
  readonly lampAHasLivePotential: boolean;
  readonly lampBLit: boolean | null;
  readonly lampBHasLivePotential: boolean | null;
  readonly travelerA1TopLive: boolean;
  readonly travelerA1BotLive: boolean;
  readonly travelerA2TopLive: boolean;
  readonly travelerA2BotLive: boolean;
  readonly travelerBTopLive: boolean | null;
  readonly travelerBBotLive: boolean | null;
  readonly conduitSegments: readonly ConduitSegmentCount[];
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

function conduitSegmentsForTopology(topology: SwitchTopologyId): readonly ConduitSegmentCount[] {
  if (topology === "single-1gang") {
    return [
      {
        segment: "配电箱 / 灯头盒 → S1 开关底盒",
        wireCount: 2,
        conductors: "L 相线（进开关）+ 灯控线（回灯具）",
        colorNote: "L 红 / 灯控线可用红或橙（非淡蓝、非黄绿）",
      },
      {
        segment: "灯头盒 → 灯具",
        wireCount: 3,
        conductors: "灯控线 + 中性线（N）+ 保护导体（PE）",
        colorNote: "控线红/橙 · N 淡蓝 · PE 黄绿双色",
      },
    ];
  }
  if (topology === "two-way-1gang") {
    return [
      {
        segment: "配电箱 / 主灯盒 → S1 开关底盒",
        wireCount: 2,
        conductors: "L 相线（接 S1 公共端 COM）+ 中性线（N 过路不进开关）",
        colorNote: "L 红 · N 淡蓝直通灯具",
      },
      {
        segment: "S1 底盒 ↔ S2 底盒",
        wireCount: 2,
        conductors: "双联控制跳线（L11 ↔ L21、L12 ↔ L22）",
        colorNote: "建议用橙/黄色区分常带电 L 红线",
      },
      {
        segment: "S2 底盒 → 灯具",
        wireCount: 3,
        conductors: "灯控线（S2 COM 出）+ 中性线（N）+ 保护导体（PE）",
        colorNote: "控线红/橙 · N 淡蓝 · PE 黄绿双色",
      },
    ];
  }
  if (topology === "multi-way-3loc") {
    return [
      {
        segment: "配电箱 → S1 双控底盒",
        wireCount: 2,
        conductors: "L 相线（接 S1 公共端）+ 中性线（N 过路不进开关）",
        colorNote: "L 红 · N 淡蓝",
      },
      {
        segment: "S1 底盒 ↔ 中途开关底盒",
        wireCount: 2,
        conductors: "双联控制跳线 2 根（入中途开关进线端）",
        colorNote: "建议橙/黄色控制跳线",
      },
      {
        segment: "中途开关底盒 ↔ S2 双控底盒",
        wireCount: 2,
        conductors: "双联控制跳线 2 根（出中途开关至 S2）",
        colorNote: "建议橙/黄色控制跳线",
      },
      {
        segment: "S2 底盒 → 灯具",
        wireCount: 3,
        conductors: "灯控线 + 中性线（N）+ 保护导体（PE）",
        colorNote: "控线红/橙 · N 淡蓝 · PE 黄绿双色",
      },
    ];
  }
  return [
    {
      segment: "配电箱 → S1 双开双控底盒",
      wireCount: 2,
      conductors: "L 相线（底盒内并接 A/B 双公共端）+ 中性线（N 过路）",
      colorNote: "L 红 · N 淡蓝",
    },
    {
      segment: "S1 双开底盒 ↔ S2 双开底盒",
      wireCount: 4,
      conductors: "A 路控制跳线 2 根 + B 路控制跳线 2 根",
      colorNote: "A/B 两组跳线建议分色（橙/黄或套管标号）",
    },
    {
      segment: "S2 双开底盒 → 灯具主线盒",
      wireCount: 4,
      conductors: "灯控线 A + 灯控线 B + 共用中性线（N）+ 保护导体（PE）",
      colorNote: "分至各灯具为 3 根（对应控线 + N 淡蓝 + PE 黄绿）",
    },
  ];
}

/**
 * 评估 4 种家装/照明开关拓扑的触点通断、各段导线带电状态、穿管根数与“零线误入开关”隐患。
 */
export function evaluateSwitchWiring(input: SwitchWiringInput): SwitchWiringResult {
  const alerts: ElectricianAlert[] = [];
  const conduitSegments = conduitSegmentsForTopology(input.topology);

  let lampALit = false;
  let travelerA1TopLive = false;
  let travelerA1BotLive = false;
  let travelerA2TopLive = false;
  let travelerA2BotLive = false;
  let lampBLit: boolean | null = null;
  let travelerBTopLive: boolean | null = null;
  let travelerBBotLive: boolean | null = null;

  if (input.topology === "single-1gang") {
    lampALit = input.s1Top;
    travelerA1TopLive = !input.faultNeutralSwitched && input.s1Top;
    travelerA2TopLive = travelerA1TopLive;
  } else if (input.topology === "two-way-1gang") {
    lampALit = input.s1Top === input.s2Top;
    travelerA1TopLive = !input.faultNeutralSwitched && input.s1Top;
    travelerA1BotLive = !input.faultNeutralSwitched && !input.s1Top;
    travelerA2TopLive = travelerA1TopLive;
    travelerA2BotLive = travelerA1BotLive;
  } else if (input.topology === "multi-way-3loc") {
    const midOutTop = input.midCross ? !input.s1Top : input.s1Top;
    lampALit = midOutTop === input.s2Top;
    travelerA1TopLive = !input.faultNeutralSwitched && input.s1Top;
    travelerA1BotLive = !input.faultNeutralSwitched && !input.s1Top;
    travelerA2TopLive = !input.faultNeutralSwitched && midOutTop;
    travelerA2BotLive = !input.faultNeutralSwitched && !midOutTop;
  } else {
    lampALit = input.s1Top === input.s2Top;
    lampBLit = input.s1BTop === input.s2BTop;
    travelerA1TopLive = !input.faultNeutralSwitched && input.s1Top;
    travelerA1BotLive = !input.faultNeutralSwitched && !input.s1Top;
    travelerA2TopLive = travelerA1TopLive;
    travelerA2BotLive = travelerA1BotLive;
    travelerBTopLive = !input.faultNeutralSwitched && input.s1BTop;
    travelerBBotLive = !input.faultNeutralSwitched && !input.s1BTop;
  }

  // 零线误入开关（L 常挂灯座，开关只断 N）：即便关灯灯灭，灯座仍带 220V 对地危险电位！
  const lampAHasLivePotential = input.faultNeutralSwitched ? true : lampALit;
  const lampBHasLivePotential =
    lampBLit === null ? null : input.faultNeutralSwitched ? true : lampBLit;

  if (input.faultNeutralSwitched) {
    alerts.push({
      id: "fault-neutral-switched",
      level: "danger",
      title: "零线误入开关隐患：关灯后灯座仍带 220 V 危险电位",
      detail:
        "当前演示状态中，相线 L 直接接入灯座而开关串联在中性线 N 上。即使关灯使电路断开（灯灭），灯座端仍与火线连通并带 220 V 对地电压，极易导致 LED 关灯微亮/闪烁及更换灯具时触电！必须严格执行「相线（L）进开关、中性线（N）直通灯座」。",
    });
  } else {
    alerts.push({
      id: "wiring-polarity-ok",
      level: "ok",
      title: "接线极性正确：相线（L）进开关、中性线（N）直通灯座",
      detail:
        "开关断开后灯座完全失电，配合金属灯具外壳独立接保护导体（PE，黄绿双色），满足安全检修要求；PE 与 N 严禁混接或共用。",
    });
  }

  return {
    topology: input.topology,
    lampALit,
    lampAHasLivePotential,
    lampBLit,
    lampBHasLivePotential,
    travelerA1TopLive,
    travelerA1BotLive,
    travelerA2TopLive,
    travelerA2BotLive,
    travelerBTopLive,
    travelerBBotLive,
    conduitSegments,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}


