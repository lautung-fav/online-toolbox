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
// 1. 供配电负荷分级与电源配置校核（power-load-classification）
// ============================================================================

export type LoadGrade = "special" | "grade-1" | "grade-2" | "grade-3";
export type PowerCircuitConfig =
  | "single-circuit"
  | "dual-same-substation"
  | "dual-independent"
  | "dual-plus-emergency";
export type PowerSwitchingMode =
  | "manual"
  | "ats-auto"
  | "ups-eps-zero-ms"
  | "diesel-15s";
export type EmergencyStandbyIsolation = "isolated" | "shared-bus-non-emergency";
export type SharedFireDieselMode =
  | "none"
  | "dedicated-fire-bus-auto-shed"
  | "mixed-without-shedding";

export interface PowerLoadClassificationInput {
  readonly loadGrade: LoadGrade;
  readonly circuitConfig: PowerCircuitConfig;
  readonly switchingMode: PowerSwitchingMode;
  readonly emergencyStandbyIsolation: EmergencyStandbyIsolation;
  readonly sharedFireDieselMode: SharedFireDieselMode;
  readonly overloadProtectionTripsDirectly: boolean;
}

export interface PowerLoadClassificationResult {
  readonly valid: boolean;
  readonly gradeLabel: string;
  readonly requiredPowerDescription: string;
  readonly minimumCircuitCount: 1 | 2 | 3;
  readonly atsRequirement: string;
  readonly dieselStartLimitNote: string;
  readonly isolationStatus: "合规隔离" | "违反强条";
  readonly complianceSummary: "符合配置原则" | "存在提示项" | "违反强条";
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const POWER_LOAD_PRESETS: readonly PresetItem<PowerLoadClassificationInput>[] = [
  {
    id: "hospital-icu-special",
    label: "三甲医院 ICU / 手术室",
    tag: "特级负荷 · 2+1 电源",
    note: "GB 55024-2022 特级负荷：双重电源 + 独立应急电源（UPS 毫秒级 + 15 s 柴发），消防专用回路自动切除",
    data: {
      loadGrade: "special",
      circuitConfig: "dual-plus-emergency",
      switchingMode: "ups-eps-zero-ms",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "dedicated-fire-bus-auto-shed",
      overloadProtectionTripsDirectly: false,
    },
  },
  {
    id: "highrise-fire-grade1",
    label: "一类高层消防与核心电梯",
    tag: "一级负荷 · 双重电源",
    note: "两路独立电源 + 消防专用柴发回路，重要不停电回路过负荷仅作用于报警",
    data: {
      loadGrade: "grade-1",
      circuitConfig: "dual-independent",
      switchingMode: "diesel-15s",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "dedicated-fire-bus-auto-shed",
      overloadProtectionTripsDirectly: false,
    },
  },
  {
    id: "commercial-office-grade2",
    label: "中型办公与商业普通动力",
    tag: "二级负荷 · 两回线路",
    note: "同变电所不同母线段两回线路配电 + ATS 自动切换",
    data: {
      loadGrade: "grade-2",
      circuitConfig: "dual-same-substation",
      switchingMode: "ats-auto",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "none",
      overloadProtectionTripsDirectly: false,
    },
  },
  {
    id: "general-workshop-grade3",
    label: "一般辅助车间与普通照明",
    tag: "三级负荷 · 单回供电",
    note: "对供电连续性无特殊要求，单回配电线路即可满足需求",
    data: {
      loadGrade: "grade-3",
      circuitConfig: "single-circuit",
      switchingMode: "manual",
      emergencyStandbyIsolation: "isolated",
      sharedFireDieselMode: "none",
      overloadProtectionTripsDirectly: false,
    },
  },
];

const GRADE_REQUIREMENT_MAP: Readonly<
  Record<
    LoadGrade,
    {
      readonly label: string;
      readonly minimumCircuitCount: 1 | 2 | 3;
      readonly requiredPowerDescription: string;
      readonly atsRequirement: string;
      readonly dieselStartLimitNote: string;
    }
  >
> = {
  special: {
    label: "特级负荷",
    minimumCircuitCount: 3,
    requiredPowerDescription: "双重电源 + 独立应急电源（与正常电源完全隔离）",
    atsRequirement: "信息/医疗生命支持等须零中断或毫秒级 UPS/EPS，主备电源采用 ATS 自动切换",
    dieselStartLimitNote: "应急柴油发电机组常规按 ≤15 s 自动起动投入（以工艺与消防规范为准）",
  },
  "grade-1": {
    label: "一级负荷",
    minimumCircuitCount: 2,
    requiredPowerDescription: "双重电源（来自不同电源点或独立电网），互为备用",
    atsRequirement: "末端双电源箱配 ATS 自动切换；不具备双重外部电源时须增设应急电源",
    dieselStartLimitNote: "消防及重要应急柴发常规按 ≤15 s–30 s 自动起动并投入专用母线",
  },
  "grade-2": {
    label: "二级负荷",
    minimumCircuitCount: 2,
    requiredPowerDescription: "两回线路供电（可引自同区变电所不同母线段）",
    atsRequirement: "宜采用自动或快速手动切换；局部重要负荷可加配 ATS",
    dieselStartLimitNote: "非消防二级备用电源无强制 15 s 时限，需满足工艺停电允许时间",
  },
  "grade-3": {
    label: "三级负荷",
    minimumCircuitCount: 1,
    requiredPowerDescription: "单回电源供电即可，无双重电源或应急电源强制要求",
    atsRequirement: "常规手动断路器分合闸操作即可，无自动切换强制要求",
    dieselStartLimitNote: "无需配置应急柴油发电机，非消防负荷火灾时应按需切除",
  },
};

/**
 * 依据 GB 55024-2022 与 GB 50052-2009 校核供配电负荷等级、电源路数与强条隔离要求。
 */
export function solvePowerLoadClassification(
  input: PowerLoadClassificationInput,
): PowerLoadClassificationResult {
  const alerts: EngineeringAlert[] = [];
  const gradeSpec = GRADE_REQUIREMENT_MAP[input.loadGrade];
  let isolationViolation = false;

  if (input.emergencyStandbyIsolation === "shared-bus-non-emergency") {
    isolationViolation = true;
    alerts.push({
      id: "emergency-standby-violation",
      level: "danger",
      title: "违反 GB 55024-2022 强条：严禁应急电源与备用/正常电源并列或混接",
      detail:
        "依据 GB 55024-2022 第 4.1.1 / 4.1.4 / 4.1.5 条，应急电源与非应急电源严禁并列运行，备用负荷严禁接入应急电源专用回路，两者应分设独立母线段与配电回路。",
    });
  }

  if (input.sharedFireDieselMode === "mixed-without-shedding") {
    isolationViolation = true;
    alerts.push({
      id: "fire-diesel-isolation-violation",
      level: "danger",
      title: "违反 GB 55024-2022 第 4.1.5 条：消防与非消防共用柴发未物理分路及自动切非",
      detail:
        "消防负荷与非消防负荷共用应急柴油发电机组时，必须分设消防专用母线段与专用回路，并在火灾确认时自动切除非消防负荷，严禁混接于同一配电支路。",
    });
  }

  if (input.loadGrade === "special") {
    if (input.circuitConfig !== "dual-plus-emergency") {
      alerts.push({
        id: "special-circuit-insufficient",
        level: "danger",
        title: "特级负荷电源配置不足：须双重电源 + 独立应急电源",
        detail:
          "GB 55024-2022 规定特级负荷（原一级负荷中特别重要负荷）除双重电源外，还必须增设独立应急电源（如 UPS/EPS 或自备应急柴发），且严禁由其他负荷占用应急容量。",
      });
    }
    if (input.switchingMode === "manual") {
      alerts.push({
        id: "special-switching-manual",
        level: "danger",
        title: "特级负荷切换方式不合规：不可仅依赖人工手动倒闸",
        detail:
          "特级负荷须配置自动切换装置（ATS）及满足中断时间要求的 UPS/EPS 或自起动应急发电机组。",
      });
    }
  } else if (input.loadGrade === "grade-1") {
    if (input.circuitConfig === "single-circuit" || input.circuitConfig === "dual-same-substation") {
      alerts.push({
        id: "grade1-circuit-insufficient",
        level: "danger",
        title: "一级负荷电源独立性不足：须两路独立双重电源",
        detail:
          "单回线路或同变电所同源双回路在上一级电源失电时会同时停电，无法满足 GB 55024-2022 一级负荷双重电源要求；若外部不具备条件，须增设自备应急电源。",
      });
    }
    if (input.switchingMode === "manual") {
      alerts.push({
        id: "grade1-manual-switching",
        level: "warn",
        title: "一级负荷采用手动切换时须复核工艺允许中断时间",
        detail: "常规一级负荷末端互投建议采用 ATS 自动切换，人工操作仅适用于允许短时停电且有人值守场所。",
      });
    }
  } else if (input.loadGrade === "grade-2") {
    if (input.circuitConfig === "single-circuit") {
      alerts.push({
        id: "grade2-single-circuit",
        level: "warn",
        title: "二级负荷供电回路偏弱：常规应采用两回线路供电",
        detail:
          "依据 GB 50052-2009，二级负荷宜由两回线路供电；在负荷较小或地区供电条件困难时，仅允许在核实专门规范条款后采用 6 kV 及以上专用架空线等单回方案。",
      });
    }
  }

  if (
    (input.loadGrade === "special" || input.loadGrade === "grade-1") &&
    input.overloadProtectionTripsDirectly
  ) {
    alerts.push({
      id: "overload-alarm-only",
      level: "warn",
      title: "重要不停电回路过负荷保护应作用于报警而非直接跳闸（GB 55024-2022 第 4.3.6 条）",
      detail:
        "对于消防泵、防排烟风机及特别重要不停电回路，突然断电造成的损失大于过负荷损伤，过负荷保护应仅发出报警信号并由值班处置。",
    });
  }

  if (input.sharedFireDieselMode === "dedicated-fire-bus-auto-shed" && !isolationViolation) {
    alerts.push({
      id: "fire-diesel-dedicated-ok",
      level: "ok",
      title: "消防与非消防共用柴发隔离策略合规",
      detail: "已分设消防专用母线段与独立馈出回路，并具备火灾工况自动切除非消防负荷联锁逻辑。",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "classification-ok",
      level: "ok",
      title: `${gradeSpec.label}电源路数与切换配置符合供配电基本原则`,
      detail: `${gradeSpec.requiredPowerDescription}；仍须由注册电气工程师结合项目所在电网供电方案与消防专篇最终核定。`,
    });
  }

  const severity = overallAlertSeverity(alerts);
  const complianceSummary: PowerLoadClassificationResult["complianceSummary"] =
    severity === "danger"
      ? "违反强条"
      : severity === "warn"
        ? "存在提示项"
        : "符合配置原则";

  return {
    valid: true,
    gradeLabel: gradeSpec.label,
    requiredPowerDescription: gradeSpec.requiredPowerDescription,
    minimumCircuitCount: gradeSpec.minimumCircuitCount,
    atsRequirement: gradeSpec.atsRequirement,
    dieselStartLimitNote: gradeSpec.dieselStartLimitNote,
    isolationStatus: isolationViolation ? "违反强条" : "合规隔离",
    complianceSummary,
    alerts,
    overallSeverity: severity,
  };
}

// ============================================================================
// 2. 二项式法与变电所总负荷估算（binomial-demand-load）
// ============================================================================

export interface BinomialLoadGroupInput {
  readonly id: string;
  readonly name: string;
  readonly unitCount: number;
  readonly installedPowerKw: number;
  readonly bFactor: number;
  readonly cFactor: number;
  readonly peakGroupKw: number;
  readonly demandFactor: number;
  readonly powerFactor: number;
}

export type LoadMethodBasis = "binomial" | "demand-factor";

export interface BinomialDemandLoadInput {
  readonly simultaneityFactor: number;
  readonly targetPowerFactor: number;
  readonly primaryMethod: LoadMethodBasis;
  readonly groups: readonly BinomialLoadGroupInput[];
}

export interface BinomialLoadGroupRow {
  readonly id: string;
  readonly name: string;
  readonly unitCount: number;
  readonly installedPowerKw: number;
  readonly binomialActiveKw: number;
  readonly binomialPeakAddKw: number;
  readonly demandActiveKw: number;
  readonly powerFactor: number;
}

export interface MethodSummaryMetrics {
  readonly activePowerKw: number;
  readonly reactivePowerKvar: number;
  readonly apparentPowerKva: number;
  readonly equivalentPowerFactor: number;
  readonly compensationRequiredKvar: number;
  readonly compensatedReactiveKvar: number;
  readonly compensatedApparentKva: number;
}

export interface BinomialDemandLoadResult {
  readonly valid: boolean;
  readonly totalUnits: number | null;
  readonly totalInstalledKw: number | null;
  readonly binomial: MethodSummaryMetrics | null;
  readonly demandFactor: MethodSummaryMetrics | null;
  readonly dominantPeakGroupName: string | null;
  readonly activeDiffPct: number | null;
  readonly suggestedSingleTransformerKva: number | null;
  readonly suggestedDualTransformerKva: number | null;
  readonly groups: readonly BinomialLoadGroupRow[];
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const BINOMIAL_DEMAND_PRESETS: readonly PresetItem<BinomialDemandLoadInput>[] = [
  {
    id: "machining-workshop",
    label: "机加工与冲压车间干线",
    tag: "多组动力 · 二项式对照",
    note: "含大功率冲床、金属切削机床、空压机与吊车负荷的工业配电干线",
    data: {
      simultaneityFactor: 0.9,
      targetPowerFactor: 0.92,
      primaryMethod: "binomial",
      groups: [
        {
          id: "g-press",
          name: "大中型冲压与锻压机",
          unitCount: 6,
          installedPowerKw: 180,
          bFactor: 0.2,
          cFactor: 0.65,
          peakGroupKw: 95,
          demandFactor: 0.5,
          powerFactor: 0.78,
        },
        {
          id: "g-cnc",
          name: "冷加工 CNC 机床群",
          unitCount: 18,
          installedPowerKw: 240,
          bFactor: 0.35,
          cFactor: 0.25,
          peakGroupKw: 55,
          demandFactor: 0.55,
          powerFactor: 0.82,
        },
        {
          id: "g-crane",
          name: "车间桥式起重机（Jc=40%）",
          unitCount: 3,
          installedPowerKw: 90,
          bFactor: 0.15,
          cFactor: 0.6,
          peakGroupKw: 60,
          demandFactor: 0.35,
          powerFactor: 0.7,
        },
        {
          id: "g-hvac-light",
          name: "车间排风与工业照明",
          unitCount: 12,
          installedPowerKw: 60,
          bFactor: 0.75,
          cFactor: 0.1,
          peakGroupKw: 15,
          demandFactor: 0.85,
          powerFactor: 0.92,
        },
      ],
    },
  },
  {
    id: "commercial-substation",
    label: "商业综合体变电所总负荷",
    tag: "多业态汇总 · 需要系数为主",
    note: "变电所级总负荷汇总：中央空调、照明插座、电梯与生活水泵",
    data: {
      simultaneityFactor: 0.85,
      targetPowerFactor: 0.92,
      primaryMethod: "demand-factor",
      groups: [
        {
          id: "c-chiller",
          name: "冷水机组与冷冻冷却泵",
          unitCount: 8,
          installedPowerKw: 620,
          bFactor: 0.65,
          cFactor: 0.25,
          peakGroupKw: 280,
          demandFactor: 0.8,
          powerFactor: 0.85,
        },
        {
          id: "c-light",
          name: "公共与商业照明",
          unitCount: 40,
          installedPowerKw: 320,
          bFactor: 0.7,
          cFactor: 0.15,
          peakGroupKw: 40,
          demandFactor: 0.85,
          powerFactor: 0.92,
        },
        {
          id: "c-elev",
          name: "客梯与扶梯组",
          unitCount: 14,
          installedPowerKw: 260,
          bFactor: 0.3,
          cFactor: 0.45,
          peakGroupKw: 90,
          demandFactor: 0.55,
          powerFactor: 0.8,
        },
        {
          id: "c-socket",
          name: "动力插座与餐饮配电",
          unitCount: 30,
          installedPowerKw: 380,
          bFactor: 0.45,
          cFactor: 0.2,
          peakGroupKw: 60,
          demandFactor: 0.6,
          powerFactor: 0.88,
        },
      ],
    },
  },
  {
    id: "few-heavy-motors",
    label: "少台数大容量泵站",
    tag: "4 台大型机组 · 二项式显著",
    note: "设备台数少且单机容量悬殊时，需要系数法可能低估短时尖峰",
    data: {
      simultaneityFactor: 0.9,
      targetPowerFactor: 0.92,
      primaryMethod: "binomial",
      groups: [
        {
          id: "p-main",
          name: "主循环给水泵组",
          unitCount: 4,
          installedPowerKw: 360,
          bFactor: 0.4,
          cFactor: 0.65,
          peakGroupKw: 270,
          demandFactor: 0.7,
          powerFactor: 0.85,
        },
        {
          id: "p-aux",
          name: "辅助加药与排污泵",
          unitCount: 4,
          installedPowerKw: 45,
          bFactor: 0.35,
          cFactor: 0.3,
          peakGroupKw: 20,
          demandFactor: 0.55,
          powerFactor: 0.82,
        },
      ],
    },
  },
];

function tanPhiFromCos(cosPhi: number): number {
  return Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi)) / cosPhi;
}

function buildMethodSummary(
  activeKw: number,
  reactiveKvar: number,
  targetCosPhi: number,
): MethodSummaryMetrics {
  const apparentKva = Math.hypot(activeKw, reactiveKvar);
  const equivalentPf = apparentKva > 0 ? activeKw / apparentKva : 1;
  const tanTarget = tanPhiFromCos(targetCosPhi);
  const targetReactiveKvar = activeKw * tanTarget;
  const compensationRequiredKvar =
    equivalentPf < targetCosPhi ? Math.max(0, reactiveKvar - targetReactiveKvar) : 0;
  const compensatedReactiveKvar =
    equivalentPf < targetCosPhi ? targetReactiveKvar : reactiveKvar;
  const compensatedApparentKva = Math.hypot(activeKw, compensatedReactiveKvar);

  return {
    activePowerKw: roundTo(activeKw, 3),
    reactivePowerKvar: roundTo(reactiveKvar, 3),
    apparentPowerKva: roundTo(apparentKva, 3),
    equivalentPowerFactor: roundTo(equivalentPf, 3),
    compensationRequiredKvar: roundTo(compensationRequiredKvar, 2),
    compensatedReactiveKvar: roundTo(compensatedReactiveKvar, 3),
    compensatedApparentKva: roundTo(compensatedApparentKva, 3),
  };
}

function suggestTransformerCapacity(apparentKva: number, maxLoadRatio: number): number | null {
  for (const cap of STANDARD_TRANSFORMER_CAPACITIES) {
    if (apparentKva / cap <= maxLoadRatio) {
      return cap;
    }
  }
  return null;
}

/**
 * 同屏对比二项式法与需要系数法负荷汇总、无功补偿至目标 cosφ 与变压器容量建议。
 */
export function solveBinomialDemandLoad(
  input: BinomialDemandLoadInput,
): BinomialDemandLoadResult {
  const alerts: EngineeringAlert[] = [];
  const kSigma = parseUnitFactor(input.simultaneityFactor);
  const targetPf = parseUnitFactor(input.targetPowerFactor);

  if (kSigma === null) {
    alerts.push({
      id: "invalid-k-sigma",
      level: "danger",
      title: "同时系数 KΣ 越界",
      detail: "变电所同时系数 KΣ 必须在 (0, 1] 范围内（常规取 0.80–0.95）。",
    });
  }

  if (targetPf === null) {
    alerts.push({
      id: "invalid-target-pf",
      level: "danger",
      title: "补偿目标功率因数无效",
      detail: "补偿后目标 cosφ 必须在 (0, 1] 范围内（通常按 0.90–0.95 校核）。",
    });
  }

  if (input.groups.length === 0) {
    alerts.push({
      id: "empty-groups",
      level: "danger",
      title: "至少保留 1 组用电设备",
      detail: "请添加设备组或选用上方工程工况预设。",
    });
  }

  let hasRowError = false;
  let totalUnits = 0;
  let totalInstalledKw = 0;
  let sumBinomialBaseKw = 0;
  let sumBinomialBaseKvar = 0;
  let maxPeakAddKw = -1;
  let maxPeakAddKvar = 0;
  let dominantPeakGroupName: string | null = null;
  let sumDemandKw = 0;
  let sumDemandKvar = 0;
  const rows: BinomialLoadGroupRow[] = [];

  input.groups.forEach((group, index) => {
    const label = group.name.trim() || `第 ${index + 1} 组`;
    const n = parsePositiveNumber(group.unitCount);
    const pe = parsePositiveNumber(group.installedPowerKw);
    const b = parseUnitFactor(group.bFactor);
    const c = parseNumberInRange(group.cFactor, 0, 1);
    const px = parseNonNegativeNumber(group.peakGroupKw);
    const kx = parseUnitFactor(group.demandFactor);
    const pf = parseUnitFactor(group.powerFactor);

    if (
      n === null ||
      !Number.isInteger(n) ||
      pe === null ||
      b === null ||
      c === null ||
      px === null ||
      kx === null ||
      pf === null
    ) {
      hasRowError = true;
      alerts.push({
        id: `invalid-group-${group.id}`,
        level: "danger",
        title: `设备组「${label}」参数无效`,
        detail:
          "台数 n 须为正整数，组总容量 Pe > 0，最大数台容量 Px ≥ 0，b/Kx/cosφ 须在 (0, 1]，c 须在 [0, 1]。",
      });
      return;
    }

    if (px > pe) {
      hasRowError = true;
      alerts.push({
        id: `px-exceeds-pe-${group.id}`,
        level: "danger",
        title: `设备组「${label}」中 Px 不能大于 Pe`,
        detail: `最大 x 台设备容量之和 Px（${formatEngineeringNumber(px, 1)} kW）不可超过该组总设备容量 Pe（${formatEngineeringNumber(pe, 1)} kW）。`,
      });
      return;
    }

    const tanPhi = tanPhiFromCos(pf);
    const baseKw = b * pe;
    const peakAddKw = c * px;
    const demandKw = kx * pe;

    totalUnits += n;
    totalInstalledKw += pe;
    sumBinomialBaseKw += baseKw;
    sumBinomialBaseKvar += baseKw * tanPhi;
    sumDemandKw += demandKw;
    sumDemandKvar += demandKw * tanPhi;

    if (peakAddKw > maxPeakAddKw) {
      maxPeakAddKw = peakAddKw;
      maxPeakAddKvar = peakAddKw * tanPhi;
      dominantPeakGroupName = label;
    }

    rows.push({
      id: group.id,
      name: label,
      unitCount: n,
      installedPowerKw: roundTo(pe, 2),
      binomialActiveKw: roundTo(baseKw + peakAddKw, 2),
      binomialPeakAddKw: roundTo(peakAddKw, 2),
      demandActiveKw: roundTo(demandKw, 2),
      powerFactor: pf,
    });
  });

  if (kSigma === null || targetPf === null || input.groups.length === 0 || hasRowError) {
    return {
      valid: false,
      totalUnits: null,
      totalInstalledKw: null,
      binomial: null,
      demandFactor: null,
      dominantPeakGroupName: null,
      activeDiffPct: null,
      suggestedSingleTransformerKva: null,
      suggestedDualTransformerKva: null,
      groups: [],
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const effectivePeakAddKw = Math.max(0, maxPeakAddKw);
  const binomialSummary = buildMethodSummary(
    sumBinomialBaseKw + effectivePeakAddKw,
    sumBinomialBaseKvar + maxPeakAddKvar,
    targetPf,
  );
  const demandSummary = buildMethodSummary(
    sumDemandKw * kSigma,
    sumDemandKvar * kSigma,
    targetPf,
  );

  const activeDiffPct =
    demandSummary.activePowerKw > 0
      ? roundTo(
          ((binomialSummary.activePowerKw - demandSummary.activePowerKw) /
            demandSummary.activePowerKw) *
            100,
          1,
        )
      : 0;

  const primarySummary =
    input.primaryMethod === "binomial" ? binomialSummary : demandSummary;

  const suggestedSingleTransformerKva = suggestTransformerCapacity(
    primarySummary.compensatedApparentKva,
    0.85,
  );
  const suggestedDualTransformerKva = suggestTransformerCapacity(
    primarySummary.compensatedApparentKva / 2,
    0.75,
  );

  if (input.primaryMethod === "binomial" && (input.groups.length >= 3 || totalUnits >= 15)) {
    alerts.push({
      id: "binomial-substation-scope",
      level: "warn",
      title: "变电所多组总负荷提示：主变选型宜与需要系数法互校",
      detail:
        "二项式法在仅取最大一组附加峰值（c·Px）max 时，仍常用于台数较少、容量悬殊的车间配电干线；多馈线变电所总负荷汇总通常以需要系数法为主基准。",
    });
  }

  if (Math.abs(activeDiffPct) > 20) {
    alerts.push({
      id: "method-divergence",
      level: "warn",
      title: `二项式法与需要系数法计算有功相差 ${formatEngineeringNumber(activeDiffPct, 1)}%`,
      detail:
        activeDiffPct > 0
          ? "二项式法偏高，说明最大数台设备附加尖峰占比较显著，局部支干线须按较大值校验。"
          : "需要系数法偏高，建议核对各组 b、c、Px 与 Kx 系数取值是否与设备运行制相符。",
    });
  }

  if (suggestedSingleTransformerKva === null) {
    alerts.push({
      id: "exceeds-single-transformer",
      level: "warn",
      title: "单台 2500 kVA 无法满足 ≤85% 负载率",
      detail: "总视在负荷较大，建议拆分为多台配电变压器或按中压 10 kV 分区变电所方案配电。",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "binomial-demand-ok",
      level: "ok",
      title: `双算法校核完成：补偿后计算视在功率 ${formatEngineeringNumber(primarySummary.compensatedApparentKva, 1)} kVA`,
      detail: `最大峰值附加组为「${dominantPeakGroupName ?? "—"}」，可带入配电变压器选型对比常态与 N-1 负载率。`,
    });
  }

  return {
    valid: true,
    totalUnits,
    totalInstalledKw: roundTo(totalInstalledKw, 2),
    binomial: binomialSummary,
    demandFactor: demandSummary,
    dominantPeakGroupName,
    activeDiffPct,
    suggestedSingleTransformerKva,
    suggestedDualTransformerKva,
    groups: rows,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 3. 配电变压器选型与损耗对比（transformer-sizing-loss）
// ============================================================================

export type TransformerSeries = "S13" | "S20" | "SCB14" | "custom";

export interface TransformerSeriesLosses {
  readonly p0W: number;
  readonly pkW: number;
  readonly ukPct?: number;
  readonly starred?: boolean;
}

export interface TransformerCatalogEntry {
  readonly capacityKva: number;
  readonly ukPct: number;
  readonly s13: TransformerSeriesLosses | null;
  readonly s20: TransformerSeriesLosses | null;
  readonly scb14: TransformerSeriesLosses | null;
}

/**
 * 10/0.4 kV 配电变压器离散标准容量与 GB 20052-2024 / 2020 典型损耗对照表。
 * S20-30 kVA 与 2500 kVA 油浸式标注 starred，提示核验标准正文及出厂试验报告。
 */
export const TRANSFORMER_CATALOG: readonly TransformerCatalogEntry[] = [
  { capacityKva: 30, ukPct: 4.0, s13: { p0W: 70, pkW: 505 }, s20: { p0W: 55, pkW: 455, starred: true }, scb14: { p0W: 130, pkW: 640, ukPct: 4.0 } },
  { capacityKva: 50, ukPct: 4.0, s13: { p0W: 90, pkW: 730 }, s20: { p0W: 80, pkW: 655 }, scb14: { p0W: 185, pkW: 900, ukPct: 4.0 } },
  { capacityKva: 63, ukPct: 4.0, s13: { p0W: 100, pkW: 870 }, s20: { p0W: 90, pkW: 785 }, scb14: null },
  { capacityKva: 80, ukPct: 4.0, s13: { p0W: 115, pkW: 1050 }, s20: { p0W: 105, pkW: 945 }, scb14: { p0W: 250, pkW: 1240, ukPct: 4.0 } },
  { capacityKva: 100, ukPct: 4.0, s13: { p0W: 135, pkW: 1265 }, s20: { p0W: 120, pkW: 1140 }, scb14: { p0W: 270, pkW: 1415, ukPct: 4.0 } },
  { capacityKva: 125, ukPct: 4.0, s13: { p0W: 150, pkW: 1510 }, s20: { p0W: 135, pkW: 1360 }, scb14: { p0W: 320, pkW: 1665, ukPct: 4.0 } },
  { capacityKva: 160, ukPct: 4.0, s13: { p0W: 180, pkW: 1850 }, s20: { p0W: 160, pkW: 1665 }, scb14: { p0W: 365, pkW: 1915, ukPct: 4.0 } },
  { capacityKva: 200, ukPct: 4.0, s13: { p0W: 215, pkW: 2185 }, s20: { p0W: 190, pkW: 1970 }, scb14: { p0W: 420, pkW: 2275, ukPct: 4.0 } },
  { capacityKva: 250, ukPct: 4.0, s13: { p0W: 260, pkW: 2560 }, s20: { p0W: 230, pkW: 2300 }, scb14: { p0W: 490, pkW: 2485, ukPct: 4.0 } },
  { capacityKva: 315, ukPct: 4.0, s13: { p0W: 305, pkW: 3065 }, s20: { p0W: 270, pkW: 2760 }, scb14: { p0W: 600, pkW: 3125, ukPct: 4.0 } },
  { capacityKva: 400, ukPct: 4.0, s13: { p0W: 370, pkW: 3615 }, s20: { p0W: 330, pkW: 3250 }, scb14: { p0W: 665, pkW: 3590, ukPct: 4.0 } },
  { capacityKva: 500, ukPct: 4.5, s13: { p0W: 430, pkW: 4330 }, s20: { p0W: 385, pkW: 3900 }, scb14: { p0W: 790, pkW: 4390, ukPct: 4.0 } },
  { capacityKva: 630, ukPct: 4.5, s13: { p0W: 510, pkW: 4960 }, s20: { p0W: 455, pkW: 4480 }, scb14: { p0W: 910, pkW: 5290, ukPct: 4.0 } },
  { capacityKva: 800, ukPct: 4.5, s13: { p0W: 630, pkW: 6000 }, s20: { p0W: 560, pkW: 5450 }, scb14: { p0W: 1035, pkW: 6265, ukPct: 6.0 } },
  { capacityKva: 1000, ukPct: 4.5, s13: { p0W: 745, pkW: 8240 }, s20: { p0W: 665, pkW: 7300 }, scb14: { p0W: 1205, pkW: 7315, ukPct: 6.0 } },
  { capacityKva: 1250, ukPct: 4.5, s13: { p0W: 870, pkW: 9600 }, s20: { p0W: 775, pkW: 8500 }, scb14: { p0W: 1420, pkW: 8720, ukPct: 6.0 } },
  { capacityKva: 1600, ukPct: 6.0, s13: { p0W: 1050, pkW: 11600 }, s20: { p0W: 935, pkW: 10300 }, scb14: { p0W: 1665, pkW: 10555, ukPct: 6.0 } },
  { capacityKva: 2000, ukPct: 6.0, s13: { p0W: 1225, pkW: 14640 }, s20: { p0W: 1090, pkW: 12900 }, scb14: { p0W: 2075, pkW: 13005, ukPct: 6.0 } },
  { capacityKva: 2500, ukPct: 6.0, s13: { p0W: 1440, pkW: 14840, starred: true }, s20: { p0W: 1280, pkW: 13400, starred: true }, scb14: { p0W: 2450, pkW: 15445, ukPct: 6.0 } },
];

export const STANDARD_TRANSFORMER_CAPACITIES: readonly number[] = Array.from(
  new Set(TRANSFORMER_CATALOG.map((entry) => entry.capacityKva)),
);

/** 35 kV 主变及自定义大容量参数模式允许的标准离散容量档位（kVA，严禁非标中间值插值）。 */
const CUSTOM_HIGH_CAPACITY_RATINGS: ReadonlySet<number> = new Set([
  3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000,
]);

export interface TransformerSeriesComparisonRow {
  readonly series: "S13" | "S20" | "SCB14";
  readonly seriesLabel: string;
  readonly energyEfficiencyGrade: string;
  readonly available: boolean;
  readonly ukPct: number | null;
  readonly p0W: number | null;
  readonly pkW: number | null;
  readonly annualTotalLossKwh: number | null;
  readonly annualLossCostYuan: number | null;
  readonly starred: boolean;
}

export interface TransformerSizingInput {
  readonly apparentLoadKva: number;
  readonly criticalLoadKva: number;
  readonly transformerCount: 1 | 2;
  readonly series: TransformerSeries;
  readonly selectedCapacityKva: number;
  readonly nMinus1OverloadLimitPct: number;
  readonly annualLossHours: number;
  readonly electricityPriceYuanPerKwh: number;
  readonly customP0W: number;
  readonly customPkW: number;
  readonly customUkPct: number;
}

export interface TransformerSizingResult {
  readonly valid: boolean;
  readonly isStandardCapacity: boolean;
  readonly isVerificationStarred: boolean;
  readonly selectedCapacityKva: number | null;
  readonly recommendedCapacityKva: number | null;
  readonly normalLoadRatePct: number | null;
  readonly nMinus1LoadRatePct: number | null;
  readonly p0W: number | null;
  readonly pkW: number | null;
  readonly ukPct: number | null;
  readonly annualNoLoadLossKwh: number | null;
  readonly annualLoadLossKwh: number | null;
  readonly annualTotalLossKwh: number | null;
  readonly annualLossCostYuan: number | null;
  readonly seriesComparison: readonly TransformerSeriesComparisonRow[];
  readonly alerts: readonly EngineeringAlert[];
  readonly overallSeverity: AlertLevel;
}

export const TRANSFORMER_SIZING_PRESETS: readonly PresetItem<TransformerSizingInput>[] = [
  {
    id: "dual-800-s20",
    label: "双台 800 kVA 互备（S20）",
    tag: "Sc 1100 · S12 720 kVA",
    note: "办公/厂房双台互备常态 68.8%，N-1 停运承担一/二级负荷 90%",
    data: {
      apparentLoadKva: 1100,
      criticalLoadKva: 720,
      transformerCount: 2,
      series: "S20",
      selectedCapacityKva: 800,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3000,
      electricityPriceYuanPerKwh: 0.8,
      customP0W: 560,
      customPkW: 5450,
      customUkPct: 4.5,
    },
  },
  {
    id: "single-630-scb14",
    label: "楼宇干式变 630 kVA（SCB14）",
    tag: "SCB14 · 2 级能效",
    note: "室内附设变电所干式配变常规经济运行工况（负载率 ~76%）",
    data: {
      apparentLoadKva: 480,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "SCB14",
      selectedCapacityKva: 630,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 2800,
      electricityPriceYuanPerKwh: 0.85,
      customP0W: 910,
      customPkW: 5290,
      customUkPct: 4.0,
    },
  },
  {
    id: "large-1600-warning",
    label: "大容量 1600 kVA 校核",
    tag: "0.4kV > 1250 kVA 提醒",
    note: "触发 GB 50053-2013 第 3.3.3 条 0.4 kV 单台配变不宜大于 1250 kVA 警示",
    data: {
      apparentLoadKva: 1300,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "SCB14",
      selectedCapacityKva: 1600,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3200,
      electricityPriceYuanPerKwh: 0.8,
      customP0W: 1665,
      customPkW: 10555,
      customUkPct: 6.0,
    },
  },
  {
    id: "custom-scb18-1000",
    label: "自定义 1 级能效（SCB18）",
    tag: "自定义损耗覆写",
    note: "手动填写 SCB18 或 35 kV 变压器厂家实测 P0/Pk/Uk% 进行损耗测算",
    data: {
      apparentLoadKva: 750,
      criticalLoadKva: 0,
      transformerCount: 1,
      series: "custom",
      selectedCapacityKva: 1000,
      nMinus1OverloadLimitPct: 120,
      annualLossHours: 3500,
      electricityPriceYuanPerKwh: 0.85,
      customP0W: 1085,
      customPkW: 6580,
      customUkPct: 6.0,
    },
  },
];

const catalogByCapacity = new Map(TRANSFORMER_CATALOG.map((row) => [row.capacityKva, row]));

function computeAnnualLoss(
  count: 1 | 2,
  p0W: number,
  pkW: number,
  loadRatio: number,
  annualLossHours: number,
  price: number,
) {
  const noLoadKwh = count * (p0W / 1000) * 8760;
  const loadKwh = count * (pkW / 1000) * loadRatio * loadRatio * annualLossHours;
  const totalKwh = noLoadKwh + loadKwh;
  return {
    noLoadKwh,
    loadKwh,
    totalKwh,
    costYuan: totalKwh * price,
  };
}

function seriesDataForEntry(
  entry: TransformerCatalogEntry,
  series: "S13" | "S20" | "SCB14",
): { readonly p0W: number; readonly pkW: number; readonly ukPct: number; readonly starred: boolean } | null {
  const raw = series === "S13" ? entry.s13 : series === "S20" ? entry.s20 : entry.scb14;
  if (!raw) return null;
  return {
    p0W: raw.p0W,
    pkW: raw.pkW,
    ukPct: raw.ukPct ?? entry.ukPct,
    starred: Boolean(raw.starred),
  };
}

function recommendStandardCapacity(
  apparentLoadKva: number,
  criticalLoadKva: number,
  count: 1 | 2,
  nMinus1LimitPct: number,
  series: TransformerSeries,
): number | null {
  for (const entry of TRANSFORMER_CATALOG) {
    if (series === "SCB14" && entry.scb14 === null) continue;
    const normalRate = (apparentLoadKva / (count * entry.capacityKva)) * 100;
    const nMinus1Rate = count === 2 ? (criticalLoadKva / entry.capacityKva) * 100 : 0;
    if (normalRate <= 85 && (count === 1 || nMinus1Rate <= nMinus1LimitPct)) {
      return entry.capacityKva;
    }
  }
  return null;
}

/**
 * 校核 10/0.4 kV 配电变压器标准容量、常态与 N-1 负载率及年损耗电费。
 * 严格禁止对非标中间容量做线性插值。
 */
export function solveTransformerSizingLoss(
  input: TransformerSizingInput,
): TransformerSizingResult {
  const alerts: EngineeringAlert[] = [];

  const apparentLoad = parsePositiveNumber(input.apparentLoadKva);
  const criticalLoad = parseNonNegativeNumber(input.criticalLoadKva);
  const selectedCap = parsePositiveNumber(input.selectedCapacityKva);
  const nMinus1Limit = parseNumberInRange(input.nMinus1OverloadLimitPct, 100, 150);
  const lossHours = parseNumberInRange(input.annualLossHours, 0, 8760);
  const price = parseNonNegativeNumber(input.electricityPriceYuanPerKwh);

  const catalogEntry = selectedCap !== null ? catalogByCapacity.get(selectedCap) : undefined;
  const isCustomHighCapacity =
    input.series === "custom" &&
    selectedCap !== null &&
    CUSTOM_HIGH_CAPACITY_RATINGS.has(selectedCap);
  const resolvedCapacityKva = catalogEntry?.capacityKva ?? (isCustomHighCapacity ? selectedCap : null);
  const isStandardCapacity = resolvedCapacityKva !== null;

  if (selectedCap === null || !isStandardCapacity) {
    alerts.push({
      id: "non-standard-capacity-rejected",
      level: "danger",
      title: "禁止对非标中间变压器容量做线性插值",
      detail:
        "配电变压器空载损耗、负载损耗与短路阻抗按国标离散容量档位（10/0.4 kV 30–2500 kVA；自定义 35 kV 可选 3150–20000 kVA）制造与检定；严禁对非标中间容量（如 750/900 kVA）线性插值，请改选最邻近国标标准容量。",
    });
  }

  if (apparentLoad === null) {
    alerts.push({
      id: "invalid-apparent-load",
      level: "danger",
      title: "总计算视在功率 Sc 必须大于 0 kVA",
      detail: "请输入有效的变电所总计算视在功率 Sc。",
    });
  }

  if (criticalLoad === null) {
    alerts.push({
      id: "invalid-critical-load",
      level: "danger",
      title: "一/二级负荷 S12 无效",
      detail: "一/二级负荷视在功率须为 ≥ 0 的有限数值。",
    });
  } else if (apparentLoad !== null && criticalLoad > apparentLoad) {
    alerts.push({
      id: "critical-exceeds-total",
      level: "danger",
      title: "一/二级负荷 S12 不能大于总计算负荷 Sc",
      detail: "请核对负荷统计口径，保证 S12 ≤ Sc。",
    });
  }

  if (nMinus1Limit === null) {
    alerts.push({
      id: "invalid-n1-limit",
      level: "danger",
      title: "N-1 短时过载上限越界",
      detail: "N-1 允许过载上限应在 100%–150% 之间（工程常规取 120%）。",
    });
  }

  if (lossHours === null || price === null) {
    alerts.push({
      id: "invalid-loss-hours-price",
      level: "danger",
      title: "年损耗小时数或电价参数无效",
      detail: "年最大负荷损耗小时数 τ 应在 0–8760 h 之间，电价须 ≥ 0 元/kWh。",
    });
  }

  let resolvedP0: number | null = null;
  let resolvedPk: number | null = null;
  let resolvedUk: number | null = null;
  let isVerificationStarred = false;

  if (input.series === "custom") {
    const cP0 = parseNonNegativeNumber(input.customP0W);
    const cPk = parsePositiveNumber(input.customPkW);
    const cUk = parseNumberInRange(input.customUkPct, 1, 20);
    if (cP0 === null || cPk === null || cUk === null) {
      alerts.push({
        id: "invalid-custom-params",
        level: "danger",
        title: "自定义变压器损耗或阻抗参数无效",
        detail: "请填写有效的空载损耗 P0 (≥0 W)、负载损耗 Pk (>0 W) 与短路阻抗 Uk% (1–20%)。",
      });
    } else {
      resolvedP0 = cP0;
      resolvedPk = cPk;
      resolvedUk = cUk;
    }
  } else if (catalogEntry) {
    const spec = seriesDataForEntry(catalogEntry, input.series);
    if (!spec) {
      alerts.push({
        id: "missing-series-entry",
        level: "danger",
        title: `${input.series}-${catalogEntry.capacityKva} kVA 尚未收录于已核实标准表`,
        detail: `所选 ${input.series} 系列未收录 ${catalogEntry.capacityKva} kVA 非常规档位，禁止插值外推；请改选邻近标准档位或切换「自定义参数」模式输入制造厂样本实测值。`,
      });
    } else {
      resolvedP0 = spec.p0W;
      resolvedPk = spec.pkW;
      resolvedUk = spec.ukPct;
      isVerificationStarred = spec.starred;
    }
  }

  if (
    !isStandardCapacity ||
    resolvedCapacityKva === null ||
    apparentLoad === null ||
    criticalLoad === null ||
    criticalLoad > apparentLoad ||
    nMinus1Limit === null ||
    lossHours === null ||
    price === null ||
    resolvedP0 === null ||
    resolvedPk === null ||
    resolvedUk === null
  ) {
    return {
      valid: false,
      isStandardCapacity,
      isVerificationStarred: false,
      selectedCapacityKva: isStandardCapacity ? selectedCap : null,
      recommendedCapacityKva: null,
      normalLoadRatePct: null,
      nMinus1LoadRatePct: null,
      p0W: null,
      pkW: null,
      ukPct: null,
      annualNoLoadLossKwh: null,
      annualLoadLossKwh: null,
      annualTotalLossKwh: null,
      annualLossCostYuan: null,
      seriesComparison: [],
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const normalLoadRatio = apparentLoad / (input.transformerCount * resolvedCapacityKva);
  const normalLoadRatePct = normalLoadRatio * 100;
  const nMinus1LoadRatePct =
    input.transformerCount === 2 ? (criticalLoad / resolvedCapacityKva) * 100 : null;

  const lossCalc = computeAnnualLoss(
    input.transformerCount,
    resolvedP0,
    resolvedPk,
    normalLoadRatio,
    lossHours,
    price,
  );

  const seriesMeta: ReadonlyArray<{
    readonly key: "S13" | "S20" | "SCB14";
    readonly label: string;
    readonly grade: string;
  }> = [
    { key: "S13", label: "S13 油浸式", grade: "3 级准入" },
    { key: "S20", label: "S20 油浸式", grade: "2 级节能" },
    { key: "SCB14", label: "SCB14 干式", grade: "2 级节能" },
  ];

  const seriesComparison: TransformerSeriesComparisonRow[] = seriesMeta.map((meta) => {
    const spec = catalogEntry ? seriesDataForEntry(catalogEntry, meta.key) : null;
    if (!spec) {
      return {
        series: meta.key,
        seriesLabel: meta.label,
        energyEfficiencyGrade: meta.grade,
        available: false,
        ukPct: null,
        p0W: null,
        pkW: null,
        annualTotalLossKwh: null,
        annualLossCostYuan: null,
        starred: false,
      };
    }
    const rowLoss = computeAnnualLoss(
      input.transformerCount,
      spec.p0W,
      spec.pkW,
      normalLoadRatio,
      lossHours,
      price,
    );
    return {
      series: meta.key,
      seriesLabel: meta.label,
      energyEfficiencyGrade: meta.grade,
      available: true,
      ukPct: spec.ukPct,
      p0W: spec.p0W,
      pkW: spec.pkW,
      annualTotalLossKwh: roundTo(rowLoss.totalKwh, 1),
      annualLossCostYuan: roundTo(rowLoss.costYuan, 0),
      starred: spec.starred,
    };
  });

  const recommendedCapacityKva = recommendStandardCapacity(
    apparentLoad,
    criticalLoad,
    input.transformerCount,
    nMinus1Limit,
    input.series,
  );

  if (nMinus1LoadRatePct !== null && nMinus1LoadRatePct > nMinus1Limit) {
    alerts.push({
      id: "n-minus-1-overload-fail",
      level: "danger",
      title: `不满足 GB 50053-2013 第 3.3.2 条 N-1 校核（停运负载率 ${formatEngineeringNumber(nMinus1LoadRatePct, 1)}% > ${formatEngineeringNumber(nMinus1Limit, 0)}%）`,
      detail: `任意一台停运时，余下 1 台须承担全部一/二级负荷 ${formatEngineeringNumber(criticalLoad, 1)} kVA；当前所选 ${resolvedCapacityKva} kVA 过载超限，请增大容量或调整重要负荷范围。`,
    });
  }

  if (resolvedCapacityKva > 1250 && resolvedCapacityKva <= 2500) {
    alerts.push({
      id: "over-1250-kva",
      level: "warn",
      title: `0.4 kV 单台配变容量 ${resolvedCapacityKva} kVA > 1250 kVA（GB 50053-2013 第 3.3.3 条）`,
      detail:
        "规范规定低压为 0.4 kV 时单台配电变压器容量不宜大于 1250 kVA；仅在负荷集中且技术经济合理时选用更大容量，须重点复核低压主母线额定电流与框架断路器分断能力。",
    });
  }

  if (normalLoadRatePct > 85) {
    alerts.push({
      id: "high-normal-load-rate",
      level: "warn",
      title: `常态负载率偏高（${formatEngineeringNumber(normalLoadRatePct, 1)}% > 85%）`,
      detail: "超出 70%–85% 常规经济安全运行区间，建议上调一档标准容量（推荐 " + (recommendedCapacityKva ? `${recommendedCapacityKva} kVA` : "多台分列") + "）。",
    });
  } else if (normalLoadRatePct < 45) {
    alerts.push({
      id: "low-normal-load-rate",
      level: "warn",
      title: `常态负载率偏低（${formatEngineeringNumber(normalLoadRatePct, 1)}% < 45%）`,
      detail: "长期轻载运行时空载铁损占比较高，可结合远期增长需求评估是否降档选型。",
    });
  }

  if (isVerificationStarred) {
    alerts.push({
      id: "starred-spec-verify",
      level: "warn",
      title: `* 待核验规格提示：${input.series}-${resolvedCapacityKva} kVA`,
      detail:
        "公开摘录中 S20-30 kVA 空载损耗及 GB 20052-2024 对 10 kV / 2500 kVA 油浸式 1、2 级负载损耗存在修订差异；正式招标与校核须以 GB 20052-2024 正文表 1 及厂家试验报告为准。",
    });
  }

  if (input.series === "S13") {
    alerts.push({
      id: "s13-grade3-note",
      level: "warn",
      title: "S13 属于 GB 20052 3 级能效准入限定值",
      detail: "工程新建与节能评审项目通常优先推荐 2 级及以上节能评价值型号（S20 / SCB14 / S22 / SCB18）。",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "transformer-sizing-ok",
      level: "ok",
      title: `${input.transformerCount} 台 ${resolvedCapacityKva} kVA 常态负载率 ${formatEngineeringNumber(normalLoadRatePct, 1)}% 处于经济运行区间`,
      detail: `年估算总损耗 ${formatEngineeringNumber(lossCalc.totalKwh, 0)} kWh（约 ${formatEngineeringNumber(lossCalc.costYuan, 0)} 元/年）。`,
    });
  }

  return {
    valid: true,
    isStandardCapacity: true,
    isVerificationStarred,
    selectedCapacityKva: resolvedCapacityKva,
    recommendedCapacityKva,
    normalLoadRatePct: roundTo(normalLoadRatePct, 2),
    nMinus1LoadRatePct: nMinus1LoadRatePct !== null ? roundTo(nMinus1LoadRatePct, 2) : null,
    p0W: resolvedP0,
    pkW: resolvedPk,
    ukPct: resolvedUk,
    annualNoLoadLossKwh: roundTo(lossCalc.noLoadKwh, 1),
    annualLoadLossKwh: roundTo(lossCalc.loadKwh, 1),
    annualTotalLossKwh: roundTo(lossCalc.totalKwh, 1),
    annualLossCostYuan: roundTo(lossCalc.costYuan, 0),
    seriesComparison,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}
