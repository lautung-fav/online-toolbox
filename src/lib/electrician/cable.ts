// 强电「线缆选型与穿管敷设」板块纯领域求解与国标查表模块（zero DOM/React）。
// 遵循 GB/T 16895.6-2014、GB 50054-2011、GB 50052-2009、GB 50303-2015、GB 50217-2018。

import {
  formatElectricianNumber,
  overallAlertSeverity,
  parseNonNegativeNumber,
  parsePositiveNumber,
  parsePowerFactor,
  roundTo,
  SQRT3,
  type AlertLevel,
  type CalcMode,
  type ConductorMaterial,
  type ElectricianAlert,
  type InsulationType,
  type InstallMethod,
  type PhaseMode,
  type PresetItem,
} from "./common";

export const STANDARD_CABLE_SIZES = [
  1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240,
] as const;

export type StandardCableSize = (typeof STANDARD_CABLE_SIZES)[number];

export const AMBIENT_TEMP_OPTIONS = [
  10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60,
] as const;

export const CIRCUIT_GROUPING_OPTIONS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 16, 20,
] as const;

const AWG_APPROX_BY_MM2: Readonly<Record<number, string>> = {
  1.5: "约 16–15 AWG",
  2.5: "约 14–13 AWG",
  4: "约 12–11 AWG",
  6: "约 10–9 AWG",
  10: "约 8–7 AWG",
  16: "约 6–5 AWG",
  25: "约 4–3 AWG",
  35: "约 2 AWG",
  50: "约 1/0 AWG",
  70: "约 2/0 AWG",
  95: "约 3/0 AWG",
  120: "约 4/0 AWG",
  150: "约 300 kcmil",
  185: "约 350 kcmil",
  240: "约 500 kcmil",
};

// [B1 穿导管, C 沿墙明敷/无孔托盘, E 有孔桥架/空气自由敷设]
type AmpacityTriple = readonly [number | null, number | null, number | null];

/**
 * GB/T 16895.6-2014（eqv IEC 60364-5-52:2009）30°C 空气基准载流量表（A）。
 * null 表示国标原表未列示该组合，严禁通过插值或外推补全。
 */
const BASE_AMPACITY_30C: Readonly<
  Record<
    ConductorMaterial,
    Record<InsulationType, Record<PhaseMode, Readonly<Record<number, AmpacityTriple>>>>
  >
> = {
  copper: {
    pvc: {
      single: {
        1.5: [17.5, 19.5, 22],
        2.5: [24, 27, 30],
        4: [32, 36, 40],
        6: [41, 46, 51],
        10: [57, 63, 70],
        16: [76, 85, 94],
        25: [101, 112, 119],
        35: [125, 138, 148],
        50: [151, 168, 180],
        70: [192, 213, 232],
        95: [232, 258, 282],
        120: [269, 299, 328],
        150: [300, 344, 379],
        185: [341, 392, 434],
        240: [400, 461, 514],
      },
      three: {
        1.5: [15.5, 17.5, 18.5],
        2.5: [21, 24, 25],
        4: [28, 32, 34],
        6: [36, 41, 43],
        10: [50, 57, 60],
        16: [68, 76, 80],
        25: [89, 96, 101],
        35: [110, 119, 126],
        50: [134, 144, 153],
        70: [171, 184, 196],
        95: [207, 223, 238],
        120: [239, 259, 276],
        150: [269, 299, 319],
        185: [305, 341, 364],
        240: [359, 403, 430],
      },
    },
    xlpe: {
      single: {
        1.5: [23, 24, 26],
        2.5: [31, 33, 36],
        4: [42, 45, 49],
        6: [54, 58, 63],
        10: [75, 80, 86],
        16: [100, 107, 115],
        25: [133, 138, 149],
        35: [164, 171, 185],
        50: [198, 209, 225],
        70: [253, 269, 289],
        95: [306, 328, 352],
        120: [354, 382, 410],
        150: [393, 441, 473],
        185: [449, 506, 542],
        240: [528, 599, 641],
      },
      three: {
        1.5: [20, 22, 23],
        2.5: [28, 30, 32],
        4: [37, 40, 42],
        6: [48, 52, 54],
        10: [66, 71, 75],
        16: [88, 96, 100],
        25: [117, 119, 127],
        35: [144, 147, 158],
        50: [175, 179, 192],
        70: [222, 229, 246],
        95: [269, 278, 298],
        120: [312, 322, 346],
        150: [342, 371, 399],
        185: [384, 424, 456],
        240: [450, 500, 538],
      },
    },
  },
  aluminum: {
    pvc: {
      single: {
        1.5: [null, null, null],
        2.5: [18.5, 21, null],
        4: [25, 28, null],
        6: [32, 36, null],
        10: [44, 49, null],
        16: [60, 66, null],
        25: [79, 83, null],
        35: [97, 103, null],
        50: [118, 125, null],
        70: [150, 160, null],
        95: [181, 195, null],
        120: [210, 226, null],
        150: [234, 261, null],
        185: [266, 298, null],
        240: [312, 352, null],
      },
      three: {
        1.5: [null, null, null],
        2.5: [16.5, 18.5, null],
        4: [22, 25, null],
        6: [28, 32, null],
        10: [39, 44, null],
        16: [53, 59, null],
        25: [70, 73, 78],
        35: [86, 90, 96],
        50: [104, 110, 117],
        70: [133, 140, 150],
        95: [161, 170, 183],
        120: [186, 197, 212],
        150: [204, 227, 245],
        185: [230, 259, 280],
        240: [269, 305, 330],
      },
    },
    xlpe: {
      single: {
        1.5: [null, null, null],
        2.5: [null, null, null],
        4: [null, null, null],
        6: [null, null, null],
        10: [null, null, null],
        16: [76, 84, null],
        25: [101, 107, null],
        35: [125, 132, null],
        50: [152, 161, null],
        70: [194, 206, null],
        95: [236, 252, null],
        120: [274, 293, null],
        150: [null, null, null],
        185: [null, null, null],
        240: [null, null, null],
      },
      three: {
        1.5: [null, null, null],
        2.5: [null, null, null],
        4: [null, null, null],
        6: [null, null, null],
        10: [null, null, null],
        16: [71, 76, null],
        25: [93, 90, 98],
        35: [116, 112, 122],
        50: [140, 136, 149],
        70: [179, 174, 192],
        95: [217, 211, 235],
        120: [251, 245, 273],
        150: [267, 283, 316],
        185: [300, 323, 363],
        240: [351, 382, 430],
      },
    },
  },
};

export interface ConductorB1Entry {
  readonly sizeMm2: StandardCableSize;
  readonly singleIzA: number;
  readonly threeIzA: number;
}

/** GB/T 16895.6-2014 铜芯 PVC (70°C) B1 穿管敷设 30°C 基准参考载流量列表（A）。 */
export const COPPER_PVC_B1_30C_OPTIONS: readonly ConductorB1Entry[] = STANDARD_CABLE_SIZES.flatMap(
  (sizeMm2) => {
    const singleIzA = BASE_AMPACITY_30C.copper.pvc.single[sizeMm2]?.[0];
    const threeIzA = BASE_AMPACITY_30C.copper.pvc.three[sizeMm2]?.[0];
    return typeof singleIzA === "number" && typeof threeIzA === "number"
      ? [{ sizeMm2, singleIzA, threeIzA }]
      : [];
  },
);

// 传统 25°C 空气参考表（铜芯 PVC 穿管 B1，1.5–35 mm²）：[2 载流 B1, 3 载流 B1]
const LEGACY_25C_COPPER_PVC_B1: Readonly<Record<number, readonly [number, number]>> = {
  1.5: [20, 17],
  2.5: [27, 24],
  4: [36, 31],
  6: [46, 41],
  10: [64, 57],
  16: [85, 73],
  25: [112, 95],
  35: [138, 125],
};

// GB/T 16895.6-2014 表 B.52.14 环境温度校正系数 k1（30°C 基准）
const TEMP_FACTORS_PVC: Readonly<Record<number, number>> = {
  10: 1.22,
  15: 1.17,
  20: 1.12,
  25: 1.06,
  30: 1.0,
  35: 0.94,
  40: 0.87,
  45: 0.79,
  50: 0.71,
  55: 0.61,
  60: 0.5,
};

const TEMP_FACTORS_XLPE: Readonly<Record<number, number>> = {
  10: 1.15,
  15: 1.12,
  20: 1.08,
  25: 1.04,
  30: 1.0,
  35: 0.96,
  40: 0.91,
  45: 0.87,
  50: 0.82,
  55: 0.76,
  60: 0.71,
};

// 表 B.52.17：穿管 / 封闭槽盒 / 成束紧靠
const GROUPING_B1_C_ENTRIES: readonly (readonly [number, number])[] = [
  [1, 1.0],
  [2, 0.8],
  [3, 0.7],
  [4, 0.65],
  [5, 0.6],
  [6, 0.57],
  [7, 0.54],
  [8, 0.52],
  [9, 0.5],
  [12, 0.45],
  [16, 0.41],
  [20, 0.38],
];

// 表 B.52.20：水平有孔托盘单层紧靠
const GROUPING_E_ENTRIES: readonly (readonly [number, number])[] = [
  [1, 1.0],
  [2, 0.88],
  [3, 0.82],
  [4, 0.79],
  [6, 0.76],
  [9, 0.73],
];

function methodIndex(method: InstallMethod): 0 | 1 | 2 {
  if (method === "B1") return 0;
  if (method === "C") return 1;
  return 2;
}

function lookupTempFactor(insulation: InsulationType, ambientC: number): number {
  const table = insulation === "pvc" ? TEMP_FACTORS_PVC : TEMP_FACTORS_XLPE;
  if (table[ambientC] !== undefined) return table[ambientC];
  const maxTheta = insulation === "pvc" ? 70 : 90;
  return roundTo(Math.sqrt((maxTheta - ambientC) / (maxTheta - 30)), 2);
}

function lookupGroupingFactor(method: InstallMethod, circuits: number): number {
  const entries = method === "E" ? GROUPING_E_ENTRIES : GROUPING_B1_C_ENTRIES;
  for (const [count, factor] of entries) {
    if (circuits <= count) return factor;
  }
  return entries[entries.length - 1][1];
}

// ============================================================================
// 1. 线缆参考载流量与截面选择（cable-ampacity）
// ============================================================================

export interface CableAmpacityInput {
  readonly mode: CalcMode;
  readonly phase: PhaseMode;
  readonly currentA: number;
  readonly sizeMm2: number;
  readonly material: ConductorMaterial;
  readonly insulation: InsulationType;
  readonly method: InstallMethod;
  readonly ambientC: number;
  readonly circuits: number;
  readonly showLegacy25C: boolean;
}

export type CableRowStatus =
  | "recommended"
  | "compliant"
  | "overload"
  | "unlisted"
  | "al-prohibited";

export interface CableAmpacityRow {
  readonly sizeMm2: StandardCableSize;
  readonly iTab: number | null;
  readonly iZ: number | null;
  readonly legacy25C: number | null;
  readonly loadPct: number | null;
  readonly status: CableRowStatus;
  readonly statusLabel: string;
  readonly awgApprox: string;
}

export interface CableAmpacityResult {
  readonly valid: boolean;
  readonly k1: number | null;
  readonly k2: number | null;
  readonly combinedFactor: number | null;
  readonly recommended: CableAmpacityRow | null;
  readonly activeRow: CableAmpacityRow | null;
  readonly comparisonRows: readonly CableAmpacityRow[];
  readonly allRows: readonly CableAmpacityRow[];
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

export const CABLE_AMPACITY_PRESETS: readonly PresetItem<CableAmpacityInput>[] = [
  {
    id: "ac-1p5-branch",
    label: "1.5P 挂机空调支路",
    tag: "单相 · 6.8 A · B1",
    note: "1.5 kW 220V 单相穿管支路，验证家用空调最小截面",
    data: {
      mode: "by-current",
      phase: "single",
      currentA: 6.8,
      sizeMm2: 2.5,
      material: "copper",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: false,
    },
  },
  {
    id: "heater-6k5",
    label: "即热电热水器 6.5 kW",
    tag: "单相 · 29.5 A · B1",
    note: "220V 阻性大功率支路，对照 25°C 旧表可直观看到温差",
    data: {
      mode: "by-current",
      phase: "single",
      currentA: 29.5,
      sizeMm2: 4,
      material: "copper",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 1,
      showLegacy25C: true,
    },
  },
  {
    id: "pump-15kw",
    label: "15 kW 三相水泵",
    tag: "三相 · 26.8 A · 2 回路",
    note: "380V 穿管并列 2 回路，自动按 k2=0.80 折减",
    data: {
      mode: "by-current",
      phase: "three",
      currentA: 26.8,
      sizeMm2: 6,
      material: "copper",
      insulation: "pvc",
      method: "B1",
      ambientC: 30,
      circuits: 2,
      showLegacy25C: false,
    },
  },
  {
    id: "shop-45kw-xlpe",
    label: "商铺总配干线 45 kW",
    tag: "三相 · 76 A · XLPE E",
    note: "YJV 90°C 有孔桥架敷设（35°C），触发开关端子耐温提醒",
    data: {
      mode: "by-current",
      phase: "three",
      currentA: 76,
      sizeMm2: 25,
      material: "copper",
      insulation: "xlpe",
      method: "E",
      ambientC: 35,
      circuits: 2,
      showLegacy25C: false,
    },
  },
  {
    id: "al-under-10-ban",
    label: "铝芯 <10 mm² 禁令演示",
    tag: "GB 50054 红线",
    note: "选中 4 mm² 铝芯固定穿管，触发最小截面 10 mm² 强制禁用告警",
    data: {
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
    },
  },
  {
    id: "al-xlpe-unlisted",
    label: "铝芯 XLPE 空表位演示",
    tag: "严禁插值",
    note: "铝芯 XLPE 桥架 E 在 16 mm² 无标准值，显式拒插值提示",
    data: {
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
    },
  },
];

/**
 * 依据 GB/T 16895.6-2014（30°C 空气基准）及 GB 50054-2011 求解参考载流量与最小合规标称截面。
 */
export function solveCableAmpacity(input: CableAmpacityInput): CableAmpacityResult {
  const alerts: ElectricianAlert[] = [];

  const maxTheta = input.insulation === "pvc" ? 70 : 90;
  const ambientValid =
    Number.isFinite(input.ambientC) && input.ambientC >= 0 && input.ambientC < maxTheta;
  const circuitsValid =
    Number.isInteger(input.circuits) && input.circuits >= 1 && input.circuits <= 20;

  const currentPos = parsePositiveNumber(input.currentA);
  const currentNonNeg = parseNonNegativeNumber(input.currentA);
  const currentValid =
    input.mode === "by-current"
      ? currentPos !== null
      : currentNonNeg !== null || Number.isNaN(input.currentA);

  if (!ambientValid) {
    alerts.push({
      id: "invalid-ambient",
      level: "danger",
      title: "环境温度超出适用范围",
      detail: `${input.insulation === "pvc" ? "PVC (70°C)" : "XLPE (90°C)"} 绝缘环境温度须在 0°C 至 ${maxTheta - 1}°C 之间（标准表覆盖 10–60°C）。`,
    });
  }

  if (!circuitsValid) {
    alerts.push({
      id: "invalid-circuits",
      level: "danger",
      title: "并列回路数越界",
      detail: "并列/成束回路数须为 1 至 20 之间的整数。",
    });
  }

  if (input.mode === "by-current" && currentPos === null) {
    alerts.push({
      id: "invalid-current",
      level: "danger",
      title: "计算电流必须大于 0 A",
      detail: "请输入有效的正值计算电流 Ib，以便按修正载流量 Iz ≥ Ib 筛选最小标称截面。",
    });
  } else if (input.mode === "by-size" && currentNonNeg === null && !Number.isNaN(input.currentA)) {
    alerts.push({
      id: "invalid-current",
      level: "danger",
      title: "参考电流不能为负数",
      detail: "若需校核负载率请输入大于 0 A 的电流，或留空仅查询该截面参考载流量。",
    });
  }

  if (!ambientValid || !circuitsValid || !currentValid) {
    return {
      valid: false,
      k1: null,
      k2: null,
      combinedFactor: null,
      recommended: null,
      activeRow: null,
      comparisonRows: [],
      allRows: [],
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const k1 = lookupTempFactor(input.insulation, input.ambientC);
  const k2 = lookupGroupingFactor(input.method, input.circuits);
  const combinedFactor = roundTo(k1 * k2, 3);
  const idx = methodIndex(input.method);
  const table = BASE_AMPACITY_30C[input.material][input.insulation][input.phase];
  const targetCurrent = currentPos ?? 0;

  const rawRows: CableAmpacityRow[] = STANDARD_CABLE_SIZES.map((size) => {
    const iTab = table[size]?.[idx] ?? null;
    const iZ = iTab !== null ? roundTo(iTab * combinedFactor, 1) : null;
    const legacy25C =
      input.material === "copper" && input.insulation === "pvc" && input.method === "B1"
        ? (LEGACY_25C_COPPER_PVC_B1[size]?.[input.phase === "single" ? 0 : 1] ?? null)
        : null;
    const loadPct =
      iZ !== null && iZ > 0 && targetCurrent > 0
        ? Math.round((targetCurrent / iZ) * 100)
        : null;

    let status: CableRowStatus = "compliant";
    let statusLabel = "合规余量";

    if (iTab === null || iZ === null) {
      status = "unlisted";
      statusLabel = "规范未列示";
    } else if (input.material === "aluminum" && size < 10) {
      status = "al-prohibited";
      statusLabel = "铝芯 <10 mm² 禁用";
    } else if (targetCurrent > 0 && targetCurrent > iZ) {
      status = "overload";
      statusLabel = `载流不足 (${loadPct}%)`;
    }

    return {
      sizeMm2: size,
      iTab,
      iZ,
      legacy25C,
      loadPct,
      status,
      statusLabel,
      awgApprox: AWG_APPROX_BY_MM2[size] ?? "—",
    };
  });

  const firstCompliantIdx =
    currentPos !== null
      ? rawRows.findIndex(
          (row) => row.status === "compliant" && row.iZ !== null && row.iZ >= currentPos,
        )
      : -1;

  const allRows: CableAmpacityRow[] = rawRows.map((row, index) =>
    index === firstCompliantIdx
      ? { ...row, status: "recommended", statusLabel: "推荐最小合规" }
      : row,
  );

  const recommended = firstCompliantIdx >= 0 ? allRows[firstCompliantIdx] : null;
  const activeRow =
    input.mode === "by-size"
      ? (allRows.find((r) => r.sizeMm2 === input.sizeMm2) ?? null)
      : recommended;

  let comparisonRows: CableAmpacityRow[];
  if (input.mode === "by-size") {
    const selIdx = Math.max(
      0,
      allRows.findIndex((r) => r.sizeMm2 === input.sizeMm2),
    );
    const start = Math.max(0, Math.min(selIdx - 1, allRows.length - 3));
    comparisonRows = allRows.slice(start, start + 3);
  } else if (firstCompliantIdx >= 0) {
    const start = Math.max(0, Math.min(firstCompliantIdx - 1, allRows.length - 3));
    comparisonRows = allRows.slice(start, start + 3);
  } else {
    comparisonRows = allRows.slice(-3);
  }

  if (activeRow?.status === "unlisted") {
    alerts.push({
      id: "unlisted-cell",
      level: "danger",
      title: "规范未列示该组合（严禁外推插值）",
      detail: `GB/T 16895.6-2014 未在「${input.material === "aluminum" ? "铝芯" : "铜芯"} + ${input.insulation.toUpperCase()} + ${input.phase === "single" ? "2 载流" : "3 载流"} + ${input.method}」下列出 ${activeRow.sizeMm2} mm² 基准值；请改选铜芯、切换敷设方式或调整标称截面。`,
    });
  }

  if (input.material === "aluminum") {
    if (input.mode === "by-size" && input.sizeMm2 < 10) {
      alerts.push({
        id: "al-under-10-error",
        level: "danger",
        title: "违反 GB 50054-2011 固定敷设最小截面规定",
        detail:
          "GB 50054-2011 表 3.2.2 强制规定穿管或槽盒固定敷设铝导体最小标称截面为 10 mm²，严禁选用 10 mm² 以下铝线。",
      });
    } else {
      alerts.push({
        id: "al-min-10-note",
        level: "warn",
        title: "已启用铝芯固定敷设 10 mm² 下限",
        detail:
          "已按 GB 50054-2011 自动跳过 10 mm² 以下铝芯规格；施工须采用铜铝过渡端子防止电化学腐蚀。",
      });
    }
  }

  if (input.mode === "by-current" && !recommended && currentPos !== null) {
    alerts.push({
      id: "exceed-240",
      level: "danger",
      title: `超出单拼 240 mm² 载流上限（Ib = ${currentPos} A）`,
      detail:
        "当前条件已超出 240 mm² 单拼电缆参考载流量，建议改用多拼并联电缆或封闭母线槽方案，并由专业设计核算热稳定。",
    });
  }

  if (input.mode === "by-size" && activeRow && activeRow.status === "overload") {
    alerts.push({
      id: "size-overload",
      level: "danger",
      title: `所选截面载流量不足：Ib (${targetCurrent} A) > Iz (${activeRow.iZ} A)`,
      detail: "当前截面修正后参考载流量低于计算电流，请加大标称截面或改善敷设散热条件。",
    });
  }

  if (input.insulation === "xlpe") {
    alerts.push({
      id: "xlpe-terminal",
      level: "warn",
      title: "XLPE 90°C 须核对开关端子耐温等级",
      detail:
        "90°C 绝缘参考载流量高于 PVC 70°C 约 20%–30%，但若配电箱断路器或设备端子仅按 70°C 考核，须按 70°C 口径降容校核。",
    });
  }

  if (input.circuits >= 4) {
    alerts.push({
      id: "bundle-k2",
      level: "warn",
      title: `多回路成束折减显著（k2 = ${k2}）`,
      detail:
        input.method === "E" && input.circuits > 9
          ? `当前并列 ${input.circuits} 回路，表 B.52.20 水平有孔托盘单层仅列示至 9 回路（k2 = 0.73）；若多层叠放须按 GB 50217 进一步折减。`
          : `当前并列 ${input.circuits} 回路，参考载流量已按表 ${input.method === "E" ? "B.52.20" : "B.52.17"} 折减至 ${(k2 * 100).toFixed(0)}%。`,
    });
  }

  if (
    activeRow &&
    activeRow.iZ !== null &&
    activeRow.status !== "unlisted" &&
    activeRow.status !== "al-prohibited" &&
    activeRow.status !== "overload" &&
    !alerts.some((a) => a.level === "danger")
  ) {
    alerts.push({
      id: "ampacity-ok",
      level: "ok",
      title:
        targetCurrent > 0
          ? `施工估算满足载流要求：Ib (${targetCurrent} A) ≤ Iz (${activeRow.iZ} A)`
          : `查得 30°C 基准参考载流量 Iz = ${activeRow.iZ} A`,
      detail:
        targetCurrent > 0
          ? `当前负载率约 ${activeRow.loadPct ?? 0}%（裕度 ${Math.max(0, 100 - (activeRow.loadPct ?? 0))}%），后续请继续校验断路器配合 In ≤ Iz 与长距离压降。`
          : `基于 GB/T 16895.6-2014 30°C 主表（k1=${k1} × k2=${k2}），未列示任何输入参数之外的压降与短路校核。`,
    });
  }

  return {
    valid: true,
    k1,
    k2,
    combinedFactor,
    recommended,
    activeRow,
    comparisonRows,
    allRows,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 2. 线路电压降计算（voltage-drop）
// ============================================================================

export type VoltageDropMode = "forward" | "reverse";
export type VoltageDropLoadMode = "by-current" | "by-power";
export type ResistivityTempMode = "70C" | "20C";

export interface VoltageDropInput {
  readonly mode: VoltageDropMode;
  readonly phase: PhaseMode;
  readonly voltageV: number;
  readonly material: ConductorMaterial;
  readonly tempMode: ResistivityTempMode;
  readonly loadMode: VoltageDropLoadMode;
  readonly currentA: number;
  readonly powerKw: number;
  readonly powerFactor: number;
  readonly lengthM: number;
  readonly sizeMm2: number;
  readonly maxDropPct: number;
}

export interface VoltageDropResult {
  readonly valid: boolean;
  readonly currentA: number | null;
  readonly powerKw: number | null;
  readonly resistivity: number | null;
  readonly reactancePerKm: number | null;
  readonly reactanceEnabled: boolean;
  readonly selectedSizeMm2: number | null;
  readonly dropVolts: number | null;
  readonly dropPct: number | null;
  readonly terminalVoltageV: number | null;
  readonly loadMomentKwM: number | null;
  readonly loadMomentConstantC: number | null;
  readonly loadMomentDropPct: number | null;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

const RESISTIVITY_BY_TEMP: Readonly<
  Record<ResistivityTempMode, Readonly<Record<ConductorMaterial, number>>>
> = {
  "70C": { copper: 0.0225, aluminum: 0.036 },
  "20C": { copper: 0.0175, aluminum: 0.0282 },
};

const LOAD_MOMENT_C: Readonly<
  Record<PhaseMode, Readonly<Record<ConductorMaterial, number>>>
> = {
  three: { copper: 77, aluminum: 46 },
  single: { copper: 12.8, aluminum: 7.75 },
};

export const VOLTAGE_DROP_PRESETS: readonly PresetItem<VoltageDropInput>[] = [
  {
    id: "lighting-branch-220v",
    label: "照明支线 60 m（达标校验）",
    tag: "单相 220V · 10 mm²",
    note: "单相 20 A 长距离照明支线，核对 ≤ 3% 末端裕度",
    data: {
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
    },
  },
  {
    id: "pump-feeder-380v",
    label: "远距水泵干线 120 m",
    tag: "三相 380V · 50 mm² (含感抗)",
    note: "S ≥ 35 mm² 自动计入 X0 = 0.08 Ω/km 感抗影响",
    data: {
      mode: "forward",
      phase: "three",
      voltageV: 380,
      material: "copper",
      tempMode: "70C",
      loadMode: "by-current",
      currentA: 120,
      powerKw: 67.1,
      powerFactor: 0.85,
      lengthM: 120,
      sizeMm2: 50,
      maxDropPct: 3,
    },
  },
  {
    id: "reverse-45kw-150m",
    label: "45 kW 150 m 反算最小截面",
    tag: "目标压降 ≤ 3%",
    note: "按有功功率与供电距离反选满足 3% 上限的最小标称截面",
    data: {
      mode: "reverse",
      phase: "three",
      voltageV: 380,
      material: "copper",
      tempMode: "70C",
      loadMode: "by-power",
      currentA: 76,
      powerKw: 45,
      powerFactor: 0.9,
      lengthM: 150,
      sizeMm2: 50,
      maxDropPct: 3,
    },
  },
  {
    id: "over-5pct-demo",
    label: "压降 > 5% 超限红线演示",
    tag: "GB 50052 告警",
    note: "2.5 mm² 铜线长距离 25 A 负荷触发 > 5% 严重压降告警",
    data: {
      mode: "forward",
      phase: "single",
      voltageV: 220,
      material: "copper",
      tempMode: "70C",
      loadMode: "by-current",
      currentA: 25,
      powerKw: 5.5,
      powerFactor: 0.95,
      lengthM: 50,
      sizeMm2: 2.5,
      maxDropPct: 5,
    },
  },
];

function computeDropForSize(params: {
  phase: PhaseMode;
  voltageV: number;
  currentA: number;
  lengthM: number;
  sizeMm2: number;
  resistivity: number;
  powerFactor: number;
}): {
  reactancePerKm: number;
  reactanceEnabled: boolean;
  dropVolts: number;
  dropPct: number;
} {
  const reactanceEnabled = params.sizeMm2 >= 35;
  const reactancePerKm = reactanceEnabled ? 0.08 : 0;
  const sinPhi = Math.sqrt(Math.max(0, 1 - params.powerFactor * params.powerFactor));
  const phaseFactor = params.phase === "three" ? SQRT3 : 2;
  const impedancePerM =
    (params.resistivity / params.sizeMm2) * params.powerFactor +
    (reactancePerKm / 1000) * sinPhi;
  const dropVolts = phaseFactor * params.currentA * params.lengthM * impedancePerM;
  const dropPct = (dropVolts / params.voltageV) * 100;
  return { reactancePerKm, reactanceEnabled, dropVolts, dropPct };
}

/**
 * 求解单相/三相低压线路电压降（含 70°C/20°C 电阻率、S≥35 mm² 感抗与负荷矩常数 C 对照）。
 */
export function solveVoltageDrop(input: VoltageDropInput): VoltageDropResult {
  const alerts: ElectricianAlert[] = [];

  const voltage = parsePositiveNumber(input.voltageV);
  const length = parsePositiveNumber(input.lengthM);
  const pf = parsePowerFactor(input.powerFactor);
  const loadPrimary =
    input.loadMode === "by-current"
      ? parsePositiveNumber(input.currentA)
      : parsePositiveNumber(input.powerKw);
  const forwardSize =
    input.mode === "forward" ? parsePositiveNumber(input.sizeMm2) : 1;
  const maxDropPct =
    input.mode === "reverse" ? parsePositiveNumber(input.maxDropPct) : 3;

  if (voltage === null) {
    alerts.push({
      id: "invalid-voltage",
      level: "danger",
      title: "系统电压无效",
      detail: "请输入大于 0 V 的系统标称电压（常规单相 220 V / 三相 380 V）。",
    });
  }
  if (length === null) {
    alerts.push({
      id: "invalid-length",
      level: "danger",
      title: "供电距离必须大于 0 m",
      detail: "请输入电源点至用电设备的单程线路长度 L（m）。",
    });
  }
  if (pf === null) {
    alerts.push({
      id: "invalid-pf",
      level: "danger",
      title: "功率因数越界",
      detail: "功率因数 cosφ 必须在 (0, 1] 区间内（纯阻性取 1.0，动力常用 0.80–0.90）。",
    });
  }
  if (loadPrimary === null) {
    alerts.push({
      id: "invalid-load",
      level: "danger",
      title: input.loadMode === "by-current" ? "计算电流必须大于 0 A" : "有功功率必须大于 0 kW",
      detail: "请输入有效的正值负荷参数以核算线路压降。",
    });
  }
  if (input.mode === "forward" && forwardSize === null) {
    alerts.push({
      id: "invalid-size",
      level: "danger",
      title: "标称截面必须大于 0 mm²",
      detail: "请选择标准导体标称截面。",
    });
  }
  if (input.mode === "reverse" && (maxDropPct === null || maxDropPct >= 100)) {
    alerts.push({
      id: "invalid-max-drop",
      level: "danger",
      title: "允许压降限值无效",
      detail: "允许压降百分比 ΔUmax% 须位于 (0, 100) 区间（通常取 3% 或 5%）。",
    });
  }

  if (
    voltage === null ||
    length === null ||
    pf === null ||
    loadPrimary === null ||
    forwardSize === null ||
    maxDropPct === null ||
    (input.mode === "reverse" && maxDropPct >= 100)
  ) {
    return {
      valid: false,
      currentA: null,
      powerKw: null,
      resistivity: null,
      reactancePerKm: null,
      reactanceEnabled: false,
      selectedSizeMm2: null,
      dropVolts: null,
      dropPct: null,
      terminalVoltageV: null,
      loadMomentKwM: null,
      loadMomentConstantC: null,
      loadMomentDropPct: null,
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const phaseScale = input.phase === "three" ? SQRT3 : 1;
  const currentA =
    input.loadMode === "by-current"
      ? loadPrimary
      : (loadPrimary * 1000) / (phaseScale * voltage * pf);
  const powerKw =
    input.loadMode === "by-power"
      ? loadPrimary
      : (phaseScale * voltage * loadPrimary * pf) / 1000;

  const resistivity = RESISTIVITY_BY_TEMP[input.tempMode][input.material];

  let selectedSize: number | null = null;
  if (input.mode === "forward") {
    selectedSize = forwardSize;
  } else {
    for (const size of STANDARD_CABLE_SIZES) {
      if (input.material === "aluminum" && size < 10) continue;
      const trial = computeDropForSize({
        phase: input.phase,
        voltageV: voltage,
        currentA,
        lengthM: length,
        sizeMm2: size,
        resistivity,
        powerFactor: pf,
      });
      if (trial.dropPct <= maxDropPct) {
        selectedSize = size;
        break;
      }
    }
  }

  if (input.material === "aluminum") {
    if (input.mode === "forward" && input.sizeMm2 < 10) {
      alerts.push({
        id: "al-under-10-error",
        level: "danger",
        title: "违反 GB 50054-2011 铝芯最小截面规定",
        detail: "表 3.2.2 规定固定敷设铝导体最小标称截面为 10 mm²，严禁采用 10 mm² 以下铝线。",
      });
    } else if (input.mode === "reverse") {
      alerts.push({
        id: "al-min-10-note",
        level: "warn",
        title: "已启用铝芯固定敷设 10 mm² 下限",
        detail: "反算已按 GB 50054-2011 自动跳过 10 mm² 以下铝芯规格。",
      });
    }
  }

  if (selectedSize === null) {
    alerts.push({
      id: "drop-exceed-240",
      level: "danger",
      title: `240 mm² 单拼仍无法满足 ≤ ${formatElectricianNumber(maxDropPct, 2)}% 压降要求`,
      detail:
        "建议采用多拼并联电缆、缩短供电半径、提高配电电压等级或移近变压器/配电间位置。",
    });
    return {
      valid: true,
      currentA,
      powerKw,
      resistivity,
      reactancePerKm: 0.08,
      reactanceEnabled: true,
      selectedSizeMm2: null,
      dropVolts: null,
      dropPct: null,
      terminalVoltageV: null,
      loadMomentKwM: powerKw * length,
      loadMomentConstantC: LOAD_MOMENT_C[input.phase][input.material],
      loadMomentDropPct: null,
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const calc = computeDropForSize({
    phase: input.phase,
    voltageV: voltage,
    currentA,
    lengthM: length,
    sizeMm2: selectedSize,
    resistivity,
    powerFactor: pf,
  });
  const terminalVoltageV = voltage - calc.dropVolts;
  const loadMomentKwM = powerKw * length;
  const nominalV = input.phase === "three" ? 380 : 220;
  const loadMomentConstantC = LOAD_MOMENT_C[input.phase][input.material];
  // 负荷矩常数 C 针对标准 220V/380V 电压；若用户使用自定义电压，按 (U / Unom)² 折算保持一致物理量纲
  const effectiveC = loadMomentConstantC * (voltage / nominalV) ** 2;
  const loadMomentDropPct = loadMomentKwM / (effectiveC * selectedSize);

  if (calc.dropPct > 5) {
    alerts.push({
      id: "drop-over-5",
      level: "danger",
      title: `压降超限告警：${formatElectricianNumber(calc.dropPct, 2)}% > 5%（GB 50052 红线）`,
      detail:
        "已超出 GB 50052-2009 第 5.0.4 条及 GB 51348-2019 用电设备端子 ±5% 电压偏差允许值；请增大标称截面或缩短供电距离。",
    });
  } else if (calc.dropPct > 3) {
    alerts.push({
      id: "drop-warn-3-5",
      level: "warn",
      title: `支线裕度提醒：压降 ${formatElectricianNumber(calc.dropPct, 2)}%（介于 3%–5%）`,
      detail:
        "虽未超过全系统 5% 端子偏差限值，但已超出照明/末端支线工程推荐 ≤ 3% 裕度，须合并复核上级干线及变压器压降。",
    });
  } else {
    alerts.push({
      id: "drop-ok",
      level: "ok",
      title: `压降校核达标：${formatElectricianNumber(calc.dropPct, 2)}% ≤ 3%`,
      detail: `末端电压约 ${formatElectricianNumber(terminalVoltageV, 1)} V，满足末端支线 ≤ 3% 工程裕度与 GB 50052-2009 要求（尚须独立校核载流量与短路热稳定）。`,
    });
  }

  return {
    valid: true,
    currentA,
    powerKw,
    resistivity,
    reactancePerKm: calc.reactancePerKm,
    reactanceEnabled: calc.reactanceEnabled,
    selectedSizeMm2: selectedSize,
    dropVolts: calc.dropVolts,
    dropPct: calc.dropPct,
    terminalVoltageV,
    loadMomentKwM,
    loadMomentConstantC,
    loadMomentDropPct,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 3. 穿管与桥架填充率（conduit-tray-fill）
// ============================================================================

export type RacewayKind = "conduit" | "tray";
export type ConduitMaterial = "pvc" | "steel";
export type TrayService = "power" | "control";

export interface ConduitSpec {
  readonly id: string;
  readonly label: string;
  readonly innerDiameterMm: number;
}

export interface TraySpec {
  readonly id: string;
  readonly label: string;
  readonly widthMm: number;
  readonly heightMm: number;
}

export interface CableOdSpec {
  readonly id: string;
  readonly label: string;
  readonly category: "single-wire" | "power-cable" | "control-cable";
  readonly outerDiameterMm: number;
  readonly isSingleCore: boolean;
  readonly liveConductors: number;
}

export interface CableFillRowInput {
  readonly id: string;
  readonly specId: string;
  readonly quantity: number;
  readonly customOdMm: number | null;
  readonly isPeOnly?: boolean;
  readonly isSingleCoreOverride?: boolean;
}

export interface ConduitTrayFillInput {
  readonly racewayKind: RacewayKind;
  readonly conduitMaterial: ConduitMaterial;
  readonly conduitId: string;
  readonly trayService: TrayService;
  readonly trayId: string;
  readonly isAcCircuit: boolean;
  readonly rows: readonly CableFillRowInput[];
}

export interface ResolvedCableFillRow {
  readonly id: string;
  readonly label: string;
  readonly effectiveOdMm: number;
  readonly unitAreaMm2: number;
  readonly subtotalAreaMm2: number;
  readonly quantity: number;
  readonly isOverridden: boolean;
  readonly isSingleCore: boolean;
  readonly isPeOnly: boolean;
}

export interface ConduitTrayFillResult {
  readonly valid: boolean;
  readonly maxFillPct: number;
  readonly racewayAreaMm2: number | null;
  readonly totalCableAreaMm2: number | null;
  readonly fillPct: number | null;
  readonly totalCableCount: number;
  readonly totalLiveConductors: number;
  readonly recommendedRacewayId: string | null;
  readonly recommendedRacewayLabel: string | null;
  readonly resolvedRows: readonly ResolvedCableFillRow[];
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

export const CONDUIT_SPECS: readonly ConduitSpec[] = [
  { id: "dn16", label: "DN16 (Φ16 · 参考内径 13.0 mm)", innerDiameterMm: 13.0 },
  { id: "dn20", label: "DN20 (Φ20 · 参考内径 16.8 mm)", innerDiameterMm: 16.8 },
  { id: "dn25", label: "DN25 (Φ25 · 参考内径 21.6 mm)", innerDiameterMm: 21.6 },
  { id: "dn32", label: "DN32 (Φ32 · 参考内径 28.2 mm)", innerDiameterMm: 28.2 },
  { id: "dn40", label: "DN40 (Φ40 · 参考内径 35.6 mm)", innerDiameterMm: 35.6 },
  { id: "dn50", label: "DN50 (Φ50 · 参考内径 45.2 mm)", innerDiameterMm: 45.2 },
  { id: "dn65", label: "DN65 (Φ63/65 · 参考内径 57.0 mm)", innerDiameterMm: 57.0 },
  { id: "dn80", label: "DN80 (Φ75/80 · 参考内径 69.0 mm)", innerDiameterMm: 69.0 },
  { id: "dn100", label: "DN100 (Φ100 · 参考内径 93.0 mm)", innerDiameterMm: 93.0 },
];

export const TRAY_SPECS: readonly TraySpec[] = [
  { id: "100x50", label: "100 × 50 mm", widthMm: 100, heightMm: 50 },
  { id: "100x75", label: "100 × 75 mm", widthMm: 100, heightMm: 75 },
  { id: "150x75", label: "150 × 75 mm", widthMm: 150, heightMm: 75 },
  { id: "150x100", label: "150 × 100 mm", widthMm: 150, heightMm: 100 },
  { id: "200x100", label: "200 × 100 mm", widthMm: 200, heightMm: 100 },
  { id: "300x100", label: "300 × 100 mm", widthMm: 300, heightMm: 100 },
  { id: "300x150", label: "300 × 150 mm", widthMm: 300, heightMm: 150 },
  { id: "400x100", label: "400 × 100 mm", widthMm: 400, heightMm: 100 },
  { id: "400x150", label: "400 × 150 mm", widthMm: 400, heightMm: 150 },
  { id: "500x150", label: "500 × 150 mm", widthMm: 500, heightMm: 150 },
  { id: "600x150", label: "600 × 150 mm", widthMm: 600, heightMm: 150 },
  { id: "800x200", label: "800 × 200 mm", widthMm: 800, heightMm: 200 },
];

export const CABLE_OD_CATALOG: readonly CableOdSpec[] = [
  { id: "bv-1.5", label: "BV 1.5 mm² 单芯线", category: "single-wire", outerDiameterMm: 3.0, isSingleCore: true, liveConductors: 1 },
  { id: "bv-2.5", label: "BV 2.5 mm² 单芯线", category: "single-wire", outerDiameterMm: 3.6, isSingleCore: true, liveConductors: 1 },
  { id: "bv-4", label: "BV 4 mm² 单芯线", category: "single-wire", outerDiameterMm: 4.2, isSingleCore: true, liveConductors: 1 },
  { id: "bv-6", label: "BV 6 mm² 单芯线", category: "single-wire", outerDiameterMm: 4.8, isSingleCore: true, liveConductors: 1 },
  { id: "bv-10", label: "BV 10 mm² 单芯线", category: "single-wire", outerDiameterMm: 6.4, isSingleCore: true, liveConductors: 1 },
  { id: "bv-16", label: "BV 16 mm² 单芯线", category: "single-wire", outerDiameterMm: 7.6, isSingleCore: true, liveConductors: 1 },
  { id: "bv-25", label: "BV 25 mm² 单芯线", category: "single-wire", outerDiameterMm: 9.4, isSingleCore: true, liveConductors: 1 },
  { id: "yjv-3x2.5", label: "YJV 3×2.5 mm² 电力电缆", category: "power-cable", outerDiameterMm: 10.5, isSingleCore: false, liveConductors: 2 },
  { id: "yjv-3x4", label: "YJV 3×4 mm² 电力电缆", category: "power-cable", outerDiameterMm: 11.8, isSingleCore: false, liveConductors: 3 },
  { id: "yjv-4x10", label: "YJV 4×10 mm² 电力电缆", category: "power-cable", outerDiameterMm: 16.2, isSingleCore: false, liveConductors: 3 },
  { id: "yjv-4x16", label: "YJV 4×16 mm² 电力电缆", category: "power-cable", outerDiameterMm: 18.8, isSingleCore: false, liveConductors: 3 },
  { id: "yjv-4x25", label: "YJV 4×25 mm² 电力电缆", category: "power-cable", outerDiameterMm: 22.8, isSingleCore: false, liveConductors: 3 },
  { id: "yjv-4x35", label: "YJV 4×35 mm² 电力电缆", category: "power-cable", outerDiameterMm: 25.6, isSingleCore: false, liveConductors: 3 },
  { id: "yjv-4x50", label: "YJV 4×50 mm² 电力电缆", category: "power-cable", outerDiameterMm: 29.2, isSingleCore: false, liveConductors: 3 },
  { id: "yjv-5x6", label: "YJV 5×6 mm² 五芯电缆", category: "power-cable", outerDiameterMm: 15.2, isSingleCore: false, liveConductors: 3 },
  { id: "yjv-5x10", label: "YJV 5×10 mm² 五芯电缆", category: "power-cable", outerDiameterMm: 18.2, isSingleCore: false, liveConductors: 3 },
  { id: "yjv-5x16", label: "YJV 5×16 mm² 五芯电缆", category: "power-cable", outerDiameterMm: 21.2, isSingleCore: false, liveConductors: 3 },
  { id: "kvv-4x1.5", label: "KVV 4×1.5 mm² 控制电缆", category: "control-cable", outerDiameterMm: 9.5, isSingleCore: false, liveConductors: 0 },
  { id: "kvv-7x1.5", label: "KVV 7×1.5 mm² 控制电缆", category: "control-cable", outerDiameterMm: 11.5, isSingleCore: false, liveConductors: 0 },
  { id: "kvv-10x1.5", label: "KVV 10×1.5 mm² 控制电缆", category: "control-cable", outerDiameterMm: 14.0, isSingleCore: false, liveConductors: 0 },
];

export const CONDUIT_TRAY_PRESETS: readonly PresetItem<ConduitTrayFillInput>[] = [
  {
    id: "socket-dn20",
    label: "家装插座 DN20 穿 3 线",
    tag: "PVC 管 · 3 × BV 2.5",
    note: "L + N 2 根载流线 + 1 根 PE 线（不计载流线数）穿 DN20 管",
    data: {
      racewayKind: "conduit",
      conduitMaterial: "pvc",
      conduitId: "dn20",
      trayService: "power",
      trayId: "150x100",
      isAcCircuit: true,
      rows: [
        { id: "p1", specId: "bv-2.5", quantity: 2, customOdMm: null, isPeOnly: false },
        { id: "p2", specId: "bv-2.5", quantity: 1, customOdMm: null, isPeOnly: true },
      ],
    },
  },
  {
    id: "multi-circuit-dn25",
    label: "同管混装 6 根载流线",
    tag: "成束折减提醒",
    note: "DN25 穿入 2 路照明 + 1 路插座，载流线 ≥ 4 根触发成束折减提醒",
    data: {
      racewayKind: "conduit",
      conduitMaterial: "pvc",
      conduitId: "dn25",
      trayService: "power",
      trayId: "150x100",
      isAcCircuit: true,
      rows: [
        { id: "m1", specId: "bv-2.5", quantity: 4, customOdMm: null, isPeOnly: false },
        { id: "m2", specId: "bv-4", quantity: 2, customOdMm: null, isPeOnly: false },
        { id: "m3", specId: "bv-2.5", quantity: 1, customOdMm: null, isPeOnly: true },
      ],
    },
  },
  {
    id: "steel-single-ac-danger",
    label: "钢管单根交流线禁忌",
    tag: "涡流发热强告警",
    note: "封闭钢管内仅穿 1 根单芯交流导线，触发 GB 50054 防涡流发热红线",
    data: {
      racewayKind: "conduit",
      conduitMaterial: "steel",
      conduitId: "dn25",
      trayService: "power",
      trayId: "150x100",
      isAcCircuit: true,
      rows: [
        { id: "s1", specId: "bv-16", quantity: 1, customOdMm: null, isPeOnly: false },
      ],
    },
  },
  {
    id: "power-tray-200",
    label: "动力电缆桥架 200×100",
    tag: "桥架 · 40% 上限",
    note: "多根 YJV 动力电缆混敷校核电力桥架 40% 填充率",
    data: {
      racewayKind: "tray",
      conduitMaterial: "pvc",
      conduitId: "dn25",
      trayService: "power",
      trayId: "200x100",
      isAcCircuit: true,
      rows: [
        { id: "t1", specId: "yjv-4x25", quantity: 4, customOdMm: null },
        { id: "t2", specId: "yjv-5x10", quantity: 6, customOdMm: null },
      ],
    },
  },
  {
    id: "control-tray-150",
    label: "控制电缆桥架 150×75",
    tag: "控制 · 50% 上限",
    note: "多根 KVV 控制电缆敷设，适用 50% 桥架填充率上限",
    data: {
      racewayKind: "tray",
      conduitMaterial: "pvc",
      conduitId: "dn25",
      trayService: "control",
      trayId: "150x75",
      isAcCircuit: true,
      rows: [
        { id: "c1", specId: "kvv-7x1.5", quantity: 18, customOdMm: null },
        { id: "c2", specId: "kvv-10x1.5", quantity: 10, customOdMm: null },
      ],
    },
  },
];

function circleArea(diameterMm: number): number {
  const radius = diameterMm / 2;
  return Math.PI * radius * radius;
}

/**
 * 求解电线导管（40%）与电缆桥架（电力 40% / 控制 50%）截面填充率、最小推荐规格及敷设红线告警。
 */
export function solveConduitTrayFill(input: ConduitTrayFillInput): ConduitTrayFillResult {
  const alerts: ElectricianAlert[] = [];
  const maxFillPct =
    input.racewayKind === "conduit"
      ? 40
      : input.trayService === "control"
        ? 50
        : 40;

  const selectedConduit =
    input.racewayKind === "conduit"
      ? CONDUIT_SPECS.find((c) => c.id === input.conduitId)
      : undefined;
  const selectedTray =
    input.racewayKind === "tray"
      ? TRAY_SPECS.find((t) => t.id === input.trayId)
      : undefined;

  if (input.racewayKind === "conduit" && !selectedConduit) {
    alerts.push({
      id: "invalid-conduit",
      level: "danger",
      title: "无效的导管规格",
      detail: "请选择有效的电工导管公称直径规格。",
    });
  }
  if (input.racewayKind === "tray" && !selectedTray) {
    alerts.push({
      id: "invalid-tray",
      level: "danger",
      title: "无效的桥架规格",
      detail: "请选择有效的电缆桥架宽×高规格。",
    });
  }
  if (input.rows.length === 0) {
    alerts.push({
      id: "empty-cable-rows",
      level: "danger",
      title: "请至少添加一行线缆",
      detail: "需要录入至少 1 根导线或电缆以计算管内/桥架截面积填充率。",
    });
  }

  const resolvedRows: ResolvedCableFillRow[] = [];
  let rowInvalid = false;
  let totalCableCount = 0;
  let totalLiveConductors = 0;
  let totalCableAreaMm2 = 0;
  let maxCableOdMm = 0;

  for (const row of input.rows) {
    const spec = CABLE_OD_CATALOG.find((item) => item.id === row.specId);
    const qtyValid = Number.isInteger(row.quantity) && row.quantity >= 1;
    const customValid =
      row.customOdMm === null ? null : parsePositiveNumber(row.customOdMm);

    if (!qtyValid) {
      rowInvalid = true;
      alerts.push({
        id: `invalid-qty-${row.id}`,
        level: "danger",
        title: "线缆根数必须为正整数",
        detail: "请检查各线缆行的敷设根数，须为 ≥ 1 的整数。",
      });
      continue;
    }

    if (row.customOdMm !== null && customValid === null) {
      rowInvalid = true;
      alerts.push({
        id: `invalid-od-${row.id}`,
        level: "danger",
        title: "实测外径必须大于 0 mm",
        detail: "手动覆写厂家实测外径时须填入大于 0 的数值，或清空恢复参考外径。",
      });
      continue;
    }

    const effectiveOdMm = customValid ?? spec?.outerDiameterMm ?? null;
    if (effectiveOdMm === null) {
      rowInvalid = true;
      alerts.push({
        id: `missing-od-${row.id}`,
        level: "danger",
        title: "自定义线缆缺少外径参数",
        detail: "自定义规格必须输入厂家实测外径（mm）。",
      });
      continue;
    }

    const isSingleCore = row.isSingleCoreOverride ?? spec?.isSingleCore ?? true;
    const isPeOnly = Boolean(row.isPeOnly);
    const livePerUnit = isPeOnly ? 0 : (spec?.liveConductors ?? (isSingleCore ? 1 : 3));

    const unitAreaMm2 = circleArea(effectiveOdMm);
    const subtotalAreaMm2 = unitAreaMm2 * row.quantity;

    totalCableCount += row.quantity;
    totalLiveConductors += livePerUnit * row.quantity;
    totalCableAreaMm2 += subtotalAreaMm2;
    maxCableOdMm = Math.max(maxCableOdMm, effectiveOdMm);

    resolvedRows.push({
      id: row.id,
      label: spec?.label ?? "自定义线缆",
      effectiveOdMm,
      unitAreaMm2,
      subtotalAreaMm2,
      quantity: row.quantity,
      isOverridden: customValid !== null,
      isSingleCore,
      isPeOnly,
    });
  }

  const racewayAreaMm2 =
    input.racewayKind === "conduit"
      ? selectedConduit
        ? circleArea(selectedConduit.innerDiameterMm)
        : null
      : selectedTray
        ? selectedTray.widthMm * selectedTray.heightMm
        : null;

  if (racewayAreaMm2 === null || input.rows.length === 0 || rowInvalid) {
    return {
      valid: false,
      maxFillPct,
      racewayAreaMm2,
      totalCableAreaMm2: resolvedRows.length > 0 ? totalCableAreaMm2 : null,
      fillPct: null,
      totalCableCount,
      totalLiveConductors,
      recommendedRacewayId: null,
      recommendedRacewayLabel: null,
      resolvedRows,
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const fillPct = (totalCableAreaMm2 / racewayAreaMm2) * 100;

  let recommendedRacewayId: string | null = null;
  let recommendedRacewayLabel: string | null = null;
  if (input.racewayKind === "conduit") {
    for (const conduit of CONDUIT_SPECS) {
      const area = circleArea(conduit.innerDiameterMm);
      if (
        (totalCableAreaMm2 / area) * 100 <= maxFillPct &&
        maxCableOdMm < conduit.innerDiameterMm
      ) {
        recommendedRacewayId = conduit.id;
        recommendedRacewayLabel = conduit.label;
        break;
      }
    }
  } else {
    for (const tray of TRAY_SPECS) {
      const area = tray.widthMm * tray.heightMm;
      if (
        (totalCableAreaMm2 / area) * 100 <= maxFillPct &&
        maxCableOdMm <= tray.heightMm &&
        maxCableOdMm <= tray.widthMm
      ) {
        recommendedRacewayId = tray.id;
        recommendedRacewayLabel = tray.label;
        break;
      }
    }
  }

  // 封闭钢管穿单根交流导线防涡流发热强制红线
  const isSingleCoreAcAloneInSteel =
    input.racewayKind === "conduit" &&
    input.conduitMaterial === "steel" &&
    input.isAcCircuit &&
    totalCableCount === 1 &&
    resolvedRows.length === 1 &&
    resolvedRows[0].isSingleCore &&
    !resolvedRows[0].isPeOnly;

  if (isSingleCoreAcAloneInSteel) {
    alerts.push({
      id: "steel-single-ac-eddy",
      level: "danger",
      title: "严禁单根交流导线单独穿封闭钢管（涡流发热红线）",
      detail:
        "交流单芯相线或零线单独穿入闭合钢管/铁磁导管时，交变磁通将在管壁感应强烈涡流导致剧烈发热与压降；依据 GB 50054-2011 / GB 50303-2015，同一交流回路的全部相线与中性线必须同穿一根钢管，或改用 PVC 绝缘导管。",
    });
  }

  // 填充率三级告警
  if (fillPct > maxFillPct) {
    alerts.push({
      id: "fill-over-limit",
      level: "danger",
      title: `填充率超限：${formatElectricianNumber(fillPct, 1)}% > ${maxFillPct}% 上限`,
      detail: recommendedRacewayLabel
        ? `已超过${input.racewayKind === "conduit" ? "导管 40%" : `桥架 ${maxFillPct}%`}允许填充上限，穿线阻力与散热恶化；建议升级至「${recommendedRacewayLabel}」或分管敷设。`
        : "已超出本工具列示的最大规格，建议拆分多管或选用更大截面桥架。",
    });
  } else if (fillPct > maxFillPct * 0.85) {
    alerts.push({
      id: "fill-near-limit",
      level: "warn",
      title: `填充率接近上限：${formatElectricianNumber(fillPct, 1)}%（上限 ${maxFillPct}%）`,
      detail:
        "长距离多弯头穿管或不同厂家外径偏厚时余量偏紧，建议优先预留一档管径/桥架规格。",
    });
  } else {
    alerts.push({
      id: "fill-ok",
      level: "ok",
      title: `填充率合规：${formatElectricianNumber(fillPct, 1)}% ≤ ${maxFillPct}%`,
      detail: `当前总占面积 ${formatElectricianNumber(totalCableAreaMm2, 1)} mm² / 管槽截面积 ${formatElectricianNumber(racewayAreaMm2, 1)} mm²，施工穿放余量充足。`,
    });
  }

  // 导管内载流线 >= 4 根成束折减提醒
  if (input.racewayKind === "conduit" && totalLiveConductors >= 4) {
    alerts.push({
      id: "conduit-bundling-derate",
      level: "warn",
      title: `导管内载流导线 ${totalLiveConductors} 根（≥ 4 根），须计入成束折减`,
      detail:
        "GB/T 16895.6-2014 表 B.52.17 规定同管敷设多回路载流导体须乘以成束校正系数 k2（如 2 回路 4 根约 0.80，3 回路 6 根约 0.70），请联动「线缆参考载流量」校核散热。",
    });
  }

  return {
    valid: true,
    maxFillPct,
    racewayAreaMm2,
    totalCableAreaMm2,
    fillPct,
    totalCableCount,
    totalLiveConductors,
    recommendedRacewayId,
    recommendedRacewayLabel,
    resolvedRows,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}
