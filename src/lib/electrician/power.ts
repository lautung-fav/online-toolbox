import {
  formatElectricianNumber,
  overallAlertSeverity,
  parseNonNegativeNumber,
  parsePositiveNumber,
  parsePowerFactor,
  roundTo,
  SQRT3,
  type AlertLevel,
  type ElectricianAlert,
  type PhaseMode,
  type PresetItem,
} from "./common";

function phaseMultiplier(phase: PhaseMode): number {
  return phase === "three" ? SQRT3 : 1;
}

function tanPhiFromCos(cosPhi: number): number {
  return Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi)) / cosPhi;
}

function calcCurrentFromActivePower(
  phase: PhaseMode,
  voltageV: number,
  activePowerKw: number,
  cosPhi: number,
): number {
  return (activePowerKw * 1000) / (phaseMultiplier(phase) * voltageV * cosPhi);
}

// ============================================================================
// 1. 交流功率与电流计算（ac-power-current）
// ============================================================================

export type AcPowerDirection = "power-to-current" | "current-to-power";

export interface AcPowerInput {
  readonly direction: AcPowerDirection;
  readonly phase: PhaseMode;
  readonly voltageV: number;
  readonly activePowerKw: number;
  readonly currentA: number;
  readonly powerFactor: number;
}

export interface AcPowerResult {
  readonly valid: boolean;
  readonly activePowerKw: number | null;
  readonly currentA: number | null;
  readonly apparentPowerKva: number | null;
  readonly reactivePowerKvar: number | null;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

export const AC_POWER_PRESETS: readonly PresetItem<AcPowerInput>[] = [
  {
    id: "ac-1p5-single",
    label: "1.5P 空调单相支路",
    tag: "220V · 1.5 kW",
    note: "单相 220V 空调常规运行工况（cosφ 0.85）",
    data: {
      direction: "power-to-current",
      phase: "single",
      voltageV: 220,
      activePowerKw: 1.5,
      currentA: 8.02,
      powerFactor: 0.85,
    },
  },
  {
    id: "heater-6k5-single",
    label: "即热电热水器",
    tag: "220V · 6.5 kW",
    note: "纯阻性加热负荷（cosφ 1.00），接近 32 A 断路器上限",
    data: {
      direction: "power-to-current",
      phase: "single",
      voltageV: 220,
      activePowerKw: 6.5,
      currentA: 29.55,
      powerFactor: 1,
    },
  },
  {
    id: "pump-15kw-three",
    label: "15 kW 三相风机/水泵",
    tag: "380V · cosφ 0.85",
    note: "三相 380V 常见异步电机负荷估算",
    data: {
      direction: "power-to-current",
      phase: "three",
      voltageV: 380,
      activePowerKw: 15,
      currentA: 26.81,
      powerFactor: 0.85,
    },
  },
  {
    id: "shop-45kw-three",
    label: "商铺三相总配 45 kW",
    tag: "380V · cosφ 0.90",
    note: "商用低压配电典型综合功率因数工况",
    data: {
      direction: "power-to-current",
      phase: "three",
      voltageV: 380,
      activePowerKw: 45,
      currentA: 75.97,
      powerFactor: 0.9,
    },
  },
  {
    id: "low-pf-demo",
    label: "低功率因数告警演示",
    tag: "cosφ 0.60 告警",
    note: "感性空载/电焊工况触发 cosφ < 0.70 提醒",
    data: {
      direction: "power-to-current",
      phase: "three",
      voltageV: 380,
      activePowerKw: 10,
      currentA: 25.32,
      powerFactor: 0.6,
    },
  },
];

/**
 * 求解单相/三相交流有功功率 P、计算电流 Ib、视在功率 S 与无功功率 Q。
 */
export function solveAcPowerCurrent(input: AcPowerInput): AcPowerResult {
  const alerts: ElectricianAlert[] = [];

  const voltage = parsePositiveNumber(input.voltageV);
  const pf = parsePowerFactor(input.powerFactor);
  const primary =
    input.direction === "power-to-current"
      ? parsePositiveNumber(input.activePowerKw)
      : parsePositiveNumber(input.currentA);

  if (voltage === null) {
    alerts.push({
      id: "invalid-voltage",
      level: "danger",
      title: "电压参数无效",
      detail: "线电压/相电压 U 必须为大于 0 的有限数值（常规为单相 220 V 或三相 380 V）。",
    });
  }

  if (pf === null) {
    alerts.push({
      id: "invalid-pf",
      level: "danger",
      title: "功率因数越界",
      detail: "功率因数 cosφ 必须在 (0, 1] 区间内，阻性负荷取 1.0，常规感性配电取 0.80–0.95。",
    });
  }

  if (primary === null) {
    alerts.push({
      id: "invalid-primary",
      level: "danger",
      title: input.direction === "power-to-current" ? "有功功率必须大于 0 kW" : "计算电流必须大于 0 A",
      detail: "请输入有效的正值功率或电流以完成交流配电换算。",
    });
  }

  if (voltage === null || pf === null || primary === null) {
    return {
      valid: false,
      activePowerKw: null,
      currentA: null,
      apparentPowerKva: null,
      reactivePowerKvar: null,
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const kPhase = phaseMultiplier(input.phase);
  let activePowerKw: number;
  let currentA: number;

  if (input.direction === "power-to-current") {
    activePowerKw = primary;
    currentA = calcCurrentFromActivePower(input.phase, voltage, activePowerKw, pf);
  } else {
    currentA = primary;
    activePowerKw = (kPhase * voltage * currentA * pf) / 1000;
  }

  const apparentPowerKva = activePowerKw / pf;
  const sinPhi = Math.sqrt(Math.max(0, 1 - pf * pf));
  const reactivePowerKvar = apparentPowerKva * sinPhi;

  if (pf < 0.7) {
    alerts.push({
      id: "low-power-factor",
      level: "warn",
      title: `功率因数偏低（cosφ = ${formatElectricianNumber(pf, 2)} < 0.70）`,
      detail: "无功电流占比较大、线路损耗与设备视在容量占用偏高，建议前往「功率因数与无功补偿」核算电容补偿容量。",
    });
  }

  if (input.phase === "single" && currentA > 63) {
    alerts.push({
      id: "single-over-63a",
      level: "warn",
      title: `单相计算电流超过 63 A（Ib = ${formatElectricianNumber(currentA, 2)} A）`,
      detail: "大容量单相回路易引起中性线偏载与电压跌落，建议改用三相 380V 均衡供电并核对进线条件。",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "ac-power-ok",
      level: "ok",
      title: `估算完成：Ib = ${formatElectricianNumber(currentA, 2)} A，S = ${formatElectricianNumber(apparentPowerKva, 2)} kVA`,
      detail: `无功需求 Q = ${formatElectricianNumber(reactivePowerKvar, 2)} kvar；建议继续核对导线参考载流量与断路器额定电流。`,
    });
  }

  return {
    valid: true,
    activePowerKw: roundTo(activePowerKw, 3),
    currentA: roundTo(currentA, 3),
    apparentPowerKva: roundTo(apparentPowerKva, 3),
    reactivePowerKvar: roundTo(reactivePowerKvar, 3),
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 2. 配电箱负荷汇总（load-demand-summary）
// ============================================================================

export interface LoadCircuitInput {
  readonly id: string;
  readonly name: string;
  readonly powerKw: number;
  readonly demandFactor: number;
  readonly powerFactor: number;
}

export interface LoadDemandInput {
  readonly phase: PhaseMode;
  readonly voltageV: number;
  readonly simultaneityFactor: number;
  readonly circuits: readonly LoadCircuitInput[];
}

export interface LoadCircuitRow {
  readonly id: string;
  readonly name: string;
  readonly installedKw: number;
  readonly demandFactor: number;
  readonly powerFactor: number;
  readonly calculatedKw: number;
  readonly calculatedKvar: number;
  readonly calculatedKva: number;
}

export interface LoadDemandResult {
  readonly valid: boolean;
  readonly installedPowerKw: number | null;
  readonly calculatedActiveKw: number | null;
  readonly calculatedReactiveKvar: number | null;
  readonly calculatedApparentKva: number | null;
  readonly equivalentPowerFactor: number | null;
  readonly overallDemandFactor: number | null;
  readonly totalCurrentA: number | null;
  readonly circuits: readonly LoadCircuitRow[];
  readonly unbalanceScopeNote: string;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

const UNBALANCE_SCOPE_NOTE =
  "本汇总采用需要系数法按平衡等效计算；若单相大功率设备集中挂接于同一相，严重三相不平衡未建模，现场须分相均衡配线并核算最大相电流。";

export const LOAD_DEMAND_PRESETS: readonly PresetItem<LoadDemandInput>[] = [
  {
    id: "residential-3br",
    label: "住宅三室配电箱",
    tag: "单相 220V · KΣ 0.80",
    note: "典型三居室照明、插座、厨卫与空调分路配置",
    data: {
      phase: "single",
      voltageV: 220,
      simultaneityFactor: 0.8,
      circuits: [
        { id: "r-light", name: "全屋照明", powerKw: 1.2, demandFactor: 0.8, powerFactor: 0.9 },
        { id: "r-socket", name: "普通插座", powerKw: 3, demandFactor: 0.5, powerFactor: 0.95 },
        { id: "r-kitchen", name: "厨房专用插座", powerKw: 4.5, demandFactor: 0.7, powerFactor: 0.98 },
        { id: "r-bath", name: "卫生间浴霸/热水器", powerKw: 3.5, demandFactor: 0.8, powerFactor: 0.98 },
        { id: "r-ac", name: "客厅柜机与卧室空调", powerKw: 5.5, demandFactor: 0.75, powerFactor: 0.85 },
      ],
    },
  },
  {
    id: "small-shop-office",
    label: "小型商铺办公",
    tag: "三相 380V · KΣ 0.85",
    note: "临街商铺/小型办公室照明、办公设备与多联机空调",
    data: {
      phase: "three",
      voltageV: 380,
      simultaneityFactor: 0.85,
      circuits: [
        { id: "s-light", name: "门店照明与招牌", powerKw: 3.6, demandFactor: 0.9, powerFactor: 0.92 },
        { id: "s-it", name: "办公电脑与网络", powerKw: 6, demandFactor: 0.75, powerFactor: 0.9 },
        { id: "s-hvac", name: "商用空调机组", powerKw: 14, demandFactor: 0.8, powerFactor: 0.85 },
        { id: "s-pantry", name: "茶水间电器", powerKw: 4.5, demandFactor: 0.65, powerFactor: 0.98 },
        { id: "s-backup", name: "展示设备插座", powerKw: 4, demandFactor: 0.5, powerFactor: 0.9 },
      ],
    },
  },
  {
    id: "small-workshop",
    label: "小型加工车间",
    tag: "三相 380V · KΣ 0.80",
    note: "机械加工设备、空压机、排风与检修电焊综合负荷",
    data: {
      phase: "three",
      voltageV: 380,
      simultaneityFactor: 0.8,
      circuits: [
        { id: "w-mach", name: "加工主机组", powerKw: 22, demandFactor: 0.7, powerFactor: 0.82 },
        { id: "w-comp", name: "空压机系统", powerKw: 11, demandFactor: 0.8, powerFactor: 0.84 },
        { id: "w-fan", name: "排风除尘风机", powerKw: 5.5, demandFactor: 0.85, powerFactor: 0.85 },
        { id: "w-light", name: "车间工位照明", powerKw: 3, demandFactor: 0.9, powerFactor: 0.92 },
        { id: "w-weld", name: "检修插座与焊机", powerKw: 8, demandFactor: 0.45, powerFactor: 0.75 },
      ],
    },
  },
  {
    id: "single-over-63a-demo",
    label: "大户单相超 63 A 演示",
    tag: "单相超限提醒",
    note: "全电厨卫叠加集中空调触发单相 63 A 进线改三相提醒",
    data: {
      phase: "single",
      voltageV: 220,
      simultaneityFactor: 0.85,
      circuits: [
        { id: "d-kitchen", name: "全电厨房（电磁炉+蒸烤箱）", powerKw: 9.5, demandFactor: 0.8, powerFactor: 0.98 },
        { id: "d-heater", name: "即热电热水器", powerKw: 6.5, demandFactor: 0.85, powerFactor: 1 },
        { id: "d-ac", name: "全屋风管机与分体空调", powerKw: 7.5, demandFactor: 0.8, powerFactor: 0.85 },
      ],
    },
  },
];

/**
 * 按需要系数法汇总配电箱多支路设备功率、计算有功/无功/视在功率与总进线电流。
 */
export function solveLoadDemandSummary(input: LoadDemandInput): LoadDemandResult {
  const alerts: ElectricianAlert[] = [];

  const voltage = parsePositiveNumber(input.voltageV);
  const kSigma = parsePowerFactor(input.simultaneityFactor);

  if (voltage === null) {
    alerts.push({
      id: "invalid-voltage",
      level: "danger",
      title: "进线电压无效",
      detail: "进线电压必须大于 0 V（常规单相 220 V / 三相 380 V）。",
    });
  }

  if (kSigma === null) {
    alerts.push({
      id: "invalid-k-sigma",
      level: "danger",
      title: "同时系数 KΣ 越界",
      detail: "同时系数 KΣ 必须在 (0, 1] 区间内，常规配电箱取 0.70–0.90。",
    });
  }

  if (input.circuits.length === 0) {
    alerts.push({
      id: "empty-circuits",
      level: "danger",
      title: "至少保留 1 条支路",
      detail: "请添加配电支路或选用上方工程模板，以便汇总总计算负荷。",
    });
  }

  const rows: LoadCircuitRow[] = [];
  let sumInstalledKw = 0;
  let sumActiveKw = 0;
  let sumReactiveKvar = 0;
  let hasRowError = false;

  input.circuits.forEach((circuit, index) => {
    const label = circuit.name.trim() || `第 ${index + 1} 路`;
    const p = parseNonNegativeNumber(circuit.powerKw);
    const kx = parsePowerFactor(circuit.demandFactor);
    const pf = parsePowerFactor(circuit.powerFactor);

    if (p === null || kx === null || pf === null) {
      hasRowError = true;
      alerts.push({
        id: `invalid-circuit-${circuit.id}`,
        level: "danger",
        title: `支路「${label}」参数无效`,
        detail: "额定功率 Pe 须为 ≥ 0 的数值，需要系数 Kx 与功率因数 cosφ 须在 (0, 1] 范围内。",
      });
      return;
    }

    const pc = p * kx;
    const qc = pc * tanPhiFromCos(pf);
    const sc = pc / pf;

    sumInstalledKw += p;
    sumActiveKw += pc;
    sumReactiveKvar += qc;

    rows.push({
      id: circuit.id,
      name: label,
      installedKw: roundTo(p, 3),
      demandFactor: kx,
      powerFactor: pf,
      calculatedKw: roundTo(pc, 3),
      calculatedKvar: roundTo(qc, 3),
      calculatedKva: roundTo(sc, 3),
    });
  });

  if (!hasRowError && input.circuits.length > 0 && sumInstalledKw <= 0) {
    alerts.push({
      id: "zero-installed-power",
      level: "danger",
      title: "总设备容量必须大于 0 kW",
      detail: "请至少为一条支路填写大于 0 的额定功率 Pe。",
    });
  }

  if (voltage === null || kSigma === null || input.circuits.length === 0 || hasRowError || sumInstalledKw <= 0) {
    return {
      valid: false,
      installedPowerKw: null,
      calculatedActiveKw: null,
      calculatedReactiveKvar: null,
      calculatedApparentKva: null,
      equivalentPowerFactor: null,
      overallDemandFactor: null,
      totalCurrentA: null,
      circuits: [],
      unbalanceScopeNote: UNBALANCE_SCOPE_NOTE,
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const calculatedActiveKw = sumActiveKw * kSigma;
  const calculatedReactiveKvar = sumReactiveKvar * kSigma;
  const calculatedApparentKva = Math.hypot(calculatedActiveKw, calculatedReactiveKvar);
  const equivalentPowerFactor =
    calculatedApparentKva > 0 ? calculatedActiveKw / calculatedApparentKva : 1;
  const overallDemandFactor = calculatedActiveKw / sumInstalledKw;
  const totalCurrentA =
    (calculatedApparentKva * 1000) / (phaseMultiplier(input.phase) * voltage);

  if (input.phase === "single" && totalCurrentA > 63) {
    alerts.push({
      id: "single-over-63a",
      level: "warn",
      title: `单相总进线计算电流超过 63 A（Ib = ${formatElectricianNumber(totalCurrentA, 2)} A）`,
      detail: "依据住宅与民用配电惯例，单相进线超过 63 A 易造成严重电网偏相与压降，建议申请改用三相 380V 进线并分相均衡分配。",
    });
  }

  if (equivalentPowerFactor < 0.7) {
    alerts.push({
      id: "low-eq-pf",
      level: "warn",
      title: `等效总功率因数偏低（cosφ = ${formatElectricianNumber(equivalentPowerFactor, 2)} < 0.70）`,
      detail: "感性无功占比高，建议在总箱或集中动力点配置无功补偿装置。",
    });
  }

  alerts.push({
    id: "unbalance-scope",
    level: "ok",
    title: `汇总完成（${rows.length} 条支路，等效 Kx = ${formatElectricianNumber(overallDemandFactor, 2)}）`,
    detail: UNBALANCE_SCOPE_NOTE,
  });

  return {
    valid: true,
    installedPowerKw: roundTo(sumInstalledKw, 3),
    calculatedActiveKw: roundTo(calculatedActiveKw, 3),
    calculatedReactiveKvar: roundTo(calculatedReactiveKvar, 3),
    calculatedApparentKva: roundTo(calculatedApparentKva, 3),
    equivalentPowerFactor: roundTo(equivalentPowerFactor, 3),
    overallDemandFactor: roundTo(overallDemandFactor, 3),
    totalCurrentA: roundTo(totalCurrentA, 3),
    circuits: rows,
    unbalanceScopeNote: UNBALANCE_SCOPE_NOTE,
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}

// ============================================================================
// 3. 功率因数与无功补偿（power-factor-compensation）
// ============================================================================

export const TARGET_PF_PRESETS = [0.9, 0.92, 0.95] as const;

export interface PowerFactorInput {
  readonly activePowerKw: number;
  readonly currentCosPhi: number;
  readonly targetCosPhi: number;
  readonly phase: PhaseMode;
  readonly voltageV: number;
  readonly hasHarmonicSource: boolean;
}

export interface PowerFactorResult {
  readonly valid: boolean;
  readonly requiredQcKvar: number | null;
  readonly suggestedStepKvar: number | null;
  readonly beforeCurrentA: number | null;
  readonly afterCurrentA: number | null;
  readonly beforeApparentKva: number | null;
  readonly afterApparentKva: number | null;
  readonly currentReductionPct: number | null;
  readonly lineLossReductionPct: number | null;
  readonly alerts: readonly ElectricianAlert[];
  readonly overallSeverity: AlertLevel;
}

export const POWER_FACTOR_PRESETS: readonly PresetItem<PowerFactorInput>[] = [
  {
    id: "factory-092",
    label: "常规工业配电补偿",
    tag: "0.75 → 0.92",
    note: "120 kW 感性动力配电柜按国标 0.92 考核目标估算",
    data: {
      activePowerKw: 120,
      currentCosPhi: 0.75,
      targetCosPhi: 0.92,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: false,
    },
  },
  {
    id: "hvac-095",
    label: "商用空调水泵机组",
    tag: "0.78 → 0.95",
    note: "80 kW 制冷站/水泵群补偿至 0.95 高功率因数",
    data: {
      activePowerKw: 80,
      currentCosPhi: 0.78,
      targetCosPhi: 0.95,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: false,
    },
  },
  {
    id: "vfd-harmonic",
    label: "变频器/整流谐波车间",
    tag: "含谐波源 · 调谐电抗",
    note: "存在非线性谐波负荷时，补偿柜须串接 7% 或 14% 调谐电抗器",
    data: {
      activePowerKw: 160,
      currentCosPhi: 0.72,
      targetCosPhi: 0.92,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: true,
    },
  },
  {
    id: "overcomp-demo",
    label: "过补偿风险演示",
    tag: "目标 0.99 > 0.98",
    note: "目标功率因数过高时，轻载容易出现容性无功倒送与端电压升高",
    data: {
      activePowerKw: 100,
      currentCosPhi: 0.88,
      targetCosPhi: 0.99,
      phase: "three",
      voltageV: 380,
      hasHarmonicSource: false,
    },
  },
];

/**
 * 计算无功补偿所需电容器容量 Qc (kvar)、补偿前后电流与线损降幅百分比。
 */
export function solvePowerFactorCompensation(input: PowerFactorInput): PowerFactorResult {
  const alerts: ElectricianAlert[] = [];

  const activePowerKw = parsePositiveNumber(input.activePowerKw);
  const voltage = parsePositiveNumber(input.voltageV);
  const pf1 = parsePowerFactor(input.currentCosPhi);
  const pf2 = parsePowerFactor(input.targetCosPhi);

  if (activePowerKw === null) {
    alerts.push({
      id: "invalid-power",
      level: "danger",
      title: "有功功率必须大于 0 kW",
      detail: "请输入有效的计算有功功率 P（kW），以便核算所需无功补偿容量。",
    });
  }

  if (voltage === null) {
    alerts.push({
      id: "invalid-voltage",
      level: "danger",
      title: "系统电压无效",
      detail: "系统额定电压必须大于 0 V（常规三相 380 V 或单相 220 V）。",
    });
  }

  if (pf1 === null || pf2 === null) {
    alerts.push({
      id: "invalid-pf",
      level: "danger",
      title: "功率因数越界",
      detail: "补偿前 cosφ1 与目标 cosφ2 均必须在 (0, 1] 范围内。",
    });
  }

  if (activePowerKw === null || voltage === null || pf1 === null || pf2 === null) {
    return {
      valid: false,
      requiredQcKvar: null,
      suggestedStepKvar: null,
      beforeCurrentA: null,
      afterCurrentA: null,
      beforeApparentKva: null,
      afterApparentKva: null,
      currentReductionPct: null,
      lineLossReductionPct: null,
      alerts,
      overallSeverity: overallAlertSeverity(alerts),
    };
  }

  const beforeApparentKva = activePowerKw / pf1;
  const beforeCurrentA = calcCurrentFromActivePower(input.phase, voltage, activePowerKw, pf1);

  const effectiveTargetPf = pf2 > pf1 ? pf2 : pf1;
  const requiredQcKvar =
    pf2 > pf1 ? activePowerKw * (tanPhiFromCos(pf1) - tanPhiFromCos(pf2)) : 0;
  const suggestedStepKvar = requiredQcKvar > 0 ? Math.ceil(requiredQcKvar / 5) * 5 : 0;
  const afterApparentKva = activePowerKw / effectiveTargetPf;
  const afterCurrentA = calcCurrentFromActivePower(
    input.phase,
    voltage,
    activePowerKw,
    effectiveTargetPf,
  );

  const ratio = pf1 / effectiveTargetPf;
  const currentReductionPct = pf2 > pf1 ? (1 - ratio) * 100 : 0;
  const lineLossReductionPct = pf2 > pf1 ? (1 - ratio * ratio) * 100 : 0;

  if (pf2 <= pf1) {
    alerts.push({
      id: "target-not-higher",
      level: "warn",
      title: `目标功率因数未高于当前值（cosφ2 = ${formatElectricianNumber(pf2, 2)} ≤ cosφ1 = ${formatElectricianNumber(pf1, 2)}）`,
      detail: "当前无需投入额外无功补偿（Qc = 0 kvar）；若目标值为提升功率因数，请调高 cosφ2。",
    });
  }

  if (pf2 > 0.98) {
    alerts.push({
      id: "overcompensation-risk",
      level: "warn",
      title: `目标 cosφ2 = ${formatElectricianNumber(pf2, 2)} > 0.98，存在过补偿与端电压抬升风险`,
      detail: "轻载或负荷切除时易呈容性过补偿，引发电网电压升高及无功倒送考核；工程一般按 0.90–0.95 整定。",
    });
  }

  if (pf1 < 0.7) {
    alerts.push({
      id: "low-pf1",
      level: "warn",
      title: `补偿前功率因数偏低（cosφ1 = ${formatElectricianNumber(pf1, 2)} < 0.70）`,
      detail: "设备无功需求大、供电效率低，建议核查是否存在大电机长期空载或分散就地补偿不足。",
    });
  }

  if (input.hasHarmonicSource) {
    alerts.push({
      id: "harmonic-reactor-required",
      level: "warn",
      title: "含变频器/整流谐波源：须串接调谐电抗器",
      detail: "纯电力电容器直接并网易与系统感抗发生谐波谐振放大，须按谐波次数选配 7% 或 14% 串联电抗器，并核实电容器耐压等级。",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "pf-comp-ok",
      level: "ok",
      title: `建议净补偿容量 Qc = ${formatElectricianNumber(requiredQcKvar, 2)} kvar`,
      detail: `视在电流由 ${formatElectricianNumber(beforeCurrentA, 2)} A 降至 ${formatElectricianNumber(afterCurrentA, 2)} A，理论线损降低约 ${formatElectricianNumber(lineLossReductionPct, 1)}%（若现场存在变频器等谐波源，须配置串联调谐电抗器）。`,
    });
  }

  return {
    valid: true,
    requiredQcKvar: roundTo(requiredQcKvar, 3),
    suggestedStepKvar,
    beforeCurrentA: roundTo(beforeCurrentA, 3),
    afterCurrentA: roundTo(afterCurrentA, 3),
    beforeApparentKva: roundTo(beforeApparentKva, 3),
    afterApparentKva: roundTo(afterApparentKva, 3),
    currentReductionPct: roundTo(currentReductionPct, 3),
    lineLossReductionPct: roundTo(lineLossReductionPct, 3),
    alerts,
    overallSeverity: overallAlertSeverity(alerts),
  };
}
