import {
  formatElectricianNumber,
  overallAlertSeverity,
  parsePositiveNumber,
  parsePowerFactor,
  roundTo,
  type AlertLevel,
  type ElectricianAlert,
  type PresetItem,
} from "./common";

// ============================================================================
// 1. 室内照明照度与 LPD 估算（lighting-illuminance）
// ============================================================================

export type LightingBuildingType = "residential" | "office" | "industrial";
export type LpdRuleType = "residential-whole-unit" | "mandatory" | "reference";

export interface LightingInput {
  readonly presetId: string;
  readonly lengthM: number;
  readonly widthM: number;
  readonly mountingHeightM: number;
  readonly workPlaneHeightM: number;
  readonly targetIlluminanceLx: number;
  readonly utilizationFactor: number;
  readonly maintenanceFactor: number;
  readonly fixturePowerW: number;
  readonly efficacyLmPerW: number;
  readonly fixtureCountOverride: number | null;
}

export interface LightingPresetMeta {
  readonly buildingType: LightingBuildingType;
  readonly buildingLabel: string;
  readonly roomName: string;
  readonly raMin: number;
  readonly ugrNote: string;
  readonly lpdLimitWPerM2: number;
  readonly lpdRuleType: LpdRuleType;
  readonly tightLpdRefWPerM2?: number;
  readonly requiresFlickerNotice: boolean;
  readonly dampIpRequirement?: string;
  readonly specialNote?: string;
  readonly input: LightingInput;
}

export interface LightingResult {
  readonly valid: boolean;
  readonly areaM2: number | null;
  readonly effectiveHeightM: number | null;
  readonly roomIndexRi: number | null;
  readonly totalFluxLm: number | null;
  readonly fixtureFluxLm: number | null;
  readonly recommendedCount: number | null;
  readonly appliedCount: number | null;
  readonly actualIlluminanceLx: number | null;
  readonly deviationPct: number | null;
  readonly totalPowerW: number | null;
  readonly actualLpdWPerM2: number | null;
  readonly lpdRelaxedByRi: boolean;
  readonly effectiveLpdLimitWPerM2: number | null;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

export const LIGHTING_PRESETS: readonly PresetItem<LightingPresetMeta>[] = [
  // ---- 居住建筑（7 类，GB/T 50034-2024 表 5.2.1 & GB 55015-2021 表 3.3.7-1）----
  {
    id: "res-living",
    label: "起居室（客厅）",
    tag: "住宅 · 100 lx",
    note: "一般活动 100 lx（书写阅读混合照明 300 lx），K=0.8，每户综合 LPD ≤ 5.0 W/m²",
    data: {
      buildingType: "residential",
      buildingLabel: "居住建筑",
      roomName: "起居室（客厅）",
      raMin: 80,
      ugrNote: "0.75 m 水平面；书写阅读混合照明宜 300 lx",
      lpdLimitWPerM2: 5.0,
      lpdRuleType: "residential-whole-unit",
      requiresFlickerNotice: true,
      specialNote: "一般活动取 100 lx；若兼作书写阅读区域，需配合台灯/落地灯达到 300 lx 混合照度。",
      input: {
        presetId: "res-living",
        lengthM: 6,
        widthM: 4,
        mountingHeightM: 2.8,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 100,
        utilizationFactor: 0.65,
        maintenanceFactor: 0.8,
        fixturePowerW: 12,
        efficacyLmPerW: 100,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "res-bedroom",
    label: "卧室",
    tag: "住宅 · 75 lx",
    note: "一般活动 75 lx（床头阅读混合照明 200 lx），K=0.8，SVM ≤ 1.3",
    data: {
      buildingType: "residential",
      buildingLabel: "居住建筑",
      roomName: "卧室",
      raMin: 80,
      ugrNote: "0.75 m 水平面；床头阅读混合照明 200 lx",
      lpdLimitWPerM2: 5.0,
      lpdRuleType: "residential-whole-unit",
      requiresFlickerNotice: true,
      input: {
        presetId: "res-bedroom",
        lengthM: 4.5,
        widthM: 3.6,
        mountingHeightM: 2.8,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 75,
        utilizationFactor: 0.65,
        maintenanceFactor: 0.8,
        fixturePowerW: 12,
        efficacyLmPerW: 100,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "res-dining",
    label: "餐厅",
    tag: "住宅 · 150 lx",
    note: "0.75 m 餐桌面 150 lx，Ra ≥ 80，K=0.8",
    data: {
      buildingType: "residential",
      buildingLabel: "居住建筑",
      roomName: "餐厅",
      raMin: 80,
      ugrNote: "0.75 m 餐桌面，建议显色指数 Ra ≥ 80（高显色更佳）",
      lpdLimitWPerM2: 5.0,
      lpdRuleType: "residential-whole-unit",
      requiresFlickerNotice: true,
      input: {
        presetId: "res-dining",
        lengthM: 4,
        widthM: 3.5,
        mountingHeightM: 2.8,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 150,
        utilizationFactor: 0.65,
        maintenanceFactor: 0.8,
        fixturePowerW: 14,
        efficacyLmPerW: 100,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "res-study",
    label: "书房",
    tag: "住宅 · 300 lx",
    note: "0.75 m 水平面 300 lx（精细读写可按 500 lx），K=0.8",
    data: {
      buildingType: "residential",
      buildingLabel: "居住建筑",
      roomName: "书房",
      raMin: 80,
      ugrNote: "0.75 m 水平面 300 lx，建议配防眩光读写台灯",
      lpdLimitWPerM2: 5.0,
      lpdRuleType: "residential-whole-unit",
      requiresFlickerNotice: true,
      input: {
        presetId: "res-study",
        lengthM: 4,
        widthM: 3.5,
        mountingHeightM: 2.8,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 300,
        utilizationFactor: 0.65,
        maintenanceFactor: 0.8,
        fixturePowerW: 14,
        efficacyLmPerW: 125,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "res-kitchen",
    label: "厨房",
    tag: "住宅 · 100 lx · K=0.6",
    note: "一般 100 lx（操作台 300 lx），油烟污染维护系数取 0.6，需防油烟与 IP 防护",
    data: {
      buildingType: "residential",
      buildingLabel: "居住建筑",
      roomName: "厨房",
      raMin: 80,
      ugrNote: "一般活动 100 lx；操作台面需局部补光达 300 lx",
      lpdLimitWPerM2: 5.0,
      lpdRuleType: "residential-whole-unit",
      requiresFlickerNotice: true,
      dampIpRequirement: "厨房灯具受油烟与水汽影响，建议防护等级 ≥ IP44（易擦洗密封罩，维护系数 K=0.6）。",
      input: {
        presetId: "res-kitchen",
        lengthM: 3.5,
        widthM: 2.5,
        mountingHeightM: 2.4,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 100,
        utilizationFactor: 0.55,
        maintenanceFactor: 0.6,
        fixturePowerW: 14,
        efficacyLmPerW: 100,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "res-bathroom",
    label: "卫生间",
    tag: "住宅 · 100 lx · 防潮",
    note: "一般 100 lx（化妆台 300 lx / Ra≥90），潮湿区须匹配 ≥ IP44 防潮灯具",
    data: {
      buildingType: "residential",
      buildingLabel: "居住建筑",
      roomName: "卫生间",
      raMin: 80,
      ugrNote: "一般 100 lx；化妆台区域宜 300 lx 且 Ra ≥ 90",
      lpdLimitWPerM2: 5.0,
      lpdRuleType: "residential-whole-unit",
      requiresFlickerNotice: true,
      dampIpRequirement: "卫生间潮湿/淋浴分区灯具须满足 ≥ IP44（近淋浴喷淋区宜 IPX5 或采用 SELV 安全电压灯具）。",
      input: {
        presetId: "res-bathroom",
        lengthM: 3,
        widthM: 2.2,
        mountingHeightM: 2.4,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 100,
        utilizationFactor: 0.55,
        maintenanceFactor: 0.7,
        fixturePowerW: 9,
        efficacyLmPerW: 100,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "res-corridor",
    label: "住宅走廊与楼梯间",
    tag: "住宅 · 50 lx · 地面",
    note: "地面 0.0 m 维持照度 50 lx，Ra ≥ 60，宜配自动熄灭/声光感应控制",
    data: {
      buildingType: "residential",
      buildingLabel: "居住建筑",
      roomName: "走廊与楼梯间",
      raMin: 60,
      ugrNote: "地面（0.0 m）照度 50 lx，公共部位宜设人体/声光自动控制",
      lpdLimitWPerM2: 5.0,
      lpdRuleType: "residential-whole-unit",
      requiresFlickerNotice: false,
      input: {
        presetId: "res-corridor",
        lengthM: 8,
        widthM: 1.5,
        mountingHeightM: 2.6,
        workPlaneHeightM: 0,
        targetIlluminanceLx: 50,
        utilizationFactor: 0.4,
        maintenanceFactor: 0.7,
        fixturePowerW: 6,
        efficacyLmPerW: 95,
        fixtureCountOverride: null,
      },
    },
  },

  // ---- 办公建筑（6 类，GB/T 50034-2024 & GB 55015-2021 表 3.3.7-3）----
  {
    id: "office-standard",
    label: "普通办公室",
    tag: "办公 · 300 lx · ≤8.0 W/m²",
    note: "强制 LPD ≤ 8.0 W/m²（GB/T 50034-2024 收紧参考 7.0 W/m²），UGR ≤ 19，U0 ≥ 0.60",
    data: {
      buildingType: "office",
      buildingLabel: "办公建筑",
      roomName: "普通办公室",
      raMin: 80,
      ugrNote: "U0 ≥ 0.60，UGR ≤ 19，Ra ≥ 80",
      lpdLimitWPerM2: 8.0,
      lpdRuleType: "mandatory",
      tightLpdRefWPerM2: 7.0,
      requiresFlickerNotice: true,
      input: {
        presetId: "office-standard",
        lengthM: 10,
        widthM: 6,
        mountingHeightM: 2.8,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 300,
        utilizationFactor: 0.65,
        maintenanceFactor: 0.8,
        fixturePowerW: 36,
        efficacyLmPerW: 110,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "office-executive",
    label: "高档办公室 / 设计室",
    tag: "办公 · 500 lx · ≤13.5 W/m²",
    note: "维持照度 500 lx，强制 LPD ≤ 13.5 W/m²，UGR ≤ 19，Ra ≥ 80",
    data: {
      buildingType: "office",
      buildingLabel: "办公建筑",
      roomName: "高档办公室 / 设计室",
      raMin: 80,
      ugrNote: "UGR ≤ 19，Ra ≥ 80",
      lpdLimitWPerM2: 13.5,
      lpdRuleType: "mandatory",
      requiresFlickerNotice: true,
      input: {
        presetId: "office-executive",
        lengthM: 8,
        widthM: 6,
        mountingHeightM: 2.8,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 500,
        utilizationFactor: 0.65,
        maintenanceFactor: 0.8,
        fixturePowerW: 36,
        efficacyLmPerW: 115,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "office-meeting",
    label: "普通会议室",
    tag: "办公 · 300 lx · ≤8.0 W/m²",
    note: "普通会议室 300 lx / LPD ≤ 8.0 W/m²（视频会议室宜取 750 lx）",
    data: {
      buildingType: "office",
      buildingLabel: "办公建筑",
      roomName: "普通会议室",
      raMin: 80,
      ugrNote: "UGR ≤ 19，Ra ≥ 80；若设视频会议系统，摄像区垂直与水平照度宜提高至 750 lx",
      lpdLimitWPerM2: 8.0,
      lpdRuleType: "mandatory",
      requiresFlickerNotice: true,
      input: {
        presetId: "office-meeting",
        lengthM: 8,
        widthM: 5,
        mountingHeightM: 2.8,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 300,
        utilizationFactor: 0.65,
        maintenanceFactor: 0.8,
        fixturePowerW: 36,
        efficacyLmPerW: 110,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "office-hall",
    label: "服务大厅",
    tag: "办公 · 300 lx · ≤10.0 W/m²",
    note: "0.75 m 水平面 300 lx，强制 LPD ≤ 10.0 W/m²（表 3.3.7-3）",
    data: {
      buildingType: "office",
      buildingLabel: "办公建筑",
      roomName: "服务大厅",
      raMin: 80,
      ugrNote: "0.75 m 水平面，Ra ≥ 80",
      lpdLimitWPerM2: 10.0,
      lpdRuleType: "mandatory",
      requiresFlickerNotice: true,
      input: {
        presetId: "office-hall",
        lengthM: 15,
        widthM: 10,
        mountingHeightM: 4.0,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 300,
        utilizationFactor: 0.65,
        maintenanceFactor: 0.8,
        fixturePowerW: 40,
        efficacyLmPerW: 115,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "office-archive",
    label: "档案室 / 资料室",
    tag: "办公 · 200 lx",
    note: "0.75 m 水平面 200 lx，Ra ≥ 80，参考 LPD ≤ 6.0 W/m²",
    data: {
      buildingType: "office",
      buildingLabel: "办公建筑",
      roomName: "档案室 / 资料室",
      raMin: 80,
      ugrNote: "0.75 m 水平面，密排资料架通道需校核垂直面照度",
      lpdLimitWPerM2: 6.0,
      lpdRuleType: "reference",
      requiresFlickerNotice: true,
      input: {
        presetId: "office-archive",
        lengthM: 8,
        widthM: 5,
        mountingHeightM: 2.8,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 200,
        utilizationFactor: 0.55,
        maintenanceFactor: 0.8,
        fixturePowerW: 28,
        efficacyLmPerW: 110,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "office-corridor",
    label: "办公走廊 / 走道",
    tag: "办公 · 100 lx · 地面",
    note: "地面 50–100 lx（常见取 100 lx），狭长空间 RI ≤ 1 适用放宽，建议感应控制",
    data: {
      buildingType: "office",
      buildingLabel: "办公建筑",
      roomName: "办公走廊 / 走道",
      raMin: 80,
      ugrNote: "地面（0.0 m）50–100 lx，建议分时或红外感应节能控制",
      lpdLimitWPerM2: 3.5,
      lpdRuleType: "reference",
      requiresFlickerNotice: false,
      input: {
        presetId: "office-corridor",
        lengthM: 20,
        widthM: 2,
        mountingHeightM: 2.6,
        workPlaneHeightM: 0,
        targetIlluminanceLx: 100,
        utilizationFactor: 0.4,
        maintenanceFactor: 0.8,
        fixturePowerW: 12,
        efficacyLmPerW: 105,
        fixtureCountOverride: null,
      },
    },
  },

  // ---- 工业建筑——车间与仓库（6 类，GB/T 50034-2024 表 5.4.1 & GB 55015-2021 表 3.3.7-11）----
  {
    id: "ind-rough",
    label: "粗加工车间",
    tag: "工业 · 200 lx · ≤6.5 W/m²",
    note: "粗机械加工/铸造/物料搬运，200 lx，强制 LPD ≤ 6.5 W/m²，K=0.7",
    data: {
      buildingType: "industrial",
      buildingLabel: "工业建筑",
      roomName: "粗加工车间",
      raMin: 60,
      ugrNote: "UGR ≤ 22–25，Ra ≥ 60–80；铸造/粉尘环境维护系数宜取 0.6–0.7",
      lpdLimitWPerM2: 6.5,
      lpdRuleType: "mandatory",
      requiresFlickerNotice: false,
      input: {
        presetId: "ind-rough",
        lengthM: 24,
        widthM: 15,
        mountingHeightM: 6.0,
        workPlaneHeightM: 0.8,
        targetIlluminanceLx: 200,
        utilizationFactor: 0.55,
        maintenanceFactor: 0.7,
        fixturePowerW: 100,
        efficacyLmPerW: 130,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "ind-general",
    label: "一般加工车间",
    tag: "工业 · 300 lx · ≤10.0 W/m²",
    note: "机械加工（公差 ≥ 0.1 mm）/常规装配，300 lx，强制 LPD ≤ 10.0 W/m²",
    data: {
      buildingType: "industrial",
      buildingLabel: "工业建筑",
      roomName: "一般加工车间",
      raMin: 80,
      ugrNote: "UGR ≤ 22，Ra ≥ 80",
      lpdLimitWPerM2: 10.0,
      lpdRuleType: "mandatory",
      requiresFlickerNotice: true,
      input: {
        presetId: "ind-general",
        lengthM: 24,
        widthM: 15,
        mountingHeightM: 6.0,
        workPlaneHeightM: 0.8,
        targetIlluminanceLx: 300,
        utilizationFactor: 0.55,
        maintenanceFactor: 0.7,
        fixturePowerW: 120,
        efficacyLmPerW: 135,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "ind-precision",
    label: "精密加工车间",
    tag: "工业 · 500 lx · ≤15.0 W/m²",
    note: "精密加工（公差 < 0.1 mm）/仪表装配，500 lx，强制 LPD ≤ 15.0 W/m²",
    data: {
      buildingType: "industrial",
      buildingLabel: "工业建筑",
      roomName: "精密加工车间",
      raMin: 80,
      ugrNote: "UGR ≤ 19，Ra ≥ 80；电子微细装配需配合局部照明（750–1500 lx）",
      lpdLimitWPerM2: 15.0,
      lpdRuleType: "mandatory",
      requiresFlickerNotice: true,
      input: {
        presetId: "ind-precision",
        lengthM: 20,
        widthM: 12,
        mountingHeightM: 4.5,
        workPlaneHeightM: 0.8,
        targetIlluminanceLx: 500,
        utilizationFactor: 0.6,
        maintenanceFactor: 0.8,
        fixturePowerW: 120,
        efficacyLmPerW: 140,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "ind-warehouse-general",
    label: "一般件仓库",
    tag: "仓储 · 100 lx · ≤3.5 W/m²",
    note: "经常有人拣选常规仓储，100 lx，强制 LPD ≤ 3.5 W/m²，U0 ≥ 0.40",
    data: {
      buildingType: "industrial",
      buildingLabel: "工业建筑",
      roomName: "一般件仓库",
      raMin: 60,
      ugrNote: "U0 ≥ 0.40，Ra ≥ 40–60（拣选与条码核对区宜 ≥ 80）",
      lpdLimitWPerM2: 3.5,
      lpdRuleType: "mandatory",
      requiresFlickerNotice: false,
      input: {
        presetId: "ind-warehouse-general",
        lengthM: 30,
        widthM: 18,
        mountingHeightM: 7.0,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 100,
        utilizationFactor: 0.5,
        maintenanceFactor: 0.7,
        fixturePowerW: 80,
        efficacyLmPerW: 135,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "ind-warehouse-fine",
    label: "精细件 / 贵重器材库",
    tag: "仓储 · 200 lx",
    note: "精密零件库 200 lx（货架垂直面通常需 ≥ 50 lx），分拣区 Ra ≥ 80",
    data: {
      buildingType: "industrial",
      buildingLabel: "工业建筑",
      roomName: "精细件 / 贵重器材库",
      raMin: 80,
      ugrNote: "货架垂直面通常需 ≥ 50 lx，条码核对区 Ra ≥ 80",
      lpdLimitWPerM2: 7.0,
      lpdRuleType: "reference",
      requiresFlickerNotice: false,
      input: {
        presetId: "ind-warehouse-fine",
        lengthM: 20,
        widthM: 12,
        mountingHeightM: 5.0,
        workPlaneHeightM: 0.75,
        targetIlluminanceLx: 200,
        utilizationFactor: 0.5,
        maintenanceFactor: 0.7,
        fixturePowerW: 80,
        efficacyLmPerW: 135,
        fixtureCountOverride: null,
      },
    },
  },
  {
    id: "ind-substation",
    label: "变配电室 / 控制室",
    tag: "辅房 · 200 lx · 应急",
    note: "配电室 200 lx（控制室 300–500 lx），K=0.8，须按规范配置应急备用照明",
    data: {
      buildingType: "industrial",
      buildingLabel: "工业建筑",
      roomName: "变配电室 / 控制室",
      raMin: 80,
      ugrNote: "配电室 200 lx / 控制室 300–500 lx；须设置火灾及故障应急照明",
      lpdLimitWPerM2: 6.5,
      lpdRuleType: "reference",
      requiresFlickerNotice: true,
      specialNote: "变配电室与控制室必须独立配置应急照明回路（持续供电时间符合消防要求）。",
      input: {
        presetId: "ind-substation",
        lengthM: 10,
        widthM: 6,
        mountingHeightM: 3.5,
        workPlaneHeightM: 0.8,
        targetIlluminanceLx: 200,
        utilizationFactor: 0.55,
        maintenanceFactor: 0.8,
        fixturePowerW: 36,
        efficacyLmPerW: 115,
        fixtureCountOverride: null,
      },
    },
  },
];

export function findLightingPreset(presetId: string): LightingPresetMeta {
  return (
    LIGHTING_PRESETS.find((item) => item.id === presetId)?.data ??
    LIGHTING_PRESETS[7].data
  );
}

function invalidLightingResult(alerts: readonly ElectricianAlert[]): LightingResult {
  return {
    valid: false,
    areaM2: null,
    effectiveHeightM: null,
    roomIndexRi: null,
    totalFluxLm: null,
    fixtureFluxLm: null,
    recommendedCount: null,
    appliedCount: null,
    actualIlluminanceLx: null,
    deviationPct: null,
    totalPowerW: null,
    actualLpdWPerM2: null,
    lpdRelaxedByRi: false,
    effectiveLpdLimitWPerM2: null,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

export function solveLightingIlluminance(input: LightingInput): LightingResult {
  const length = parsePositiveNumber(input.lengthM);
  const width = parsePositiveNumber(input.widthM);
  const mountingHeight = parsePositiveNumber(input.mountingHeightM);
  const workPlaneHeight =
    Number.isFinite(input.workPlaneHeightM) && input.workPlaneHeightM >= 0
      ? input.workPlaneHeightM
      : null;
  const targetLx = parsePositiveNumber(input.targetIlluminanceLx);
  const utilization = parsePowerFactor(input.utilizationFactor);
  const maintenance = parsePowerFactor(input.maintenanceFactor);
  const fixturePowerW = parsePositiveNumber(input.fixturePowerW);
  const efficacy = parsePositiveNumber(input.efficacyLmPerW);

  const alerts: ElectricianAlert[] = [];

  if (length === null || width === null) {
    alerts.push({
      id: "invalid-room-dimensions",
      level: "danger",
      title: "房间长宽必须大于 0 m",
      detail: "请输入有效的房间长度 L 与宽度 W（单位 m），用于计算面积与室形指数 RI。",
    });
  }

  if (mountingHeight === null || workPlaneHeight === null || mountingHeight <= workPlaneHeight) {
    alerts.push({
      id: "invalid-mounting-height",
      level: "danger",
      title: "灯具安装高度必须大于工作面高度",
      detail: "有效计算高度 Hm = H安装 − H工作面 必须大于 0 m（常规办公/住宅工作面为 0.75 m，走廊地面为 0 m）。",
    });
  }

  if (targetLx === null || fixturePowerW === null || efficacy === null) {
    alerts.push({
      id: "invalid-photometric",
      level: "danger",
      title: "照度、单灯功率与整灯光效必须大于 0",
      detail: "请检查目标维持照度（lx）、单套灯具功率（W）及 LED 整灯光效（lm/W）。",
    });
  }

  if (utilization === null || maintenance === null) {
    alerts.push({
      id: "invalid-factors",
      level: "danger",
      title: "利用系数 U 与维护系数 K 必须在 (0, 1] 区间内",
      detail: "典型工程取值：利用系数 U 常取 0.30–0.75，维护系数 K 按清洁度取 0.60 / 0.70 / 0.80。",
    });
  }

  let customCount: number | null = null;
  if (input.fixtureCountOverride !== null) {
    const parsedCount = parsePositiveNumber(input.fixtureCountOverride);
    if (parsedCount === null || !Number.isInteger(parsedCount)) {
      alerts.push({
        id: "invalid-fixture-count",
        level: "danger",
        title: "自定义灯具盏数必须为正整数",
        detail: "如需按实际布灯盏数校核照度偏差与 LPD，请输入 ≥ 1 的整数盏数，或清空恢复自动推荐。",
      });
    } else {
      customCount = parsedCount;
    }
  }

  if (alerts.length > 0) {
    return invalidLightingResult(alerts);
  }

  const L = length!;
  const W = width!;
  const hm = mountingHeight! - workPlaneHeight!;
  const Etarget = targetLx!;
  const U = utilization!;
  const K = maintenance!;
  const P = fixturePowerW!;
  const eta = efficacy!;

  const areaM2 = L * W;
  const roomIndexRi = (L * W) / ((L + W) * hm);
  const totalFluxLm = (Etarget * areaM2) / (U * K);
  const fixtureFluxLm = P * eta;
  const recommendedCount = Math.max(1, Math.ceil(totalFluxLm / fixtureFluxLm));
  const appliedCount = customCount ?? recommendedCount;
  const actualIlluminanceLx = (appliedCount * fixtureFluxLm * U * K) / areaM2;
  const deviationPct = ((actualIlluminanceLx - Etarget) / Etarget) * 100;
  const totalPowerW = appliedCount * P;
  const actualLpdWPerM2 = totalPowerW / areaM2;

  const presetMeta = findLightingPreset(input.presetId);
  const lpdRelaxedByRi = roomIndexRi <= 1;
  const baseLpdLimit = presetMeta.lpdLimitWPerM2;
  const effectiveLpdLimitWPerM2 =
    presetMeta.lpdRuleType === "residential-whole-unit"
      ? baseLpdLimit
      : lpdRelaxedByRi
        ? roundTo(baseLpdLimit * 1.2, 2)
        : baseLpdLimit;

  // 1. 维持照度偏差校核（GB/T 50034-2024 第 4.1.5 条：严禁负偏差，上限 +20%）
  if (deviationPct < -0.01) {
    alerts.push({
      id: "illuminance-negative-deviation",
      level: "danger",
      title: `照度负偏差违规（${formatElectricianNumber(deviationPct, 1)}%）`,
      detail: `GB/T 50034-2024 第 4.1.5 条取消了旧版 −10% 负偏差，严禁计算照度（${formatElectricianNumber(actualIlluminanceLx, 0)} lx）低于标准值（${Etarget} lx）；请增加至推荐 ${recommendedCount} 盏或提高单灯光通量。`,
    });
  } else if (deviationPct > 20) {
    alerts.push({
      id: "illuminance-over-lit",
      level: "warn",
      title: `照度过亮冗余（+${formatElectricianNumber(deviationPct, 1)}% > +20%）`,
      detail: `当前计算照度 ${formatElectricianNumber(actualIlluminanceLx, 0)} lx 超出标准值 +20% 上限（${formatElectricianNumber(Etarget * 1.2, 0)} lx），建议减小单灯功率或配合调光控制避免眩光与能耗浪费。`,
    });
  } else {
    alerts.push({
      id: "illuminance-compliant",
      level: "ok",
      title: `维持照度偏差达标（+${formatElectricianNumber(Math.max(0, deviationPct), 1)}%，位于 0% ~ +20% 区间）`,
      detail: `布灯 ${appliedCount} 盏时计算维持照度 ${formatElectricianNumber(actualIlluminanceLx, 0)} lx，符合 GB/T 50034-2024 第 4.1.5 条要求。`,
    });
  }

  // 2. LPD 限值校核（GB 55015-2021 第 3.3.7 条）
  if (presetMeta.lpdRuleType === "residential-whole-unit") {
    if (actualLpdWPerM2 > effectiveLpdLimitWPerM2) {
      alerts.push({
        id: "residential-lpd-note",
        level: "warn",
        title: `单室 LPD 偏高（${formatElectricianNumber(actualLpdWPerM2, 2)} W/m² > 整户基准 5.0 W/m²）`,
        detail: "GB 55015-2021 表 3.3.7-1 按全装修住宅每户综合 ≤ 5.0 W/m² 考核（含驱动电源损耗）；若采无主灯密集射灯，请复核全屋总安装功率折算整户面积后 ≤ 5.0 W/m²。",
      });
    } else {
      alerts.push({
        id: "residential-lpd-note",
        level: "ok",
        title: `单室 LPD ${formatElectricianNumber(actualLpdWPerM2, 2)} W/m²（住宅整户综合限值 ≤ 5.0 W/m²）`,
        detail: "GB 55015-2021 表 3.3.7-1 规定居住建筑每户照明功率密度综合值 ≤ 5.0 W/m²（需计入 LED 驱动电源功耗）。",
      });
    }
  } else {
    if (lpdRelaxedByRi) {
      alerts.push({
        id: "lpd-ri-relaxation",
        level: "ok",
        title: `室形指数 RI = ${formatElectricianNumber(roomIndexRi, 2)} ≤ 1，LPD 限值允许放宽 +20%`,
        detail: `依据 GB 55015-2021 第 3.3.7 条，狭长/小空间（RI ≤ 1）基准限值 ${baseLpdLimit} W/m² 可放宽至 ${formatElectricianNumber(effectiveLpdLimitWPerM2, 2)} W/m²。`,
      });
    }

    if (actualLpdWPerM2 > effectiveLpdLimitWPerM2) {
      if (presetMeta.lpdRuleType === "mandatory") {
        alerts.push({
          id: "lpd-exceeded",
          level: "danger",
          title: `LPD 超出国标底线（${formatElectricianNumber(actualLpdWPerM2, 2)} > ${formatElectricianNumber(effectiveLpdLimitWPerM2, 2)} W/m²）`,
          detail:
            "违反 GB 55015-2021 强制性 LPD 限值；请提高 LED 整灯光效（≥ 110–130 lm/W）、优化灯具配光利用系数 U 或降低单灯冗余功率。",
        });
      } else {
        alerts.push({
          id: "lpd-exceeded",
          level: "warn",
          title: `LPD 超出参考目标值（${formatElectricianNumber(actualLpdWPerM2, 2)} > ${formatElectricianNumber(effectiveLpdLimitWPerM2, 2)} W/m²）`,
          detail:
            "该场所无 GB 55015-2021 强制性数值底线，但当前已超出参考目标限值；建议提高 LED 整灯光效（≥ 110–130 lm/W）、优化灯具配光利用系数 U 或调整布灯方案以改善能效。",
        });
      }
    } else if (
      presetMeta.tightLpdRefWPerM2 !== undefined &&
      actualLpdWPerM2 > presetMeta.tightLpdRefWPerM2
    ) {
      alerts.push({
        id: "lpd-tight-ref",
        level: "warn",
        title: `LPD 满足 GB 55015 强制底线，但高于 GB/T 50034-2024 收紧参考（${presetMeta.tightLpdRefWPerM2} W/m²）`,
        detail: `当前 ${formatElectricianNumber(actualLpdWPerM2, 2)} W/m² ≤ ${effectiveLpdLimitWPerM2} W/m²；若对标绿建高标准，建议采用更高光效灯具压降至 ${presetMeta.tightLpdRefWPerM2} W/m² 以内。`,
      });
    }
  }

  // 3. 健康照明频闪 SVM ≤ 1.3 & 厨卫 IP / 特殊提示
  if (presetMeta.requiresFlickerNotice) {
    alerts.push({
      id: "flicker-svm-notice",
      level: "ok",
      title: "健康照明与显色提示",
      detail: `长期停留/作业场所须满足频闪效应可视度 SVM ≤ 1.3（GB/T 50034-2024），一般显色指数 Ra ≥ ${presetMeta.raMin}（${presetMeta.ugrNote}）。`,
    });
  }

  if (presetMeta.dampIpRequirement) {
    alerts.push({
      id: "damp-ip-notice",
      level: "warn",
      title: "厨卫防潮与 IP 防护等级提醒",
      detail: presetMeta.dampIpRequirement,
    });
  }

  if (presetMeta.specialNote) {
    alerts.push({
      id: "venue-special-note",
      level: "ok",
      title: "场所补充要求",
      detail: presetMeta.specialNote,
    });
  }

  return {
    valid: true,
    areaM2: roundTo(areaM2, 2),
    effectiveHeightM: roundTo(hm, 2),
    roomIndexRi: roundTo(roomIndexRi, 2),
    totalFluxLm: Math.round(totalFluxLm),
    fixtureFluxLm: Math.round(fixtureFluxLm),
    recommendedCount,
    appliedCount,
    actualIlluminanceLx: roundTo(actualIlluminanceLx, 2),
    deviationPct: roundTo(deviationPct, 2),
    totalPowerW: roundTo(totalPowerW, 2),
    actualLpdWPerM2: roundTo(actualLpdWPerM2, 2),
    lpdRelaxedByRi,
    effectiveLpdLimitWPerM2: roundTo(effectiveLpdLimitWPerM2, 2),
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 2. 相序线色与接地规范（wiring-color-grounding）
// ============================================================================

export type GroundingTopologyId = "TN-S" | "TN-C-S" | "TT";

export interface WireColorItem {
  readonly code: string;
  readonly functionName: string;
  readonly colorLabel: string;
  readonly swatchHex: string;
  readonly swatchSecondaryHex?: string;
  readonly standard: string;
  readonly rule: string;
}

export interface GroundingSystemSpec {
  readonly id: GroundingTopologyId;
  readonly title: string;
  readonly structure: string;
  readonly resistanceLimit: string;
  readonly strictRule: string;
  readonly application: string;
}

export interface GroundingInsulationItem {
  readonly id: string;
  readonly project: string;
  readonly limitLabel: string;
  readonly standard: string;
  readonly note: string;
}

export interface TtGroundingInput {
  readonly groundingResistanceOhm: number;
  readonly faultCurrentA: number;
}

export interface TtGroundingResult {
  readonly valid: boolean;
  readonly compliant: boolean;
  readonly touchVoltageV: number | null;
  readonly maxAllowedResistanceOhm: number | null;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

export const AC_WIRE_COLORS: readonly WireColorItem[] = [
  {
    code: "L1",
    functionName: "交流三相 A 相 / 第一相",
    colorLabel: "黄色（Yellow）",
    swatchHex: "#eab308",
    standard: "GB/T 6995.2-2008 / GB 50303-2015",
    rule: "配电箱母线与分支相序须前后一致，防止三相电机反转或相序保护误动作。",
  },
  {
    code: "L2",
    functionName: "交流三相 B 相 / 第二相",
    colorLabel: "绿色（Green）",
    swatchHex: "#16a34a",
    standard: "GB/T 6995.2-2008 / GB 50303-2015",
    rule: "禁止将绿色单色线误作 PE 保护线，PE 必须使用黄绿双色。",
  },
  {
    code: "L3",
    functionName: "交流三相 C 相 / 第三相",
    colorLabel: "红色（Red）",
    swatchHex: "#dc2626",
    standard: "GB/T 6995.2-2008 / GB 50303-2015",
    rule: "单相 220 V 支路相线（火线）亦常沿用红色或对应分相色。",
  },
  {
    code: "N",
    functionName: "中性线（工作零线）",
    colorLabel: "淡蓝色（Light Blue）",
    swatchHex: "#0ea5e9",
    standard: "GB/T 6995.2-2008 / GB 50303-2015",
    rule: "严格区分保护导体（PE）与中性线（N），淡蓝色严禁与相线混用或代替 PE 线。",
  },
  {
    code: "PE",
    functionName: "保护导体（保护接地线）",
    colorLabel: "黄绿双色（Green-Yellow）",
    swatchHex: "#16a34a",
    swatchSecondaryHex: "#facc15",
    standard: "GB/T 6995.2-2008 / GB 50303-2015",
    rule: "专色专用！严禁挪作相线、中性线或开关控制线，且 PE 线上严禁装设开关或熔断器。",
  },
  {
    code: "PEN",
    functionName: "保护中性导体（合一导体）",
    colorLabel: "全长黄绿双色 + 终端淡蓝标记（或反向）",
    swatchHex: "#16a34a",
    swatchSecondaryHex: "#0ea5e9",
    standard: "GB 50303-2015 / GB 50254-2014",
    rule: "仅用于 TN-C / TN-C-S 进户前段；连接处及支持件边缘两侧 10 mm 以内不应涂色，分开后严禁再合并。",
  },
];

export const DC_WIRE_COLORS: readonly WireColorItem[] = [
  {
    code: "L+",
    functionName: "直流正极（+）",
    colorLabel: "棕色（部分工业控制可用红色）",
    swatchHex: "#92400e",
    standard: "GB/T 7947 / IEC 60445",
    rule: "交直流混用控制柜内易与交流相线/零线混淆，须辅以标识套管（L+）或热缩套管明确标识。",
  },
  {
    code: "L-",
    functionName: "直流负极（-）",
    colorLabel: "蓝色（Blue）",
    swatchHex: "#2563eb",
    standard: "GB/T 7947 / IEC 60445",
    rule: "注意与交流淡蓝色中性线（N）区分，控制柜内应加装清晰端子牌号（L-）。",
  },
  {
    code: "M",
    functionName: "直流中间线",
    colorLabel: "淡蓝色（Light Blue）",
    swatchHex: "#0ea5e9",
    standard: "GB/T 7947 / IEC 60445",
    rule: "双极直流系统中性参考点引出线，不得与交流 N 线混接。",
  },
];

export const GROUNDING_SYSTEMS: readonly GroundingSystemSpec[] = [
  {
    id: "TN-S",
    title: "TN-S 系统（三相五线制）",
    structure: "电源中性点直接接地，全系统 N 线与 PE 线全程严格独立分开。",
    resistanceLimit: "工作/保护接地 ≤ 4 Ω（≤ 100 kVA 变压器可 ≤ 10 Ω）；重复接地 ≤ 10 Ω",
    strictRule: "PE 线正常无工作电流，严禁与 N 线短接，且不可串联开关或熔断器。",
    application: "民用住宅楼栋内配电、医院、精密机房及现代工业主力系统。",
  },
  {
    id: "TN-C-S",
    title: "TN-C-S 系统（前合后分）",
    structure: "进线前段 N 与 PE 合一为 PEN 线，在建筑入户总箱做总等电位联结后分开为 N 线与 PE 线。",
    resistanceLimit: "电源接地 ≤ 4 Ω（≤ 100 kVA 可 ≤ 10 Ω）；入户 PEN 分开点重复接地 ≤ 10 Ω",
    strictRule: "N 线与 PE 线在总箱分开后严禁再次合并！严禁将 PEN 线接入单相漏保负载侧后再次接地。",
    application: "城镇公网变压器四线制引入建筑总配电箱后的最常见工程制式。",
  },
  {
    id: "TT",
    title: "TT 系统（用户侧独立接地极）",
    structure: "电源中性点直接接地，用电设备外露导电部分通过独立接地极 RA 直接接地，与电源接地无金属性连接。",
    resistanceLimit: "必须满足 RA · Ia ≤ 50 V（GB 50054-2011）；工程常规控制常按 ≤ 4 Ω",
    strictRule: "接地故障回路阻抗大，过流断路器难及时跳闸，TT 系统必须加装剩余电流保护器（RCD ≤ 30 mA 末端）。",
    application: "农村/户外分散负荷、施工临时用电或未引来 PE 干线的独立室外箱变。",
  },
];

export const GROUNDING_INSULATION_STANDARDS: readonly GroundingInsulationItem[] = [
  {
    id: "insulation-500v",
    project: "低压线路通电前绝缘电阻（线间及线对地）",
    limitLabel: "≥ 0.5 MΩ（潮湿/动力从严 ≥ 1.0 MΩ）",
    standard: "GB 50303-2015",
    note: "必须使用经检定合格的 500 V 兆欧表（摇表）在断电并拆开电子元器件后实测。",
  },
  {
    id: "combined-ground",
    project: "共用（联合）接地网（防雷/工作/保护/信息共用）",
    limitLabel: "≤ 1 Ω",
    standard: "GB 50303-2015 / GB 50057",
    note: "按各系统最小阻值要求从严控制，并做等电位联结防电位反击。",
  },
  {
    id: "tn-working-ground",
    project: "配电变压器中性点工作接地电阻",
    limitLabel: "≤ 4 Ω（≤ 100 kVA 可 ≤ 10 Ω）",
    standard: "GB 50169-2016 / GB/T 50065-2011",
    note: "高土壤电阻率地区可按规范采用降阻或等电位替代方案。",
  },
  {
    id: "lightning-ground",
    project: "独立防雷接地 / 专设引下线接地电阻",
    limitLabel: "≤ 10 Ω（三类工业专设引下线 ≤ 30 Ω）",
    standard: "GB 50169-2016 / GB 50057",
    note: "竣工验收实测宜选在土壤较干燥季节进行。",
  },
];

export const TT_PRESETS: readonly PresetItem<TtGroundingInput>[] = [
  {
    id: "tt-30ma-ok",
    label: "30 mA RCD + 4 Ω 接地",
    tag: "合规 · 0.12 V",
    note: "末端 ≤ 30 mA 瞬时漏保配合常规 ≤ 4 Ω 独立接地极",
    data: { groundingResistanceOhm: 4, faultCurrentA: 0.03 },
  },
  {
    id: "tt-300ma-high-ra",
    label: "300 mA 延时 RCD + 30 Ω",
    tag: "合规 · 9.0 V",
    note: "高阻土壤 30 Ω 仍满足 30 × 0.3 = 9 V ≤ 50 V，但仍建议补降阻",
    data: { groundingResistanceOhm: 30, faultCurrentA: 0.3 },
  },
  {
    id: "tt-no-rcd-danger",
    label: "无漏保仅靠 16 A 过流",
    tag: "超限告警 · 危险",
    note: "若未配 RCD 而靠 16 A 断路器（瞬时动作 Ia ≥ 80 A），接触电压远超 50 V",
    data: { groundingResistanceOhm: 4, faultCurrentA: 80 },
  },
];

export function validateTtGrounding(input: TtGroundingInput): TtGroundingResult {
  const ra = parsePositiveNumber(input.groundingResistanceOhm);
  const ia = parsePositiveNumber(input.faultCurrentA);
  const alerts: ElectricianAlert[] = [];

  if (ra === null || ia === null) {
    alerts.push({
      id: "tt-invalid-input",
      level: "danger",
      title: "接地电阻 RA 与保护动作电流 Ia 必须大于 0",
      detail: "请输入有效的接地极电阻 RA（Ω）及保护电器可靠动作电流 Ia（A，如 30 mA RCD 取 0.03 A）。",
    });
    return {
      valid: false,
      compliant: false,
      touchVoltageV: null,
      maxAllowedResistanceOhm: null,
      alerts,
      overallSeverity: "danger",
    };
  }

  const touchVoltageV = ra * ia;
  const maxAllowedResistanceOhm = 50 / ia;
  const compliant = touchVoltageV <= 50;

  if (!compliant) {
    alerts.push({
      id: "tt-touch-voltage-exceeded",
      level: "danger",
      title: `TT 接触电压超限（RA · Ia = ${formatElectricianNumber(touchVoltageV, 2)} V > 50 V）`,
      detail: `违反 GB 50054-2011 间接接触防护条件 RA · Ia ≤ 50 V！当前条件下 RA 不应超过 ${formatElectricianNumber(maxAllowedResistanceOhm, 2)} Ω，TT 系统必须加装小电流剩余电流保护器（如 ≤ 30 mA / 300 mA RCD）或降低接地电阻。`,
    });
  } else {
    alerts.push({
      id: "tt-touch-voltage-ok",
      level: "ok",
      title: `TT 故障防护校验通过（RA · Ia = ${formatElectricianNumber(touchVoltageV, 2)} V ≤ 50 V）`,
      detail: `在保护动作电流 ${formatElectricianNumber(ia, 3)} A 下，允许最大接地电阻上限为 ${formatElectricianNumber(maxAllowedResistanceOhm, 2)} Ω。`,
    });
  }

  if (ra > 4) {
    alerts.push({
      id: "tt-ra-above-4-ohm",
      level: "warn",
      title: `接地极实测电阻 RA = ${formatElectricianNumber(ra, 1)} Ω 高于常规 4 Ω 控制值`,
      detail: "虽然乘积满足 50 V 限值，但高阻接地易受季节土壤干燥波动影响，现场通常控制 ≤ 4 Ω～10 Ω 并定期校核 RCD 动作时间。",
    });
  }

  if (ia > 0.03) {
    alerts.push({
      id: "tt-rcd-30ma-reminder",
      level: "warn",
      title: "末端插座/手持设备回路须另配 ≤ 30 mA 瞬时 RCD",
      detail: "300 mA 等级仅宜作总/干线选择性延时防接地火灾保护，人身防直接电击末端仍须 ≤ 30 mA（0.03 A）。",
    });
  }

  return {
    valid: true,
    compliant,
    touchVoltageV: roundTo(touchVoltageV, 2),
    maxAllowedResistanceOhm: roundTo(maxAllowedResistanceOhm, 2),
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 3. IP 防护等级与 SELV 安全电压（ip-selv-safety）
// ============================================================================

export type IpFirstDigit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | "X";
export type IpSecondDigit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | "X";

export interface IpDigitSpec<T extends IpFirstDigit | IpSecondDigit> {
  readonly digit: T;
  readonly shortLabel: string;
  readonly description: string;
}

export interface IpPresetData {
  readonly first: IpFirstDigit;
  readonly second: IpSecondDigit;
  readonly scene: string;
}

export interface IpDecodeResult {
  readonly code: string;
  readonly firstDigit: IpFirstDigit;
  readonly secondDigit: IpSecondDigit;
  readonly solidSummary: string;
  readonly liquidSummary: string;
  readonly sceneSuggestion: string;
  readonly nonBackwardCompatibleWater: boolean;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

export interface SelvLimitSpec {
  readonly id: string;
  readonly environment: string;
  readonly acLimit: string;
  readonly dcLimit: string;
  readonly directProtectionNote: string;
  readonly isolationRule: string;
}

export interface ShockThresholdSpec {
  readonly id: string;
  readonly indicator: string;
  readonly threshold: string;
  readonly standard: string;
  readonly engineeringMeaning: string;
}

export const IP_FIRST_DIGITS: readonly IpDigitSpec<IpFirstDigit>[] = [
  { digit: 0, shortLabel: "0 无防护", description: "无防固体异物与防触及保护。" },
  { digit: 1, shortLabel: "1 ≥50 mm", description: "防止 ≥ 50 mm 固体异物（如手掌意外触及危险部件）。" },
  { digit: 2, shortLabel: "2 ≥12.5 mm", description: "防止 ≥ 12.5 mm 固体异物（防止手指或 ≤ 80 mm 物体触及）。" },
  { digit: 3, shortLabel: "3 ≥2.5 mm", description: "防止 ≥ 2.5 mm 固体异物（工具、较粗金属线等）。" },
  { digit: 4, shortLabel: "4 ≥1.0 mm", description: "防止 ≥ 1.0 mm 固体异物（细小金属丝、导线等）。" },
  { digit: 5, shortLabel: "5 防尘", description: "防尘：不能完全阻止进尘，但进尘量不影响安全与正常运行。" },
  { digit: 6, shortLabel: "6 尘密", description: "尘密：在规定负压条件下完全无灰尘进入。" },
  { digit: "X", shortLabel: "X 未考核", description: "未对第一位防固体/防尘特征数字进行规定或考核。" },
];

export const IP_SECOND_DIGITS: readonly IpDigitSpec<IpSecondDigit>[] = [
  { digit: 0, shortLabel: "0 无防护", description: "无防水保护。" },
  { digit: 1, shortLabel: "1 垂直滴水", description: "垂直滴水（如室内凝露）无有害影响。" },
  { digit: 2, shortLabel: "2 15°滴水", description: "外壳向任何方向倾斜 ≤ 15° 时垂直滴水无有害影响。" },
  { digit: 3, shortLabel: "3 防淋雨 ≤60°", description: "与垂直方向成 ≤ 60° 角喷洒淋水（防雨）无有害影响。" },
  { digit: 4, shortLabel: "4 防溅水", description: "任何方向溅水无有害影响。" },
  { digit: 5, shortLabel: "5 防喷水", description: "喷嘴从任何方向喷水无有害影响（向下兼容 1–4 级）。" },
  { digit: 6, shortLabel: "6 强烈喷水", description: "大口径强力水枪喷水/防大浪无有害影响（向下兼容 1–5 级）。" },
  { digit: 7, shortLabel: "7 短时浸水", description: "短时浸水（典型试验：顶面距水面 ≥ 0.15 m、底面 ≥ 1 m，持续 30 min）；不向下兼容 IPX5/6 喷水！" },
  { digit: 8, shortLabel: "8 持续潜水", description: "持续潜水（严酷度高于 IPX7，按厂方与用户商定条件）；不向下兼容 IPX5/6 喷水！" },
  { digit: 9, shortLabel: "9 高温高压喷水", description: "GB/T 4208-2017 新增：80±5°C、10000±500 kPa 多角度高压冲洗；不天然覆盖 IPX5/6/7！" },
  { digit: "X", shortLabel: "X 未考核", description: "未对第二位防水特征数字进行规定或考核。" },
];

export const IP_PRESETS: readonly PresetItem<IpPresetData>[] = [
  {
    id: "ip20",
    label: "IP20",
    tag: "干燥室内配电箱",
    note: "防止手指触及带电部件，无防水保护，仅限干燥室内使用",
    data: { first: 2, second: 0, scene: "干燥室内配电箱、墙壁开关插座面板" },
  },
  {
    id: "ip44",
    label: "IP44",
    tag: "厨卫防潮 / 屋檐下",
    note: "防 ≥ 1.0 mm 固体及任意方向溅水，适用于卫生间非淋浴喷淋区与屋檐下",
    data: { first: 4, second: 4, scene: "卫生间防潮灯具、屋檐半室外插座箱" },
  },
  {
    id: "ip54",
    label: "IP54",
    tag: "多尘车间 / 防溅",
    note: "防尘 + 防任意方向溅水，适合一般粉尘工业车间配电箱",
    data: { first: 5, second: 4, scene: "一般加工车间控制柜、车库配电箱" },
  },
  {
    id: "ip65",
    label: "IP65",
    tag: "户外露天 / 防喷水",
    note: "尘密 + 防喷水（向下兼容 IPX1–X4），户外灯具与露天接线盒常用",
    data: { first: 6, second: 5, scene: "户外露天泛光灯、防雨接线盒、风机就地箱" },
  },
  {
    id: "ip67",
    label: "IP67",
    tag: "水景/地埋短时积水",
    note: "尘密 + 短时浸水 30 min；注意不向下兼容 IPX5/IPX6 喷水",
    data: { first: 6, second: 7, scene: "广场地埋灯、可能短时积水的电缆井接线盒" },
  },
  {
    id: "ip69",
    label: "IP69",
    tag: "食品/洗车高温高压",
    note: "尘密 + 80°C 高压冲洗；若兼有浸水或低压喷水需多重标注如 IP66/IP69",
    data: { first: 6, second: 9, scene: "食品加工车间冲洗区、洗车房高压水枪作业区" },
  },
];

function inferIpScene(first: IpFirstDigit, second: IpSecondDigit): string {
  const matched = IP_PRESETS.find((p) => p.data.first === first && p.data.second === second);
  if (matched) return matched.data.scene;
  if (second === "X" && first === "X") return "请至少选定第一位或第二位防护特征数字。";
  if (second === 7 || second === 8) return "水下或易短时积水环境（若同时受喷淋/水柱冲击，应选用 IP65/IP67 多重认证外壳）。";
  if (second === 9) return "食品制药/洗车等高温高压蒸汽冲洗环境。";
  if (second === 5 || second === 6) return "户外露天雨水冲刷、港口或强力冲洗车间。";
  if (second === 3 || second === 4) return "厨卫潮湿区、遮雨棚下或车间防溅区。";
  if (first !== "X" && first >= 5) return "高粉尘车间或需要防尘密封的室内电气柜。";
  return "干燥室内常规低压电气外壳（防手指/工具误触）。";
}

export function decodeIpRating(firstDigit: IpFirstDigit, secondDigit: IpSecondDigit): IpDecodeResult {
  const firstSpec = IP_FIRST_DIGITS.find((item) => item.digit === firstDigit) ?? IP_FIRST_DIGITS[7];
  const secondSpec = IP_SECOND_DIGITS.find((item) => item.digit === secondDigit) ?? IP_SECOND_DIGITS[10];
  const code = `IP${firstDigit}${secondDigit}`;
  const nonBackwardCompatibleWater = secondDigit === 7 || secondDigit === 8 || secondDigit === 9;
  const alerts: ElectricianAlert[] = [];

  if (firstDigit === "X" && secondDigit === "X") {
    alerts.push({
      id: "ip-both-x",
      level: "warn",
      title: "IPXX 未指定有效防护位",
      detail: "依据 GB/T 4208-2017，X 仅用于单个未考核特征位的占位（如 IPX5），请至少选定一位有效数字。",
    });
  }

  if (nonBackwardCompatibleWater) {
    alerts.push({
      id: "ip-non-backward-compatible",
      level: "warn",
      title: `IPX${secondDigit} 不向下兼容喷水防护（IPX5 / IPX6）`,
      detail:
        secondDigit === 9
          ? "GB/T 4208-2017 规定 IPX9（80°C 高温高压喷水）试验机理与喷嘴流量不同于 IPX5/IPX6 及浸水 IPX7/8，并不自动涵盖它们；如需兼顾，设备铭牌必须多重标记（如 IPX5/IPX9 或 IPX6/IPX9）。"
          : `GB/T 4208-2017 规定 IPX${secondDigit}（浸水/潜水静态水压）与 IPX5/IPX6（动态喷嘴射水）试验机理不同，IPX${secondDigit} 并不天然满足喷水防护！如户外或冲洗场景需同时防喷水与浸水，须选用多重标记（如 IPX5/IPX${secondDigit} 或 IP66/IP6${secondDigit}）。`,
    });
  } else if (secondDigit !== "X" && secondDigit >= 1 && secondDigit <= 6) {
    alerts.push({
      id: "ip-water-backward-ok",
      level: "ok",
      title: `防水位 IPX${secondDigit} 向下兼容 0～${secondDigit - 1} 级`,
      detail: "依据 GB/T 4208-2017，第二位特征数字 ≤ 6 时，满足高等级即默认满足全部更低防水等级。",
    });
  } else if (alerts.length === 0) {
    alerts.push({
      id: "ip-decoded-ok",
      level: "ok",
      title: `${code} 解码完成`,
      detail: "请结合现场粉尘浓度、喷淋角度及潮湿分区核验设备铭牌实测防护等级。",
    });
  }

  return {
    code,
    firstDigit,
    secondDigit,
    solidSummary: firstSpec.description,
    liquidSummary: secondSpec.description,
    sceneSuggestion: inferIpScene(firstDigit, secondDigit),
    nonBackwardCompatibleWater,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

export const SELV_LIMITS: readonly SelvLimitSpec[] = [
  {
    id: "selv-dry",
    environment: "一般干燥室内环境（ELV / SELV 通用上限）",
    acLimit: "≤ 50 V（有效值）",
    dcLimit: "≤ 120 V（无纹波）",
    directProtectionNote: "高于 AC 25 V 或 DC 60 V 时，仍须采取基本绝缘或外护物防止直接接触（特定干燥条件除外）。",
    isolationRule: "必须由符合 GB 13028 的安全隔离变压器或同等独立电源供电，二次侧严禁保护接地（区别于 PELV）。",
  },
  {
    id: "selv-damp",
    environment: "潮湿场所 / 免设直接接触防护阈值",
    acLimit: "≤ 25 V（有效值）",
    dcLimit: "≤ 60 V（无纹波）",
    directProtectionNote: "GB 50054-2011 第 5.3.8 条：不超过 AC 25 V / DC 60 V 时在常规场所可免设直接接触防护。",
    isolationRule: "SELV 回路带电部分严禁接地，且不得与其他较高电压回路共用线管或线槽（除非双重绝缘）。",
  },
  {
    id: "selv-immersed",
    environment: "特别危险 / 金属容器内 / 人体浸水场所",
    acLimit: "≤ 12 V（极端水下可按 6 V）",
    dcLimit: "≤ 30 V（水下/导电良好容器按 12–24 V 从严）",
    directProtectionNote: "人体浸水（如泳池水下灯、锅炉/金属罐内部检修照明）人体阻抗骤降，必须降至 12 V 安全特低电压。",
    isolationRule: "安全隔离变压器必须置于水池/危险区域安全距离之外，二次侧严禁接地。",
  },
];

export const SHOCK_THRESHOLDS: readonly ShockThresholdSpec[] = [
  {
    id: "let-go",
    indicator: "工频交流摆脱阈（成年男性平均）",
    threshold: "约 10 mA（AC 15–150 Hz）",
    standard: "GB/T 13870.1-2022",
    engineeringMeaning: "超过摆脱阈后肌肉强直收缩，触电者难以自主脱离带电体。",
  },
  {
    id: "rcd-30ma",
    indicator: "末端人身电击附加防护 RCD 上限",
    threshold: "IΔn ≤ 30 mA（0.03 A）",
    standard: "GB 50054-2011 / GB 51348-2019",
    engineeringMeaning: "插座、厨卫潮湿、手持电动工具及户外临时电源必须配置 ≤ 30 mA 瞬时漏电断路器。",
  },
  {
    id: "vf-risk",
    indicator: "心室纤维性颤动高风险阈",
    threshold: "≥ 30 mA 且持续时间 > 1 个心搏周期（约 0.2 s）",
    standard: "GB/T 13870.1-2022",
    engineeringMeaning: "当电流达数十毫安且超过约 0.2 s 时，发生致死性室颤的风险急剧升高，因此 RCD 动作时间须快速可靠。",
  },
];


