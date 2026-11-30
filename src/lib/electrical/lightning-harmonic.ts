import {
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
// 1. 建筑物防雷分类与滚球法保护范围（lightning-rolling-sphere）
// ============================================================================

export type LightningToolMode = "classification" | "rolling-sphere";
export type LightningClassNumber = 1 | 2 | 3;
export type LightningClassOrNone = LightningClassNumber | "none";
export type LightningBuildingImportance =
  | "explosive-special"
  | "national-archive-hall"
  | "important-public-fire"
  | "general-civil-industrial";
export type AirTerminalRodMode = "single" | "double";

export interface LightningClassMeta {
  readonly classNumber: LightningClassNumber;
  readonly label: string;
  readonly hrM: number;
  readonly roofMeshSizeText: string;
  readonly downConductorSpacingText: string;
}

export const LIGHTNING_CLASS_PARAMETERS: Readonly<Record<LightningClassNumber, LightningClassMeta>> = {
  1: {
    classNumber: 1,
    label: "第一类防雷建筑物",
    hrM: 30,
    roofMeshSizeText: "≤ 5 m × 5 m 或 ≤ 6 m × 4 m",
    downConductorSpacingText: "≤ 12 m（专设引下线）",
  },
  2: {
    classNumber: 2,
    label: "第二类防雷建筑物",
    hrM: 45,
    roofMeshSizeText: "≤ 10 m × 10 m 或 ≤ 12 m × 8 m",
    downConductorSpacingText: "≤ 18 m",
  },
  3: {
    classNumber: 3,
    label: "第三类防雷建筑物",
    hrM: 60,
    roofMeshSizeText: "≤ 20 m × 20 m 或 ≤ 24 m × 16 m",
    downConductorSpacingText: "≤ 25 m",
  },
};

export interface LightningRollingSphereInput {
  readonly mode: LightningToolMode;
  readonly lengthM: number;
  readonly widthM: number;
  readonly heightM: number;
  readonly thunderstormDaysTd: number;
  readonly correctionFactorK: number;
  readonly buildingImportance: LightningBuildingImportance;
  readonly lightningClass: LightningClassNumber;
  readonly rodMode: AirTerminalRodMode;
  readonly rodHeightM: number;
  readonly rodSpacingM: number;
  readonly protectedHeightM: number;
}

export interface LightningRollingSphereResult {
  readonly valid: boolean;
  readonly mode: LightningToolMode;
  // 模式 A：防雷分类与年预计雷击次数 N
  readonly expansionWidthDM: number | null;
  readonly isHighRiseDVerificationRequired: boolean;
  readonly equivalentAreaKm2: number | null;
  readonly groundFlashDensityNg: number | null;
  readonly annualLightningStrikesN: number | null;
  readonly recommendedClass: LightningClassOrNone;
  readonly recommendedClassLabel: string;
  readonly roofMeshSizeText: string;
  // 模式 B：滚球法保护范围
  readonly rollingSphereRadiusHrM: number;
  readonly isHeightClamped: boolean;
  readonly effectiveRodHeightM: number | null;
  readonly groundRadiusR0M: number | null;
  readonly targetHeightRadiusRxM: number | null;
  readonly criticalSpacingDCritM: number | null;
  readonly jointProtectionActive: boolean | null;
  readonly midpointWidthB0M: number | null;
  readonly midpointSaddleHeightM: number | null;
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const LIGHTNING_PRESETS: readonly PresetItem<LightningRollingSphereInput>[] = [
  {
    id: "class2-single-rod",
    label: "二类防雷单支接闪杆（默认）",
    tag: "hr=45 m · h=25 m · hx=10 m",
    note: "一般二类防雷厂房/站房独立接闪杆，校核地面及 10 m 高被保护设备区保护半径",
    data: {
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
    },
  },
  {
    id: "class2-double-rod",
    label: "二类防雷双等高接闪杆联合保护",
    tag: "hr=45 m · 双杆 D=30 m",
    note: "变配电所/构筑物两支等高接闪杆联合保护，输出中心垂直平分线最小宽度 b0 与鞍部高度",
    data: {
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
    },
  },
  {
    id: "clamped-over-hr",
    label: "一类防雷 h > hr 截断警示",
    tag: "hr=30 m · h=40 m（截断）",
    note: "接闪杆高度超出滚球半径 hr=30 m 时，按 GB 50057-2010 附录 D 强制截断为 h_eff = hr",
    data: {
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
    },
  },
  {
    id: "general-building-class",
    label: "一般高层办公/住宅防雷分类",
    tag: "60×20×45 m · Td=40 d/a",
    note: "按 GB 50057-2010 附录 A 计算等效面积 Ae 与年预计雷击次数 N，判定二/三类阈值",
    data: {
      mode: "classification",
      lengthM: 60,
      widthM: 20,
      heightM: 45,
      thunderstormDaysTd: 40,
      correctionFactorK: 1.0,
      buildingImportance: "general-civil-industrial",
      lightningClass: 3,
      rodMode: "single",
      rodHeightM: 25,
      rodSpacingM: 30,
      protectedHeightM: 10,
    },
  },
  {
    id: "super-high-rise-d-h",
    label: "超高层 H ≥ 100 m（D=H 复核）",
    tag: "50×25×120 m · H ≥ 100 m",
    note: "建筑高度达到或超过 100 m 时，不再套用 sqrt(H(200-H))，提示按 D = H（式 A.0.3-5）复核",
    data: {
      mode: "classification",
      lengthM: 50,
      widthM: 25,
      heightM: 120,
      thunderstormDaysTd: 35,
      correctionFactorK: 1.0,
      buildingImportance: "important-public-fire",
      lightningClass: 2,
      rodMode: "single",
      rodHeightM: 25,
      rodSpacingM: 30,
      protectedHeightM: 10,
    },
  },
];

function resolveClassification(
  importance: LightningBuildingImportance,
  annualN: number,
): {
  readonly recommendedClass: LightningClassOrNone;
  readonly label: string;
  readonly hrM: number;
  readonly roofMeshSizeText: string;
} {
  if (importance === "explosive-special") {
    return {
      recommendedClass: 1,
      label: LIGHTNING_CLASS_PARAMETERS[1].label,
      hrM: 30,
      roofMeshSizeText: LIGHTNING_CLASS_PARAMETERS[1].roofMeshSizeText,
    };
  }
  if (importance === "national-archive-hall") {
    return {
      recommendedClass: 2,
      label: LIGHTNING_CLASS_PARAMETERS[2].label,
      hrM: 45,
      roofMeshSizeText: LIGHTNING_CLASS_PARAMETERS[2].roofMeshSizeText,
    };
  }
  if (importance === "important-public-fire") {
    if (annualN > 0.05) {
      return {
        recommendedClass: 2,
        label: `${LIGHTNING_CLASS_PARAMETERS[2].label}（N > 0.05 次/a）`,
        hrM: 45,
        roofMeshSizeText: LIGHTNING_CLASS_PARAMETERS[2].roofMeshSizeText,
      };
    }
    if (annualN >= 0.01) {
      return {
        recommendedClass: 3,
        label: `${LIGHTNING_CLASS_PARAMETERS[3].label}（0.01 ≤ N ≤ 0.05 次/a）`,
        hrM: 60,
        roofMeshSizeText: LIGHTNING_CLASS_PARAMETERS[3].roofMeshSizeText,
      };
    }
    return {
      recommendedClass: "none",
      label: "未达三类 N 阈值（N < 0.01 次/a）",
      hrM: 60,
      roofMeshSizeText: "若存在特殊构造或高度超 15 m 情况须逐条复核第 3.0.4 条",
    };
  }

  // general-civil-industrial
  if (annualN > 0.25) {
    return {
      recommendedClass: 2,
      label: `${LIGHTNING_CLASS_PARAMETERS[2].label}（N > 0.25 次/a）`,
      hrM: 45,
      roofMeshSizeText: LIGHTNING_CLASS_PARAMETERS[2].roofMeshSizeText,
    };
  }
  if (annualN >= 0.05) {
    return {
      recommendedClass: 3,
      label: `${LIGHTNING_CLASS_PARAMETERS[3].label}（0.05 ≤ N ≤ 0.25 次/a）`,
      hrM: 60,
      roofMeshSizeText: LIGHTNING_CLASS_PARAMETERS[3].roofMeshSizeText,
    };
  }
  return {
    recommendedClass: "none",
    label: "未达三类 N 阈值（N < 0.05 次/a）",
    hrM: 60,
    roofMeshSizeText: "若属于多雷区 >15 m 建筑或人员集中场所，须逐条复核第 3.0.4 条",
  };
}

/** 求解建筑物防雷分类（GB 50057-2010 附录 A）与滚球法保护范围（附录 D）。 */
export function solveLightningRollingSphere(
  input: LightningRollingSphereInput,
): LightningRollingSphereResult {
  const alerts: EngineeringAlert[] = [];

  if (input.mode === "classification") {
    const lengthM = parsePositiveNumber(input.lengthM);
    const widthM = parsePositiveNumber(input.widthM);
    const heightM = parsePositiveNumber(input.heightM);
    const td = parsePositiveNumber(input.thunderstormDaysTd);
    const k = parseNumberInRange(input.correctionFactorK, 0.5, 3.0);

    if (lengthM === null || widthM === null || heightM === null || td === null || k === null) {
      alerts.push({
        id: "lightning-class-invalid",
        level: "danger",
        title: "建筑几何或雷暴参数无效",
        detail: "请确保建筑长 L、宽 W、高 H、年雷暴日 Td 为正数，校正系数 k 位于 0.5–3.0 区间。",
      });
      const fallbackMeta = LIGHTNING_CLASS_PARAMETERS[input.lightningClass];
      return {
        valid: false,
        mode: input.mode,
        expansionWidthDM: null,
        isHighRiseDVerificationRequired: false,
        equivalentAreaKm2: null,
        groundFlashDensityNg: null,
        annualLightningStrikesN: null,
        recommendedClass: "none",
        recommendedClassLabel: "参数无效",
        roofMeshSizeText: "—",
        rollingSphereRadiusHrM: fallbackMeta.hrM,
        isHeightClamped: false,
        effectiveRodHeightM: null,
        groundRadiusR0M: null,
        targetHeightRadiusRxM: null,
        criticalSpacingDCritM: null,
        jointProtectionActive: null,
        midpointWidthB0M: null,
        midpointSaddleHeightM: null,
        alerts,
        overallSeverity: "danger",
      };
    }

    const isHighRise = heightM >= 100;
    const dM = isHighRise ? heightM : Math.sqrt(heightM * (200 - heightM));
    const aeKm2 = (lengthM * widthM + 2 * (lengthM + widthM) * dM + Math.PI * dM * dM) * 1e-6;
    const ng = 0.1 * td;
    const annualN = k * ng * aeKm2;
    const classified = resolveClassification(input.buildingImportance, annualN);

    if (isHighRise) {
      alerts.push({
        id: "high-rise-d-equals-h",
        level: "warn",
        title: "建筑高度 H ≥ 100 m，已切换按 D = H 复核",
        detail: `当 H = ${formatEngineeringNumber(heightM, 1)} m ≥ 100 m 时，GB 50057-2010 附录 A 不再套用 D = √[H(200−H)]，已改用扩大宽度 D = H = ${formatEngineeringNumber(dM, 1)} m 计算（式 A.0.3-5）；同时须核查 2D 范围内邻近建筑遮挡扣减。`,
      });
    } else {
      alerts.push({
        id: "lightning-class-ok",
        level: "ok",
        title: `防雷分类判定：${classified.label}`,
        detail: `等效面积 Ae = ${formatEngineeringNumber(aeKm2, 5)} km²，N = ${formatEngineeringNumber(annualN, 4)} 次/a，对应滚球半径 hr = ${classified.hrM} m，屋面接闪网格 ${classified.roofMeshSizeText}。`,
      });
    }

    if (classified.recommendedClass === 1 || classified.recommendedClass === 2) {
      alerts.push({
        id: "lightning-grounding-reminder",
        level: "ok",
        title: "接闪网格与防雷接地联动提醒",
        detail: `第${classified.recommendedClass === 1 ? "一" : "二"}类防雷独立引下线冲击接地电阻常规 ≤ 10 Ω；若采用建筑共用接地装置，须服从 GB 55024-2022 第 7.2.7 条取各系统最小值（通常 ≤ 1 Ω）。`,
      });
    }

    return {
      valid: true,
      mode: input.mode,
      expansionWidthDM: roundTo(dM, 2),
      isHighRiseDVerificationRequired: isHighRise,
      equivalentAreaKm2: roundTo(aeKm2, 5),
      groundFlashDensityNg: roundTo(ng, 2),
      annualLightningStrikesN: roundTo(annualN, 4),
      recommendedClass: classified.recommendedClass,
      recommendedClassLabel: classified.label,
      roofMeshSizeText: classified.roofMeshSizeText,
      rollingSphereRadiusHrM: classified.hrM,
      isHeightClamped: false,
      effectiveRodHeightM: null,
      groundRadiusR0M: null,
      targetHeightRadiusRxM: null,
      criticalSpacingDCritM: null,
      jointProtectionActive: null,
      midpointWidthB0M: null,
      midpointSaddleHeightM: null,
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  // 模式 B：单/双等高接闪杆滚球法保护范围
  const classMeta = LIGHTNING_CLASS_PARAMETERS[input.lightningClass];
  const hr = classMeta.hrM;
  const rodHeight = parsePositiveNumber(input.rodHeightM);
  const protectedHeight = parseNonNegativeNumber(input.protectedHeightM);
  const rodSpacing =
    input.rodMode === "double" ? parsePositiveNumber(input.rodSpacingM) : 0;

  if (rodHeight === null || protectedHeight === null || rodSpacing === null) {
    alerts.push({
      id: "rolling-sphere-invalid",
      level: "danger",
      title: "接闪杆几何参数无效",
      detail: "请确保接闪杆高度 h > 0、被保护物高度 hx ≥ 0，双杆模式下间距 D > 0。",
    });
    return {
      valid: false,
      mode: input.mode,
      expansionWidthDM: null,
      isHighRiseDVerificationRequired: false,
      equivalentAreaKm2: null,
      groundFlashDensityNg: null,
      annualLightningStrikesN: null,
      recommendedClass: input.lightningClass,
      recommendedClassLabel: classMeta.label,
      roofMeshSizeText: classMeta.roofMeshSizeText,
      rollingSphereRadiusHrM: hr,
      isHeightClamped: false,
      effectiveRodHeightM: null,
      groundRadiusR0M: null,
      targetHeightRadiusRxM: null,
      criticalSpacingDCritM: null,
      jointProtectionActive: null,
      midpointWidthB0M: null,
      midpointSaddleHeightM: null,
      alerts,
      overallSeverity: "danger",
    };
  }

  const isHeightClamped = rodHeight > hr;
  const hEff = isHeightClamped ? hr : rodHeight;
  const r0 = Math.sqrt(hEff * (2 * hr - hEff));

  if (isHeightClamped) {
    alerts.push({
      id: "rolling-sphere-height-clamped",
      level: "warn",
      title: "接闪杆高度超滚球半径（h > hr 强制截断）",
      detail: `输入杆高 h = ${formatEngineeringNumber(rodHeight, 1)} m 大于${classMeta.label}滚球半径 hr = ${hr} m。按 GB 50057-2010 附录 D 严禁向上外推，已截断取有效计算高度 h_eff = ${hr} m（对应地面最大保护半径 ${formatEngineeringNumber(r0, 2)} m）。`,
    });
  }

  let rx = 0;
  if (protectedHeight > hEff) {
    alerts.push({
      id: "protected-height-exceeds-rod",
      level: "danger",
      title: "被保护物高于有效接闪高度（无法保护）",
      detail: `被保护物高度 hx = ${formatEngineeringNumber(protectedHeight, 1)} m 超过有效杆高 h_eff = ${formatEngineeringNumber(hEff, 1)} m，rx = 0 m，须加高或增设接闪杆/接闪网。`,
    });
  } else {
    rx = Math.max(0, r0 - Math.sqrt(protectedHeight * (2 * hr - protectedHeight)));
  }

  let criticalSpacingDCritM: number | null = null;
  let jointProtectionActive: boolean | null = null;
  let midpointWidthB0M: number | null = null;
  let midpointSaddleHeightM: number | null = null;

  if (input.rodMode === "double") {
    criticalSpacingDCritM = 2 * r0;
    if (rodSpacing < criticalSpacingDCritM) {
      jointProtectionActive = true;
      midpointWidthB0M = Math.max(0, r0 - rodSpacing / 2);
      midpointSaddleHeightM = Math.max(
        0,
        hEff - hr + Math.sqrt(Math.max(0, hr * hr - (rodSpacing / 2) * (rodSpacing / 2))),
      );
      if (protectedHeight > midpointSaddleHeightM) {
        alerts.push({
          id: "double-rod-saddle-insufficient",
          level: "danger",
          title: "双杆中点联合鞍部高度低于被保护物",
          detail: `两杆中点联合保护上边线高度 h0 = ${formatEngineeringNumber(midpointSaddleHeightM, 2)} m < hx = ${formatEngineeringNumber(protectedHeight, 1)} m，须缩小杆距 D 或增加杆高。`,
        });
      }
    } else {
      jointProtectionActive = false;
      midpointWidthB0M = 0;
      midpointSaddleHeightM = 0;
      alerts.push({
        id: "double-rod-independent",
        level: "warn",
        title: "双杆间距 D ≥ 2·r0，未形成联合保护",
        detail: `临界间距 2·r0 = ${formatEngineeringNumber(criticalSpacingDCritM, 2)} m ≤ 输入间距 D = ${formatEngineeringNumber(rodSpacing, 1)} m，两杆互不影响，按各自单支接闪杆分别保护。`,
      });
    }
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "rolling-sphere-ok",
      level: "ok",
      title: "滚球法保护包络校核通过",
      detail: `在 ${classMeta.label}（hr = ${hr} m）下，地面保护半径 r0 = ${formatEngineeringNumber(r0, 2)} m，hx = ${formatEngineeringNumber(protectedHeight, 1)} m 平面保护半径 rx = ${formatEngineeringNumber(rx, 2)} m${midpointWidthB0M !== null ? `，双杆中点最小地面宽度 b0 = ${formatEngineeringNumber(midpointWidthB0M, 2)} m` : ""}。`,
    });
  }

  return {
    valid: true,
    mode: input.mode,
    expansionWidthDM: null,
    isHighRiseDVerificationRequired: false,
    equivalentAreaKm2: null,
    groundFlashDensityNg: null,
    annualLightningStrikesN: null,
    recommendedClass: input.lightningClass,
    recommendedClassLabel: classMeta.label,
    roofMeshSizeText: classMeta.roofMeshSizeText,
    rollingSphereRadiusHrM: hr,
    isHeightClamped,
    effectiveRodHeightM: roundTo(hEff, 2),
    groundRadiusR0M: roundTo(r0, 2),
    targetHeightRadiusRxM: roundTo(rx, 2),
    criticalSpacingDCritM:
      criticalSpacingDCritM !== null ? roundTo(criticalSpacingDCritM, 2) : null,
    jointProtectionActive,
    midpointWidthB0M: midpointWidthB0M !== null ? roundTo(midpointWidthB0M, 2) : null,
    midpointSaddleHeightM:
      midpointSaddleHeightM !== null ? roundTo(midpointSaddleHeightM, 2) : null,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 2. 接地极与复合接地网阻值估算（grounding-resistance）
// ============================================================================

export type GroundingScenario = "shared" | "working" | "lightning-10" | "lightning-30";
export type GroundingForm =
  | "single-vertical"
  | "parallel-vertical"
  | "composite-grid"
  | "horizontal";
export type ConductorShape = "round" | "pipe" | "flat" | "equal-angle" | "custom-diameter";
export type ParallelArrangement = "line" | "perimeter";
export type SpacingRatioMode = "1" | "2" | "3" | "custom";

export interface GroundingScenarioMeta {
  readonly id: GroundingScenario;
  readonly label: string;
  readonly limitOhm: number;
  readonly clause: string;
  readonly note: string;
}

export const GROUNDING_SCENARIO_LIMITS: Readonly<Record<GroundingScenario, GroundingScenarioMeta>> = {
  shared: {
    id: "shared",
    label: "建筑共用接地装置（强电+防雷+智能化）",
    limitOhm: 1,
    clause: "GB 55024-2022 第 7.2.7 条（全文强制）",
    note: "共用接地装置电阻取各系统最小值，综合建筑工程常规按 ≤ 1 Ω 控制",
  },
  working: {
    id: "working",
    label: "低压配变中性点 / 中压不接地保护接地",
    limitOhm: 4,
    clause: "GB/T 50065-2011 第 6.1.1 / 7.2.5 条",
    note: "独立变配电所低压工作接地及 6–35 kV 不接地系统常规按 ≤ 4 Ω 控制",
  },
  "lightning-10": {
    id: "lightning-10",
    label: "一/二类防雷专设引下线独立接地",
    limitOhm: 10,
    clause: "GB 50057-2010 第 4 章",
    note: "一、二类防雷专设引下线独立冲击接地电阻常规 ≤ 10 Ω",
  },
  "lightning-30": {
    id: "lightning-30",
    label: "三类防雷 / 高土壤电阻率放宽接地",
    limitOhm: 30,
    clause: "GB 50057-2010 第 4 章",
    note: "三类防雷及规范允许放宽的独立接闪装置冲击接地电阻 ≤ 30 Ω",
  },
};

/** 垂直接地极并联利用系数参考表（a/l ∈ {1, 2, 3}，《工业与民用供配电设计手册》常用离散值）。 */
export const PARALLEL_ETA_TABLE: Readonly<
  Record<ParallelArrangement, Readonly<Record<number, readonly [number, number, number]>>>
> = {
  line: {
    2: [0.85, 0.9, 0.94],
    3: [0.77, 0.85, 0.9],
    4: [0.71, 0.81, 0.87],
    5: [0.67, 0.78, 0.85],
    6: [0.64, 0.75, 0.83],
    8: [0.59, 0.72, 0.8],
    10: [0.55, 0.69, 0.78],
    15: [0.48, 0.63, 0.74],
    20: [0.43, 0.59, 0.71],
  },
  perimeter: {
    4: [0.69, 0.78, 0.84],
    6: [0.62, 0.73, 0.81],
    8: [0.56, 0.69, 0.77],
    10: [0.51, 0.65, 0.74],
    12: [0.48, 0.62, 0.72],
    16: [0.42, 0.58, 0.68],
    20: [0.38, 0.55, 0.65],
  },
};

export const PARALLEL_ROD_COUNTS_BY_ARRANGEMENT: Readonly<
  Record<ParallelArrangement, readonly number[]>
> = {
  line: [2, 3, 4, 5, 6, 8, 10, 15, 20],
  perimeter: [4, 6, 8, 10, 12, 16, 20],
};

export interface GroundingResistanceInput {
  readonly scenario: GroundingScenario;
  readonly soilResistivityOhmM: number;
  readonly form: GroundingForm;
  readonly conductorShape: ConductorShape;
  readonly conductorDimMm: number;
  readonly verticalLengthM: number;
  readonly parallelCount: number;
  readonly parallelArrangement: ParallelArrangement;
  readonly spacingRatioMode: SpacingRatioMode;
  readonly customEta: number;
  readonly gridLengthM: number;
  readonly gridWidthM: number;
  readonly totalHorizontalLengthM: number;
  readonly burialDepthM: number;
  readonly horizontalLengthM: number;
  readonly horizontalShapeFactorA: number;
}

export interface GroundingResistanceResult {
  readonly valid: boolean;
  readonly scenario: GroundingScenario;
  readonly limitOhm: number;
  readonly form: GroundingForm;
  readonly equivalentDiameterM: number | null;
  readonly singleVerticalOhm: number | null;
  readonly utilizationFactorEta: number | null;
  readonly gridAreaM2: number | null;
  readonly gridPerimeterM: number | null;
  readonly approxGridOhm: number | null;
  readonly estimatedResistanceOhm: number | null;
  readonly compliant: boolean;
  readonly ratioToLimitPct: number | null;
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const GROUNDING_PRESETS: readonly PresetItem<GroundingResistanceInput>[] = [
  {
    id: "shared-composite-grid",
    label: "综合建筑共用闭合复合接地网",
    tag: "40×30 m · ρ=50 Ω·m · ≤ 1 Ω",
    note: "GB 55024-2022 第 7.2.7 条共用接地限值 ≤ 1 Ω，按 GB/T 50065-2011 式 A.0.3 估算",
    data: {
      scenario: "shared",
      soilResistivityOhmM: 50,
      form: "composite-grid",
      conductorShape: "flat",
      conductorDimMm: 40,
      verticalLengthM: 2.5,
      parallelCount: 8,
      parallelArrangement: "perimeter",
      spacingRatioMode: "2",
      customEta: 0.69,
      gridLengthM: 40,
      gridWidthM: 30,
      totalHorizontalLengthM: 300,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    },
  },
  {
    id: "substation-parallel-rods",
    label: "箱变/配电室环形并联垂直接地极",
    tag: "10 根 ∠50 · a/l=2 · ≤ 4 Ω",
    note: "10 根 2.5 m 50×5 等边角钢环形布置（a/l=2, η=0.65），检验 ≤ 4 Ω 工作/保护接地限值",
    data: {
      scenario: "working",
      soilResistivityOhmM: 70,
      form: "parallel-vertical",
      conductorShape: "equal-angle",
      conductorDimMm: 50,
      verticalLengthM: 2.5,
      parallelCount: 10,
      parallelArrangement: "perimeter",
      spacingRatioMode: "2",
      customEta: 0.65,
      gridLengthM: 40,
      gridWidthM: 30,
      totalHorizontalLengthM: 300,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    },
  },
  {
    id: "lightning-single-rod",
    label: "高阻区单根垂直接地极（降阻提示）",
    tag: "ρ=180 Ω·m · 单极 2.5 m · ≤ 10 Ω",
    note: "演示高土壤电阻率下单一接地极无法满足 10 Ω 防雷限值，触发降阻冗余建议",
    data: {
      scenario: "lightning-10",
      soilResistivityOhmM: 180,
      form: "single-vertical",
      conductorShape: "equal-angle",
      conductorDimMm: 50,
      verticalLengthM: 2.5,
      parallelCount: 6,
      parallelArrangement: "line",
      spacingRatioMode: "2",
      customEta: 0.75,
      gridLengthM: 30,
      gridWidthM: 20,
      totalHorizontalLengthM: 180,
      burialDepthM: 0.8,
      horizontalLengthM: 40,
      horizontalShapeFactorA: -0.56,
    },
  },
  {
    id: "horizontal-custom-a",
    label: "水平接地极（自定义形状系数 A）",
    tag: "L=60 m · h=0.8 m · 40×4 扁钢",
    note: "按 GB/T 50065-2011 附录 A.0.2 计算，形状系数 A 由用户对照正版表 A.0.2 手填",
    data: {
      scenario: "lightning-10",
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
      horizontalLengthM: 60,
      horizontalShapeFactorA: -0.56,
    },
  },
];

function computeEquivalentDiameterM(shape: ConductorShape, dimMm: number): number | null {
  const mm = parsePositiveNumber(dimMm);
  if (mm === null) return null;
  if (shape === "flat") return (mm * 0.5) / 1000;
  if (shape === "equal-angle") return (mm * 0.84) / 1000;
  return mm / 1000;
}

function resolveUtilizationEta(
  arrangement: ParallelArrangement,
  count: number,
  spacingMode: SpacingRatioMode,
  customEta: number,
): { readonly eta: number | null; readonly fromCustom: boolean } {
  if (spacingMode === "custom") {
    return { eta: parseUnitFactor(customEta), fromCustom: true };
  }
  const row = PARALLEL_ETA_TABLE[arrangement][count];
  if (!row) {
    return { eta: null, fromCustom: false };
  }
  const idx = spacingMode === "1" ? 0 : spacingMode === "2" ? 1 : 2;
  return { eta: row[idx], fromCustom: false };
}

/** 估算人工接地极与闭合复合接地网工频接地电阻（GB/T 50065-2011 附录 A）。 */
export function solveGroundingResistance(
  input: GroundingResistanceInput,
): GroundingResistanceResult {
  const scenarioMeta = GROUNDING_SCENARIO_LIMITS[input.scenario];
  const limitOhm = scenarioMeta.limitOhm;
  const alerts: EngineeringAlert[] = [];

  const rho = parsePositiveNumber(input.soilResistivityOhmM);
  const dM = computeEquivalentDiameterM(input.conductorShape, input.conductorDimMm);

  const invalidResult = (reason: string): GroundingResistanceResult => {
    alerts.push({
      id: "grounding-invalid-input",
      level: "danger",
      title: "接地参数无效",
      detail: reason,
    });
    return {
      valid: false,
      scenario: input.scenario,
      limitOhm,
      form: input.form,
      equivalentDiameterM: dM !== null ? roundTo(dM, 4) : null,
      singleVerticalOhm: null,
      utilizationFactorEta: null,
      gridAreaM2: null,
      gridPerimeterM: null,
      approxGridOhm: null,
      estimatedResistanceOhm: null,
      compliant: false,
      ratioToLimitPct: null,
      alerts,
      overallSeverity: "danger",
    };
  };

  if (rho === null || dM === null) {
    return invalidResult("土壤电阻率 ρ 与导体特征尺寸必须为正数。");
  }

  let estimatedR: number | null = null;
  let singleVerticalOhm: number | null = null;
  let utilizationFactorEta: number | null = null;
  let gridAreaM2: number | null = null;
  let gridPerimeterM: number | null = null;
  let approxGridOhm: number | null = null;

  if (input.form === "single-vertical" || input.form === "parallel-vertical") {
    const l = parsePositiveNumber(input.verticalLengthM);
    if (l === null || l <= dM) {
      return invalidResult("垂直接地极长度 l 必须大于等效直径 d（常规取 1.5–3.0 m）。");
    }
    const logTerm = Math.log((8 * l) / dM) - 1;
    if (logTerm <= 0) {
      return invalidResult("垂直接地极长径比过小，请检查长度 l 与导体尺寸。");
    }
    singleVerticalOhm = (rho / (2 * Math.PI * l)) * logTerm;

    if (input.form === "single-vertical") {
      estimatedR = singleVerticalOhm;
    } else {
      const n = parseNumberInRange(input.parallelCount, 2, 100);
      if (n === null || !Number.isInteger(n)) {
        return invalidResult("并联垂直接地极根数 n 须为 ≥ 2 的整数。");
      }
      const { eta } = resolveUtilizationEta(
        input.parallelArrangement,
        n,
        input.spacingRatioMode,
        input.customEta,
      );
      if (eta === null) {
        return invalidResult(
          `当前并联根数 n = ${n} 不在内置 ${input.parallelArrangement === "line" ? "一字" : "环形"}离散利用系数表中，请切换「自定义 η」并手填利用系数。`,
        );
      }
      utilizationFactorEta = eta;
      estimatedR = singleVerticalOhm / (n * eta);
    }
  } else if (input.form === "composite-grid") {
    const len = parsePositiveNumber(input.gridLengthM);
    const wid = parsePositiveNumber(input.gridWidthM);
    const totalL = parsePositiveNumber(input.totalHorizontalLengthM);
    const depth = parsePositiveNumber(input.burialDepthM);
    if (len === null || wid === null || totalL === null || depth === null) {
      return invalidResult("接地网长、宽、水平总长 L 与埋深 h 均须为正数。");
    }
    const areaS = len * wid;
    const perimL0 = 2 * (len + wid);
    if (totalL < perimL0) {
      return invalidResult(
        `闭合复合接地网水平接地极总长 L（${formatEngineeringNumber(totalL, 1)} m）不应小于外缘周长 L0（${formatEngineeringNumber(perimL0, 1)} m）。`,
      );
    }
    const sqrtS = Math.sqrt(areaS);
    const bFactor = 1 / (1 + 4.6 * (depth / sqrtS));
    const alpha1 = (3 * Math.log(perimL0 / sqrtS) - 0.2) * (sqrtS / perimL0);
    const re =
      0.213 * (rho / sqrtS) * (1 + bFactor) +
      (rho / (2 * Math.PI * totalL)) * (Math.log(areaS / (9 * depth * dM)) - 5 * bFactor);
    if (!Number.isFinite(re) || re <= 0 || !Number.isFinite(alpha1) || alpha1 <= 0) {
      return invalidResult("复合接地网几何比例异常，请核查网格面积、埋深与导体尺寸。");
    }
    gridAreaM2 = areaS;
    gridPerimeterM = perimL0;
    approxGridOhm = (0.5 * rho) / sqrtS;
    estimatedR = alpha1 * re;
  } else {
    const horizL = parsePositiveNumber(input.horizontalLengthM);
    const depth = parsePositiveNumber(input.burialDepthM);
    const shapeA = parseNumberInRange(input.horizontalShapeFactorA, -5, 10);
    if (horizL === null || depth === null || shapeA === null) {
      return invalidResult("水平接地极长度 L、埋深 h 须为正数，形状系数 A 须在 -5 至 10 之间。");
    }
    const bracket = Math.log((horizL * horizL) / (depth * dM)) + shapeA;
    if (bracket <= 0) {
      return invalidResult("水平接地极对数项与形状系数之和须大于 0，请核查 L 与 A。");
    }
    estimatedR = (rho / (2 * Math.PI * horizL)) * bracket;
  }

  const compliant = estimatedR <= limitOhm;
  const ratioPct = (estimatedR / limitOhm) * 100;

  if (!compliant) {
    alerts.push({
      id: "grounding-limit-exceeded",
      level: "danger",
      title: `估算接地电阻超限（${formatEngineeringNumber(estimatedR, 2)} Ω > ${limitOhm} Ω）`,
      detail: `当前未满足「${scenarioMeta.label}」≤ ${limitOhm} Ω 限值（${scenarioMeta.clause}）。建议采取扩大接地网面积 S / 加密网格、增打并联垂直接地极、外延接地或深井/降阻换土措施后重新校核。`,
    });
  } else if (estimatedR > 0.8 * limitOhm) {
    alerts.push({
      id: "grounding-margin-tight",
      level: "warn",
      title: `接地电阻接近限值（占限值 ${formatEngineeringNumber(ratioPct, 0)}%）`,
      detail: `估算值 ${formatEngineeringNumber(estimatedR, 2)} Ω 虽 ≤ ${limitOhm} Ω，但已超过 80% 预警线；考虑枯水/冻土季节系数影响，建议预留 20% 以上降阻冗余。`,
    });
  } else {
    alerts.push({
      id: "grounding-limit-ok",
      level: "ok",
      title: `接地电阻满足限值（${formatEngineeringNumber(estimatedR, 2)} Ω ≤ ${limitOhm} Ω）`,
      detail: `满足「${scenarioMeta.label}」要求（${scenarioMeta.clause}），占限值 ${formatEngineeringNumber(ratioPct, 1)}%，具备一定季节变化冗余。`,
    });
  }

  if (rho >= 500) {
    alerts.push({
      id: "high-soil-resistivity",
      level: "warn",
      title: "高土壤电阻率工况提醒",
      detail: `当前 ρ = ${formatEngineeringNumber(rho, 0)} Ω·m ≥ 500 Ω·m，实际工程须结合深井接地、物理降阻剂或等电位联结并校核跨步/接触电压安全限值。`,
    });
  }

  if (input.form === "horizontal") {
    alerts.push({
      id: "horizontal-shape-factor-note",
      level: "warn",
      title: "水平形状系数 A 查表溯源提醒",
      detail: "水平接地极公式 A.0.2 中的形状系数 A 须按 GB/T 50065-2011 表 A.0.2 对应布置形状（一字形、十字形、L 形等）手填核定。",
    });
  }

  return {
    valid: true,
    scenario: input.scenario,
    limitOhm,
    form: input.form,
    equivalentDiameterM: roundTo(dM, 4),
    singleVerticalOhm: singleVerticalOhm !== null ? roundTo(singleVerticalOhm, 2) : null,
    utilizationFactorEta:
      utilizationFactorEta !== null ? roundTo(utilizationFactorEta, 2) : null,
    gridAreaM2: gridAreaM2 !== null ? roundTo(gridAreaM2, 1) : null,
    gridPerimeterM: gridPerimeterM !== null ? roundTo(gridPerimeterM, 1) : null,
    approxGridOhm: approxGridOhm !== null ? roundTo(approxGridOhm, 2) : null,
    estimatedResistanceOhm: roundTo(estimatedR, 2),
    compliant,
    ratioToLimitPct: roundTo(ratioPct, 1),
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 3. 谐波限值校核与串联电抗率选型（harmonic-reactor-filter）
// ============================================================================

export type HarmonicVoltageKv = 0.38 | 6 | 10 | 35 | 66 | 110;
export type HarmonicBackgroundType = "inrush-only" | "5th-7th" | "3rd-heavy";
export type ReactancePresetKey = "0.5" | "1" | "6" | "7" | "12" | "14" | "custom";
export type LvCapacitorRatedKv = 0.45 | 0.48 | 0.525;

export interface HarmonicVoltageLimitRow {
  readonly voltageKv: HarmonicVoltageKv;
  readonly label: string;
  readonly thduPct: number;
  readonly oddPct: number;
  readonly evenPct: number;
}

/** GB/T 14549-93 表 1 公用电网谐波电压（相电压）限值。 */
export const HARMONIC_TABLE1_VOLTAGE_LIMITS: Readonly<
  Record<HarmonicVoltageKv, HarmonicVoltageLimitRow>
> = {
  0.38: { voltageKv: 0.38, label: "0.38 kV", thduPct: 5.0, oddPct: 4.0, evenPct: 2.0 },
  6: { voltageKv: 6, label: "6 kV", thduPct: 4.0, oddPct: 3.2, evenPct: 1.6 },
  10: { voltageKv: 10, label: "10 kV", thduPct: 4.0, oddPct: 3.2, evenPct: 1.6 },
  35: { voltageKv: 35, label: "35 kV", thduPct: 3.0, oddPct: 2.4, evenPct: 1.2 },
  66: { voltageKv: 66, label: "66 kV", thduPct: 3.0, oddPct: 2.4, evenPct: 1.2 },
  110: { voltageKv: 110, label: "110 kV", thduPct: 2.0, oddPct: 1.6, evenPct: 0.8 },
};

/** GB/T 14549-93 表 2 0.38 kV（S0 = 10 MVA）2–13 次注入谐波电流允许值（A）。 */
export const HARMONIC_TABLE2_038KV_LIMITS: Readonly<Record<number, number>> = {
  2: 78,
  3: 62,
  4: 39,
  5: 62,
  6: 26,
  7: 44,
  8: 19,
  9: 21,
  10: 16,
  11: 28,
  12: 13,
  13: 24,
};

/** GB/T 14549-93 表 2 10 kV（S0 = 100 MVA）已核实奇次（3, 5, 7, 9, 11, 13）允许值（A）。 */
export const HARMONIC_TABLE2_10KV_ODD_LIMITS: Readonly<Record<number, number>> = {
  3: 20,
  5: 20,
  7: 15,
  9: 6.8,
  11: 9.3,
  13: 7.9,
};

export interface HarmonicReactorFilterInput {
  readonly systemVoltageKv: HarmonicVoltageKv;
  readonly measuredThduPct: number;
  readonly measuredOddContentPct: number;
  readonly measuredEvenContentPct: number;
  readonly pccShortCircuitMva: number;
  readonly harmonicOrder: number;
  readonly measuredHarmonicCurrentA: number;
  readonly harmonicBackground: HarmonicBackgroundType;
  readonly reactanceRatePreset: ReactancePresetKey;
  readonly customReactanceRatePct: number;
  readonly capacitorNominalUnKv: number;
}

export interface HarmonicReactorFilterResult {
  readonly valid: boolean;
  readonly systemVoltageKv: HarmonicVoltageKv;
  readonly thduLimitPct: number;
  readonly oddLimitPct: number;
  readonly evenLimitPct: number;
  readonly thduCompliant: boolean;
  readonly oddCompliant: boolean;
  readonly evenCompliant: boolean;
  readonly currentTableStatus: "verified" | "unverified-table2";
  readonly baseShortCircuitMva: number | null;
  readonly baseHarmonicCurrentA: number | null;
  readonly allowedHarmonicCurrentA: number | null;
  readonly currentCompliant: boolean | null;
  readonly reactanceRatePct: number | null;
  readonly tunedFrequencyHz: number | null;
  readonly tunedHarmonicOrder: number | null;
  readonly capacitorTerminalVoltageKv: number | null;
  readonly capacitorMaxOperatingKv: number | null;
  readonly voltageRisePct: number | null;
  readonly recommendedLvCapacitorKv: LvCapacitorRatedKv | null;
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const HARMONIC_FILTER_PRESETS: readonly PresetItem<HarmonicReactorFilterInput>[] = [
  {
    id: "lv-5th-7th-7pct",
    label: "0.38 kV 5/7 次谐波（串 7% 电抗）",
    tag: "THD 4.2% · Ih=100 A · Uc 430 V",
    note: "典型工业 0.4 kV 变频负荷场景，选 7% 电抗避开 5 次谐振（fr≈189 Hz），配 0.48 kV 电容器",
    data: {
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
    },
  },
  {
    id: "lv-3rd-heavy-14pct",
    label: "0.38 kV 强 3 次谐波（串 14% 电抗）",
    tag: "LED/单相整流 · 14% 电抗 · 0.525 kV",
    note: "存在较强 3 次谐波时按 GB 50227-2017 选 12%–14% 电抗（fr < 150 Hz），电容器选 0.525 kV",
    data: {
      systemVoltageKv: 0.38,
      measuredThduPct: 4.6,
      measuredOddContentPct: 3.5,
      measuredEvenContentPct: 0.5,
      pccShortCircuitMva: 15,
      harmonicOrder: 3,
      measuredHarmonicCurrentA: 65,
      harmonicBackground: "3rd-heavy",
      reactanceRatePreset: "14",
      customReactanceRatePct: 14,
      capacitorNominalUnKv: 0.4,
    },
  },
  {
    id: "10kv-pcc-check",
    label: "10 kV PCC 5 次谐波注入校核",
    tag: "Ssk=200 MVA · 10 kV · 6% 电抗",
    note: "按 GB/T 14549-93 表 2 10 kV 已核实奇次限值及附录 B 短路容量换算校核 Ih vs Ihp",
    data: {
      systemVoltageKv: 10,
      measuredThduPct: 3.4,
      measuredOddContentPct: 2.6,
      measuredEvenContentPct: 0.6,
      pccShortCircuitMva: 200,
      harmonicOrder: 5,
      measuredHarmonicCurrentA: 35,
      harmonicBackground: "5th-7th",
      reactanceRatePreset: "6",
      customReactanceRatePct: 6,
      capacitorNominalUnKv: 10.5,
    },
  },
  {
    id: "35kv-unverified-table2",
    label: "35 kV 母线谐波电压校核（表 2 提示）",
    tag: "35 kV · THDu ≤ 3.0% · 查表提示",
    note: "35 kV 及以上校核表 1 谐波电压限值，注入电流不虚构数据并明确提示查阅正版表 2",
    data: {
      systemVoltageKv: 35,
      measuredThduPct: 2.7,
      measuredOddContentPct: 2.1,
      measuredEvenContentPct: 0.5,
      pccShortCircuitMva: 500,
      harmonicOrder: 5,
      measuredHarmonicCurrentA: 12,
      harmonicBackground: "5th-7th",
      reactanceRatePreset: "6",
      customReactanceRatePct: 6,
      capacitorNominalUnKv: 35,
    },
  },
];

function resolveTable2Base(
  voltageKv: HarmonicVoltageKv,
  order: number,
): { readonly baseS0Mva: number; readonly baseIh0A: number } | null {
  if (voltageKv === 0.38) {
    const val = HARMONIC_TABLE2_038KV_LIMITS[order];
    return val !== undefined ? { baseS0Mva: 10, baseIh0A: val } : null;
  }
  if (voltageKv === 10) {
    const val = HARMONIC_TABLE2_10KV_ODD_LIMITS[order];
    return val !== undefined ? { baseS0Mva: 100, baseIh0A: val } : null;
  }
  return null;
}

/** 校核谐波电压/注入电流限值（GB/T 14549-93）及串联电抗率/电容端电压抬升（GB 50227-2017）。 */
export function solveHarmonicReactorFilter(
  input: HarmonicReactorFilterInput,
): HarmonicReactorFilterResult {
  const voltageLimit = HARMONIC_TABLE1_VOLTAGE_LIMITS[input.systemVoltageKv];
  const alerts: EngineeringAlert[] = [];

  const thdu = parseNonNegativeNumber(input.measuredThduPct);
  const odd = parseNonNegativeNumber(input.measuredOddContentPct);
  const even = parseNonNegativeNumber(input.measuredEvenContentPct);
  const ssk = parsePositiveNumber(input.pccShortCircuitMva);
  const order = parseNumberInRange(input.harmonicOrder, 2, 25);
  const ih = parseNonNegativeNumber(input.measuredHarmonicCurrentA);
  const kPctRaw =
    input.reactanceRatePreset === "custom"
      ? input.customReactanceRatePct
      : Number(input.reactanceRatePreset);
  const kPct = parseNumberInRange(kPctRaw, 0.1, 25);
  const capUn = parsePositiveNumber(input.capacitorNominalUnKv);

  if (
    thdu === null ||
    odd === null ||
    even === null ||
    ssk === null ||
    order === null ||
    !Number.isInteger(order) ||
    ih === null ||
    kPct === null ||
    capUn === null
  ) {
    alerts.push({
      id: "harmonic-invalid-input",
      level: "danger",
      title: "谐波或电抗器参数无效",
      detail: "请确保谐波含有率与电流 ≥ 0，谐波次数为 2–25 整数，短路容量 Ssk > 0，电抗率位于 0.1%–25%。",
    });
    return {
      valid: false,
      systemVoltageKv: input.systemVoltageKv,
      thduLimitPct: voltageLimit.thduPct,
      oddLimitPct: voltageLimit.oddPct,
      evenLimitPct: voltageLimit.evenPct,
      thduCompliant: false,
      oddCompliant: false,
      evenCompliant: false,
      currentTableStatus: "unverified-table2",
      baseShortCircuitMva: null,
      baseHarmonicCurrentA: null,
      allowedHarmonicCurrentA: null,
      currentCompliant: null,
      reactanceRatePct: null,
      tunedFrequencyHz: null,
      tunedHarmonicOrder: null,
      capacitorTerminalVoltageKv: null,
      capacitorMaxOperatingKv: null,
      voltageRisePct: null,
      recommendedLvCapacitorKv: null,
      alerts,
      overallSeverity: "danger",
    };
  }

  const thduCompliant = thdu <= voltageLimit.thduPct;
  const oddCompliant = odd <= voltageLimit.oddPct;
  const evenCompliant = even <= voltageLimit.evenPct;

  if (!thduCompliant || !oddCompliant || !evenCompliant) {
    alerts.push({
      id: "harmonic-voltage-exceeded",
      level: "danger",
      title: `${voltageLimit.label} 公用电网谐波电压超限`,
      detail: `实测 THDu=${formatEngineeringNumber(thdu, 2)}%（限值 ${voltageLimit.thduPct}%）、奇次 ${formatEngineeringNumber(odd, 2)}%（≤${voltageLimit.oddPct}%）、偶次 ${formatEngineeringNumber(even, 2)}%（≤${voltageLimit.evenPct}%），须增设滤波/无功治理措施。`,
    });
  }

  const table2 = resolveTable2Base(input.systemVoltageKv, order);
  let currentTableStatus: "verified" | "unverified-table2" = "unverified-table2";
  let baseShortCircuitMva: number | null = null;
  let baseHarmonicCurrentA: number | null = null;
  let allowedHarmonicCurrentA: number | null = null;
  let currentCompliant: boolean | null = null;

  if (table2 !== null) {
    currentTableStatus = "verified";
    baseShortCircuitMva = table2.baseS0Mva;
    baseHarmonicCurrentA = table2.baseIh0A;
    allowedHarmonicCurrentA = table2.baseIh0A * (ssk / table2.baseS0Mva);
    currentCompliant = ih <= allowedHarmonicCurrentA;
    if (!currentCompliant) {
      alerts.push({
        id: "harmonic-current-exceeded",
        level: "danger",
        title: `${order} 次谐波注入电流超限`,
        detail: `实测 ${ih} A > 换算允许值 Ihp = ${formatEngineeringNumber(allowedHarmonicCurrentA, 1)} A（Ih0=${table2.baseIh0A} A × ${formatEngineeringNumber(ssk, 1)}/${table2.baseS0Mva}），不满足 GB/T 14549-93 要求。`,
      });
    }
  } else {
    alerts.push({
      id: "unverified-table2-limit",
      level: "warn",
      title: `${voltageLimit.label} 第 ${order} 次注入电流未内置表项`,
      detail:
        "本工具仅内置经核实的 0.38 kV（2–13 次）与 10 kV 奇次（3/5/7/9/11/13 次）基准表；10 kV 偶次、6 kV、35 kV 及高次谐波不虚构限值，请对照正版 GB/T 14549-93 表 2 核定。",
    });
  }

  const kRatio = kPct / 100;
  const tunedOrder = Math.sqrt(1 / kRatio);
  const tunedFreq = 50 * tunedOrder;
  const ucKv = capUn / (1 - kRatio);
  const ucMaxKv = (capUn * 1.05) / (1 - kRatio);
  const risePct = (1 / (1 - kRatio) - 1) * 100;

  let recommendedLvCap: LvCapacitorRatedKv | null = null;
  if (input.systemVoltageKv === 0.38) {
    if (ucMaxKv <= 0.45) {
      recommendedLvCap = 0.45;
    } else if (ucMaxKv <= 0.48) {
      recommendedLvCap = 0.48;
    } else {
      recommendedLvCap = 0.525;
    }
    if (ucMaxKv > 0.525) {
      alerts.push({
        id: "capacitor-voltage-extreme",
        level: "warn",
        title: "电容器端电压抬升过高",
        detail: `1.05 倍系统电压下电容器端电压达 ${formatEngineeringNumber(ucMaxKv * 1000, 0)} V，已超常规 0.525 kV 档位，请核对厂家特殊耐压规格。`,
      });
    }
  }

  // 电抗率与背景谐波匹配校验（GB 50227-2017 第 5.5.2 条）
  if (input.harmonicBackground === "3rd-heavy" && kPct < 12) {
    alerts.push({
      id: "reactance-3rd-resonance-risk",
      level: "danger",
      title: "3 次谐波工况下串联电抗率偏低（存在谐振放大风险）",
      detail: `当前背景含较强 3 次谐波，而电抗率 K = ${formatEngineeringNumber(kPct, 1)}%（调谐点 ${formatEngineeringNumber(tunedFreq, 1)} Hz > 150 Hz）易放大 3 次谐波；按 GB 50227-2017 宜取 12%（工程常用 12%–14%）。`,
    });
  } else if (input.harmonicBackground === "5th-7th" && kPct < 4.5) {
    alerts.push({
      id: "reactance-5th-resonance-risk",
      level: "danger",
      title: "5/7 次谐波工况下仅限涌流电抗率有谐振风险",
      detail: `当前 K = ${formatEngineeringNumber(kPct, 1)}%（调谐点 ${formatEngineeringNumber(tunedFreq, 1)} Hz > 250 Hz）无抑制 5 次谐波能力；按 GB 50227-2017 宜选 4.5%–5.0%（工程常选 6% 或 7%）。`,
    });
  } else if (input.harmonicBackground === "5th-7th" && kPct < 5.5) {
    alerts.push({
      id: "reactance-5th-margin-warn",
      level: "warn",
      title: "电抗率接近 5 次谐振临界区",
      detail: `K = ${formatEngineeringNumber(kPct, 1)}% 对应调谐点 ${formatEngineeringNumber(tunedFreq, 1)} Hz，计及电抗制造误差与温升漂移，低压成套工程常选 6%（204 Hz）或 7%（189 Hz）。`,
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "harmonic-filter-ok",
      level: "ok",
      title: "谐波限值与串联电抗率选型校核通过",
      detail: `THDu（${formatEngineeringNumber(thdu, 2)}% ≤ ${voltageLimit.thduPct}%）与注入电流均满足限值，串联 ${formatEngineeringNumber(kPct, 1)}% 电抗器调谐频率 ${formatEngineeringNumber(tunedFreq, 1)} Hz，电容器基波端电压 ${formatEngineeringNumber(ucKv, 3)} kV。`,
    });
  }

  return {
    valid: true,
    systemVoltageKv: input.systemVoltageKv,
    thduLimitPct: voltageLimit.thduPct,
    oddLimitPct: voltageLimit.oddPct,
    evenLimitPct: voltageLimit.evenPct,
    thduCompliant,
    oddCompliant,
    evenCompliant,
    currentTableStatus,
    baseShortCircuitMva,
    baseHarmonicCurrentA,
    allowedHarmonicCurrentA:
      allowedHarmonicCurrentA !== null ? roundTo(allowedHarmonicCurrentA, 2) : null,
    currentCompliant,
    reactanceRatePct: roundTo(kPct, 2),
    tunedFrequencyHz: roundTo(tunedFreq, 1),
    tunedHarmonicOrder: roundTo(tunedOrder, 2),
    capacitorTerminalVoltageKv: roundTo(ucKv, 3),
    capacitorMaxOperatingKv: roundTo(ucMaxKv, 3),
    voltageRisePct: roundTo(risePct, 2),
    recommendedLvCapacitorKv: recommendedLvCap,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}
