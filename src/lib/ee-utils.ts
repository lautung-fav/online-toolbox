// 电子工程共享纯函数库。
// 语义对齐本地版 ee-toolbox/app.js 的共享引擎（§2.1 parseSI / §2.2 formatSI），
// 后续 ticket 的 E 系列取值、色环映射等继续并入本文件，保持 lib 纯函数、可在 node 环境测试。

// ---------- SI 工程记数 ----------

// 词头乘数表（唯一数据源，unit 工具的 select 选项按需取其子集）：
// k 与 K 同为 1e3、u/U/n/N/p/P 大小写并存；
// R/r（小数点简写）与 F/H/V/A/W/S（末尾单位）乘数为 1。
export const SI_PREFIX_MULTIPLIERS: Record<string, number> = {
  T: 1e12,
  G: 1e9,
  M: 1e6,
  k: 1e3,
  K: 1e3,
  "": 1,
  m: 1e-3,
  u: 1e-6,
  U: 1e-6,
  n: 1e-9,
  N: 1e-9,
  p: 1e-12,
  P: 1e-12,
  R: 1,
  r: 1,
  F: 1,
  H: 1,
  V: 1,
  A: 1,
  W: 1,
  S: 1,
};

// formatSI 词头阶梯：10^-12 … 10^12，T 封顶不升（也是词头换算 select 选项的唯一数据源）。
export const SI_PREFIXES: readonly { p: string; e: number }[] = [
  { p: "T", e: 12 },
  { p: "G", e: 9 },
  { p: "M", e: 6 },
  { p: "k", e: 3 },
  { p: "", e: 0 },
  { p: "m", e: -3 },
  { p: "µ", e: -6 },
  { p: "n", e: -9 },
  { p: "p", e: -12 },
];

function trimNum(value: string): string {
  if (/[eE]/u.test(value)) return value;
  return value.includes(".") ? value.replace(/0+$/u, "").replace(/\.$/u, "") : value;
}

/**
 * SI 工程写法 → 数值：4k7 / 0R1 / 100n / 1M5 / 10mV / 4.7kΩ / 1e-6。
 * 非法输入一律返回 NaN，永不抛异常。
 */
export function parseSI(raw: string | null | undefined): number {
  if (raw === null || raw === undefined) return Number.NaN;
  let text = String(raw).trim().replace(/\s+/gu, "").replace(/[µμ]/gu, "u");
  if (!text) return Number.NaN;
  // 剥离末尾单位词（大小写不敏感；本地版副作用：5s → 5 保留）
  text = text.replace(/(?:ohm|Ω|Hz|F|H|V|A|W|S|s)$/iu, "");
  // 2R2 / 0R1 小数点简写
  const decimal = text.match(/^(\d+)[Rr](\d+)$/u);
  if (decimal) text = `${decimal[1]}.${decimal[2]}`;
  const match = text.match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)([TGMkKmuUnnpPRAWFVHS]?)(\d?)$/u);
  if (!match) return Number.NaN;
  const multiplier = Object.prototype.hasOwnProperty.call(SI_PREFIX_MULTIPLIERS, match[2]) ? SI_PREFIX_MULTIPLIERS[match[2]] : Number.NaN;
  if (!Number.isFinite(multiplier)) return Number.NaN;
  let value = Number.parseFloat(match[1]) * multiplier;
  // 中点写法：4k7 → 4*1e3 + 7*1e3/10
  if (match[3]) value += Number.parseInt(match[3], 10) * multiplier / 10 ** match[3].length;
  return value;
}

/** 数值 → 工程记数（如 4.7 kΩ / 100 nF），默认 4 位有效数字。 */
export function formatSI(value: number, unit = "", sig = 4): string {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return `0 ${unit}`;
  const abs = Math.abs(value);
  let prefix = SI_PREFIXES[SI_PREFIXES.length - 1];
  for (const candidate of SI_PREFIXES) {
    if (abs >= 10 ** candidate.e) {
      prefix = candidate;
      break;
    }
  }
  let mantissa = value / 10 ** prefix.e;
  let text = trimNum(String(Number(mantissa.toPrecision(sig))));
  if (Math.abs(Number.parseFloat(text)) >= 1000 && prefix.p !== "T") {
    prefix = SI_PREFIXES[SI_PREFIXES.indexOf(prefix) - 1] || prefix;
    mantissa = value / 10 ** prefix.e;
    text = trimNum(String(Number(mantissa.toPrecision(sig))));
  }
  return `${text} ${prefix.p}${unit}`;
}

/**
 * 数值 → 指定位有效数字的普通写法（不用科学计数法，去尾零）；
 * 本地版 units.html 的「换算结果」行使用 toPrecision(6) + trimNum，非有限值返回 “—”。
 */
export function formatSignificant(value: number, sig = 6): string {
  if (!Number.isFinite(value)) return "—";
  return trimNum(String(Number(value.toPrecision(sig))));
}

/** 比例 → 百分比字符串（分压比等），非有限值返回 “—”。 */
export function formatPercent(value: number, digits = 2): string {
  return Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : "—";
}

// ---------- 欧姆定律 ----------

export interface ToolRow {
  label: string;
  value: string;
}

export interface ToolNote {
  text: string;
  warn: boolean;
}

export interface OhmInputs {
  v: string;
  i: string;
  r: string;
  p: string;
}

export interface OhmResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * 欧姆定律：任意两个量求其余两个；≥3 个输入时做 2% 容差一致性检查。
 * 语义对齐本地版 toolOhm（app.js:139-183）。
 */
export function solveOhm(inputs: OhmInputs): OhmResult {
  const parsed: Record<string, number | undefined> = {
    V: parseSI(inputs.v),
    I: parseSI(inputs.i),
    R: parseSI(inputs.r),
    P: parseSI(inputs.p),
  };
  const given: Record<string, number> = {};
  for (const key of ["V", "I", "R", "P"]) {
    const value = parsed[key];
    if (value !== undefined && Number.isFinite(value)) given[key] = value;
  }

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  if (Object.keys(given).length < 2) {
    return { rows, notes: [{ text: "请至少输入两个量（支持 4k7 / 100n / 2R2 等写法）。", warn: false }] };
  }

  let vc: number;
  let ic: number;
  let rc: number;
  let pc: number;
  if ("V" in given && "I" in given) {
    vc = given.V; ic = given.I; rc = vc / ic; pc = vc * ic;
  } else if ("V" in given && "R" in given) {
    vc = given.V; rc = given.R; ic = vc / rc; pc = vc * vc / rc;
  } else if ("I" in given && "R" in given) {
    ic = given.I; rc = given.R; vc = ic * rc; pc = ic * ic * rc;
  } else if ("V" in given && "P" in given) {
    vc = given.V; pc = given.P; ic = pc / vc; rc = vc * vc / pc;
  } else if ("I" in given && "P" in given) {
    ic = given.I; pc = given.P; vc = pc / ic; rc = pc / (ic * ic);
  } else {
    rc = given.R; pc = given.P; vc = Math.sqrt(pc * rc); ic = Math.sqrt(pc / rc);
  }

  const metrics: { label: string; unit: string; value?: number; calc: number }[] = [
    { label: "电压 V", unit: "V", value: given.V, calc: vc },
    { label: "电流 I", unit: "A", value: given.I, calc: ic },
    { label: "电阻 R", unit: "Ω", value: given.R, calc: rc },
    { label: "功率 P", unit: "W", value: given.P, calc: pc },
  ];
  for (const metric of metrics) {
    if (metric.value !== undefined) {
      rows.push({ label: `${metric.label}（输入）`, value: formatSI(metric.value, metric.unit) });
      continue;
    }
    if (!Number.isFinite(metric.calc)) {
      notes.push({ text: `${metric.label} 无法计算（除以零或输入无效）。`, warn: true });
      continue;
    }
    rows.push({ label: `${metric.label}（计算）`, value: formatSI(metric.calc, metric.unit) });
  }

  // ≥3 个输入时做一致性检查（2% 容差）
  if (Object.keys(given).length >= 3) {
    for (const metric of metrics) {
      if (metric.value === undefined || !Number.isFinite(metric.calc) || metric.calc === 0) continue;
      if (Math.abs(metric.value - metric.calc) / Math.abs(metric.calc) > 0.02) {
        notes.push({
          warn: true,
          text: `⚠ 输入的 ${metric.label}（${formatSI(metric.value)}）与由其余量推算的值（${formatSI(metric.calc)}）偏差超过 2%，请检查。`,
        });
      }
    }
  }

  return { rows, notes };
}

// ---------- E 系列标准值（本票供分压建议使用；后续 eseries/色环 ticket 继续并入） ----------

export const E6: readonly number[] = [1.0, 1.5, 2.2, 3.3, 4.7, 6.8];
export const E12: readonly number[] = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
export const E24: readonly number[] = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0,
  3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];

export const SERIES_TOLERANCE: Readonly<Record<number, string>> = {
  6: "±20%",
  12: "±10%",
  24: "±5%",
  48: "±2%",
  96: "±1%",
  192: "±0.5%",
};

/** E 系列基准值：n ≤ 24 查表，否则生成 10^(k/n)（3 位有效）。 */
export function seriesBase(n: number): readonly number[] {
  if (n <= 24) return ({ 6: E6, 12: E12, 24: E24 })[n] as readonly number[];
  return Array.from({ length: n }, (_, k) => Number((10 ** (k / n)).toPrecision(3)));
}

/** 十进制展开：bases × 10^d 覆盖 [min, max]（0.999/1.001 容差），升序返回。 */
export function decadeExpand(bases: readonly number[], min: number, max: number): number[] {
  const out: number[] = [];
  const d0 = Math.floor(Math.log10(min));
  const d1 = Math.ceil(Math.log10(max));
  for (let d = d0; d <= d1; d += 1) {
    for (const base of bases) {
      const value = base * 10 ** d;
      if (value >= min * 0.999 && value <= max * 1.001) out.push(value);
    }
  }
  return out.sort((a, b) => a - b);
}

/** 找 ≥ 目标的最近标称值（1e-9 相对容差内视为相等）；越界回落末位。 */
export function nearestAbove(values: readonly number[], target: number): number {
  for (const value of values) if (value >= target * (1 - 1e-9)) return value;
  return values[values.length - 1];
}

// ---------- 分压 / 反馈 ----------

export type DividerMode = "out" | "r2" | "ldo";

export interface DividerInputs {
  vin: string;
  r1: string;
  r2: string;
  vout: string;
  vref: string;
  r2b: string;
}

export interface DividerPair {
  r1: number;
  r2: number;
  ratio: number;
  error: number;
}

export interface DividerResult {
  rows: ToolRow[];
  notes: ToolNote[];
  suggestions: DividerPair[];
}

/** E24 组合建议：穷举 1k–1M 两两组合，按 |比例−目标|/目标 升序取前 N。 */
export function bestDividerPairs(target: number, topN = 5): DividerPair[] {
  const values = decadeExpand(E24, 1e3, 1e6);
  const all: DividerPair[] = [];
  for (const r1 of values) {
    for (const r2 of values) {
      const ratio = r2 / (r1 + r2);
      all.push({ r1, r2, ratio, error: Math.abs(ratio - target) / target });
    }
  }
  all.sort((a, b) => a.error - b.error);
  return all.slice(0, topN);
}

/**
 * 分压/反馈网络：out（已知 R1/R2 求输出）/ r2（已知目标 Vout 求 R2，配 E24 取整）/
 * ldo（LDO 反馈分压求 R1，配 E96 上下取）。语义对齐本地版 toolDivider（app.js:199-271）。
 */
export function solveDivider(mode: DividerMode, inputs: DividerInputs): DividerResult {
  const vin = parseSI(inputs.vin);
  const r1 = parseSI(inputs.r1);
  const r2 = parseSI(inputs.r2);
  const vout = parseSI(inputs.vout);
  const vref = parseSI(inputs.vref);
  const r2b = parseSI(inputs.r2b);

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  let ratio = Number.NaN;

  if (mode === "out") {
    if (Number.isFinite(vin) && Number.isFinite(r1) && Number.isFinite(r2) && r1 + r2 > 0) {
      const vo = vin * r2 / (r1 + r2);
      ratio = vo / vin;
      rows.push({ label: "输出电压 Vout", value: formatSI(vo, "V", 5) });
      rows.push({ label: "分压比 Vout/Vin", value: formatPercent(ratio) });
      rows.push({ label: "流过电流", value: formatSI(vin / (r1 + r2), "A") });
      rows.push({ label: "总功耗", value: formatSI(vin * vin / (r1 + r2), "W") });
    } else {
      notes.push({ text: "请输入 Vin、R1、R2。", warn: false });
    }
  } else if (mode === "r2") {
    if (Number.isFinite(vin) && Number.isFinite(r1) && Number.isFinite(vout)) {
      if (vout >= vin) {
        notes.push({ text: "⚠ 目标输出需低于输入电压。", warn: true });
      } else if (vout <= 0) {
        notes.push({ text: "目标输出需大于 0。", warn: true });
      } else {
        const r2n = r1 * vout / (vin - vout);
        ratio = vout / vin;
        rows.push({ label: "R2 精确值", value: formatSI(r2n, "Ω", 5) });
        const pick = nearestAbove(decadeExpand(E24, 1, 1e7), r2n);
        rows.push({ label: "≥ 精确值的最近 E24", value: formatSI(pick, "Ω") });
        rows.push({ label: "用该 E24 时的 Vout", value: formatSI(vin * pick / (r1 + pick), "V", 4) });
      }
    } else {
      notes.push({ text: "请输入 Vin、R1 与目标 Vout。", warn: false });
    }
  } else if (Number.isFinite(vout) && Number.isFinite(vref) && Number.isFinite(r2b) && vout > vref && vref > 0) {
    const r1n = r2b * (vout - vref) / vref;
    ratio = vref / vout;
    rows.push({ label: "R1（上臂）精确值", value: formatSI(r1n, "Ω", 5) });
    rows.push({ label: "分压比 R1/R2", value: (r1n / r2b).toFixed(3) });
    const e96 = decadeExpand(seriesBase(96), 100, 1e7);
    const below = [...e96].reverse().find((value) => value <= r1n) || e96[0];
    const above = nearestAbove(e96, r1n);
    for (const [tag, resistor] of [["E96 向下取", below], ["E96 向上取", above]] as const) {
      const vo = vref * (1 + resistor / r2b);
      rows.push({
        label: `${tag}：${formatSI(resistor, "Ω")} → Vout`,
        value: `${formatSI(vo, "V", 4)}（误差 ${formatPercent(Math.abs(vo - vout) / vout)}）`,
      });
    }
    notes.push({ text: "输出精度同时受 Vref 精度影响；上臂静态电流 ≈ Vref/R2。", warn: false });
  } else {
    notes.push({ text: "请输入目标 Vout、Vref（Vout > Vref）与反馈下臂 R2。", warn: false });
  }

  const suggestions = Number.isFinite(ratio) && ratio > 0 && ratio < 1 ? bestDividerPairs(ratio, 5) : [];
  return { rows, notes, suggestions };
}

// ---------- LED 限流电阻 ----------

export interface LedInputs {
  vs: string;
  /** Vf 下拉取值："1.2"…/"3.2" 预设，或 "custom" 表示用 vfCustom。 */
  vfPreset: string;
  vfCustom: string;
  count: string;
  current: string;
}

export interface LedResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * LED 限流：R = (Vs − N·Vf) / If，推荐不小于精确值的最接近 E24 标称（保证电流不超标）。
 * 语义对齐本地版 toolLed（app.js:274-304）：电阻功耗按目标电流 If²·R精确 计。
 */
export function solveLed(inputs: LedInputs): LedResult {
  const vs = parseSI(inputs.vs);
  const vf = inputs.vfPreset === "custom" ? parseSI(inputs.vfCustom) : Number.parseFloat(inputs.vfPreset);
  const count = Number.parseInt(inputs.count, 10) || 1;
  const ifd = parseSI(inputs.current);

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  if (Number.isFinite(vs) && Number.isFinite(vf) && Number.isFinite(ifd) && vf > 0 && ifd > 0) {
    const vLed = count * vf;
    const head = vs - vLed;
    if (head <= 0) {
      notes.push({
        warn: true,
        text: `⚠ 电源电压不足：${count} 颗 LED 串联需 Vs ≥ ${formatSI(vLed, "V", 3)}，当前 Vs = ${formatSI(vs, "V", 3)}。`,
      });
    } else {
      const rExact = head / ifd;
      const pick = nearestAbove(decadeExpand(E24, 1, 1e7), rExact);
      rows.push({ label: "限流电阻精确值", value: formatSI(rExact, "Ω", 5) });
      rows.push({ label: "推荐标称（E24，电流不超）", value: formatSI(pick, "Ω") });
      rows.push({ label: "实际电流（用标称值）", value: formatSI(head / pick, "A", 3) });
      rows.push({ label: "电阻功耗", value: formatSI(ifd * ifd * rExact, "W") });
      rows.push({ label: "LED 总压降", value: formatSI(vLed, "V", 3) });
      rows.push({ label: "LED 总功耗", value: formatSI(vLed * ifd, "W") });
      rows.push({ label: "电路总功耗", value: formatSI(vs * ifd, "W") });
      notes.push({ text: "建议选 1% 精度电阻；实际电流会随 Vf 温漂与批次变化。", warn: false });
    }
  } else {
    notes.push({ text: "请输入电源电压、Vf 与工作电流。", warn: false });
  }
  return { rows, notes };
}

// ---------- 色环电阻（颜色表 + 双向换算，对齐本地 app.js:94-109、306-397） ----------

export interface BandColor {
  label: string;
  hex: string;
}

/** 10 个数字色：黑棕红橙黄绿蓝紫灰白（色值取自本地版）。 */
export const DIGIT_COLORS: readonly BandColor[] = [
  { label: "黑", hex: "#181818" },
  { label: "棕", hex: "#6d4c41" },
  { label: "红", hex: "#e53935" },
  { label: "橙", hex: "#fb8c00" },
  { label: "黄", hex: "#fdd835" },
  { label: "绿", hex: "#43a047" },
  { label: "蓝", hex: "#1e88e5" },
  { label: "紫", hex: "#8e24aa" },
  { label: "灰", hex: "#9e9e9e" },
  { label: "白", hex: "#eeeeee" },
];

export const GOLD: BandColor = { label: "金", hex: "#c9a227" };
export const SILVER: BandColor = { label: "银", hex: "#c8c8c8" };

/** 倍率环颜色：≤−2 银、−1 金、其余数字色。 */
export function multColor(exp: number): BandColor {
  return exp <= -2 ? SILVER : exp === -1 ? GOLD : DIGIT_COLORS[exp];
}

/** 公差码 → 色环；20%（无色）与未知码返回 null。 */
export function tolColor(code: number): BandColor | null {
  const table: Record<number, BandColor> = {
    0.5: DIGIT_COLORS[5],
    0.25: DIGIT_COLORS[6],
    0.1: DIGIT_COLORS[7],
    0.05: DIGIT_COLORS[8],
    1: DIGIT_COLORS[1],
    2: DIGIT_COLORS[2],
    5: GOLD,
    10: SILVER,
  };
  return table[code] ?? null;
}

/** 第 6 环温度系数：ppm/K → 数字色序号。 */
export const TC_DIGIT: Readonly<Record<number, number>> = { 100: 1, 50: 2, 15: 3, 25: 4, 10: 6, 5: 7 };

/** 倍率显示文本：×0.01 / ×0.1 / ×10^exp。 */
export function fmtMult(exp: number): string {
  return exp === -1 ? "×0.1" : exp === -2 ? "×0.01" : `×10^${exp}`;
}

export interface BandSegment {
  /** null 表示无色（20% 公差），渲染为 ghost 透明块。 */
  color: BandColor | null;
  gapBefore: boolean;
}

/** 正向色环条：数字环、倍率环（gap）、公差环（gap）、6 环温漂环（gap）。 */
export function bandListForward(
  bands: number,
  d1: number,
  d2: number,
  d3: number,
  multExp: number,
  tol: number,
  tcVal: number,
): BandSegment[] {
  const list: BandSegment[] = [];
  list.push({ color: DIGIT_COLORS[d1], gapBefore: false });
  list.push({ color: DIGIT_COLORS[d2], gapBefore: false });
  if (bands >= 5) list.push({ color: DIGIT_COLORS[d3], gapBefore: false });
  list.push({ color: multColor(multExp), gapBefore: true });
  list.push({ color: tolColor(tol), gapBefore: true });
  if (bands === 6) list.push({ color: DIGIT_COLORS[TC_DIGIT[tcVal] ?? 1], gapBefore: true });
  return list;
}

export type ValueToBandsResult = {
  digits: number[];
  mult: number;
  tol: number;
  fellBack: boolean;
  exact: number;
} | { underflow: true } | { overflow: true };

/**
 * 阻值 → 色环：digits 进位修正、5 环回落 4 环、underflow/overflow 边界。
 * 语义逐条对齐本地版 valueToBands（app.js:326-339）；非正数返回 null。
 */
export function valueToBands(val: number, bands: number, tol: number): ValueToBandsResult | null {
  if (!(val > 0)) return null;
  let digits = bands >= 5 ? 3 : 2;
  const exp0 = Math.floor(Math.log10(val));
  let mult = exp0 - (digits - 1);
  let fellBack = false;
  if (mult < -2 && digits === 3) {
    digits = 2;
    mult = exp0 - 1;
    fellBack = true;
  }
  if (mult < -2) return { underflow: true };
  let mant = Math.round(val / 10 ** (exp0 - (digits - 1)));
  if (mant >= 10 ** digits) {
    mant = Math.round(mant / 10);
    mult += 1;
  }
  if (mult > 9) return { overflow: true };
  const ds = String(mant).padStart(digits, "0").split("").map(Number);
  return { digits: ds, mult, tol, fellBack, exact: mant * 10 ** mult };
}

export interface ResistorForwardInputs {
  bandCount: string;
  d1: string;
  d2: string;
  d3: string;
  multExp: string;
  tol: string;
  tc: string;
}

export interface ResistorForwardResult {
  rows: ToolRow[];
  notes: ToolNote[];
  bands: BandSegment[];
}

/** 正向（色环 → 阻值）：语义对齐本地版 toolResistor 前半段（app.js:341-372）。 */
export function solveResistorForward(inputs: ResistorForwardInputs): ResistorForwardResult {
  const bands = Number.parseInt(inputs.bandCount, 10);
  const d1 = Number.parseInt(inputs.d1, 10);
  const d2 = Number.parseInt(inputs.d2, 10);
  const d3 = Number.parseInt(inputs.d3, 10);
  const multExp = Number.parseInt(inputs.multExp, 10);
  const tol = Number.parseFloat(inputs.tol);
  const tcVal = Number.parseInt(inputs.tc, 10);

  const base = bands === 4 ? d1 * 10 + d2 : d1 * 100 + d2 * 10 + d3;
  const val = base * 10 ** multExp;
  const lo = val * (1 - tol / 100);
  const hi = val * (1 + tol / 100);

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  rows.push({ label: "阻值", value: formatSI(val, "Ω", 5) });
  rows.push({ label: "标称范围", value: `${formatSI(lo, "Ω", 3)} ~ ${formatSI(hi, "Ω", 3)}` });
  rows.push({ label: "公差", value: `±${tol}%` });
  if (bands === 6) rows.push({ label: "温度系数", value: `${tcVal} ppm/K` });
  if (val === 0) notes.push({ text: "阻值为 0，请检查数字环。", warn: true });

  const comp = [`${DIGIT_COLORS[d1].label}(${d1})`, `${DIGIT_COLORS[d2].label}(${d2})`];
  if (bands >= 5) comp.push(`${DIGIT_COLORS[d3].label}(${d3})`);
  comp.push(`${multColor(multExp).label}(${fmtMult(multExp)})`);
  comp.push(`${tolColor(tol)?.label ?? "无色"}(±${tol}%)`);
  if (bands === 6) comp.push(`${DIGIT_COLORS[TC_DIGIT[tcVal] ?? 1].label}(${tcVal}ppm/K)`);
  rows.push({ label: "色环组成", value: comp.join(" · ") });

  return { rows, notes, bands: bandListForward(bands, d1, d2, d3, multExp, tol, tcVal) };
}

export interface BandChipView {
  color: BandColor | null;
  text: string;
}

export interface ResistorReverseResult {
  chips: BandChipView[];
  note: string;
}

/** 反向（阻值 → 色环）：语义对齐本地版 toolResistor 后半段（app.js:374-396）。 */
export function solveResistorReverse(value: string, bands: string, tol: string): ResistorReverseResult {
  const rev = parseSI(value);
  const revBands = Number.parseInt(bands, 10);
  const revTol = Number.parseFloat(tol);
  const r = valueToBands(rev, revBands, revTol);

  if (!r || "underflow" in r || "overflow" in r) {
    const note = !r
      ? "请输入有效阻值。"
      : "underflow" in r
        ? "低于色环可表示范围（4 环最低 0.1 Ω，建议用采样电阻）。"
        : "超出色环可表示范围（最高 99 × 10⁹）。";
    return { chips: [], note };
  }

  const chips: BandChipView[] = r.digits.map((digit) => ({ color: DIGIT_COLORS[digit], text: String(digit) }));
  chips.push({ color: multColor(r.mult), text: fmtMult(r.mult) });
  const tolBand = tolColor(revTol);
  chips.push({ color: tolBand, text: `±${revTol}%` });

  const drift = Math.abs(r.exact - rev) / rev;
  const note = (r.fellBack ? "（5 环无法表示该阻值，已按 4 环给出）" : "")
    + (drift > 1e-9
      ? ` 最近可表示值为 ${formatSI(r.exact, "Ω", 5)}，目标 ${formatSI(rev, "Ω", 5)}。`
      : ` 精确匹配 ${formatSI(r.exact, "Ω", 5)}。`);
  return { chips, note };
}

// ---------- E 系列查询（对齐本地 app.js:400-447） ----------

export interface E24Pair {
  a: number;
  b: number;
  /** 合成值：串联 a+b 或并联 a·b/(a+b)。 */
  v: number;
  /** 有符号误差 (v − target)/target。 */
  error: number;
}

export interface EseriesResult {
  rows: ToolRow[];
  notes: ToolNote[];
  seriesPairs: E24Pair[];
  parallelPairs: E24Pair[];
}

/** 两只 E24 串/并联逼近：10 Ω–1 M Ω 穷举 i≤j 组合，按 |v − target| 升序取前 N。 */
export function bestPairCombinations(target: number, topN = 3): { seriesPairs: E24Pair[]; parallelPairs: E24Pair[] } {
  const vals = decadeExpand(E24, 10, 1e6);
  const series: E24Pair[] = [];
  const parallel: E24Pair[] = [];
  for (let i = 0; i < vals.length; i += 1) {
    for (let j = i; j < vals.length; j += 1) {
      const a = vals[i];
      const b = vals[j];
      series.push({ a, b, v: a + b, error: (a + b - target) / target });
      parallel.push({ a, b, v: a * b / (a + b), error: (a * b / (a + b) - target) / target });
    }
  }
  const rank = (list: E24Pair[]) =>
    [...list].sort((x, y) => Math.abs(x.v - target) - Math.abs(y.v - target)).slice(0, topN);
  return { seriesPairs: rank(series), parallelPairs: rank(parallel) };
}

/**
 * E 系列查询：decade −2..8 扫 seriesBase(n) 全部值取 best/below/above，
 * 附两只 E24 串/并联逼近表。语义对齐本地版 toolEseries（app.js:400-447）。
 */
export function solveEseries(value: string, n: number): EseriesResult {
  const target = parseSI(value);
  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  let seriesPairs: E24Pair[] = [];
  let parallelPairs: E24Pair[] = [];

  if (Number.isFinite(target) && target > 0) {
    const bases = seriesBase(n);
    let below: number | null = null;
    let above: number | null = null;
    let best = { v: Number.NaN, err: Number.POSITIVE_INFINITY };
    for (let d = -2; d <= 8; d += 1) {
      for (const base of bases) {
        const v = base * 10 ** d;
        if (v <= target && (below === null || v > below)) below = v;
        if (v >= target && (above === null || v < above)) above = v;
        const err = Math.abs(v - target) / target;
        if (err < best.err) best = { v, err };
      }
    }
    rows.push({ label: "最接近的标准值", value: `${formatSI(best.v, "Ω", 5)}（误差 ${formatPercent(best.err)}）` });
    if (below !== null) rows.push({ label: "向下相邻", value: formatSI(below, "Ω", 5) });
    if (above !== null) rows.push({ label: "向上相邻", value: formatSI(above, "Ω", 5) });
    notes.push({ text: `E${n} 系列标称公差 ${SERIES_TOLERANCE[n] || "—"}；值 = 10^(k/${n})。`, warn: false });

    const pairs = bestPairCombinations(target, 3);
    seriesPairs = pairs.seriesPairs;
    parallelPairs = pairs.parallelPairs;
  } else {
    notes.push({ text: "请输入目标阻值（如 4k7）。", warn: false });
  }

  return { rows, notes, seriesPairs, parallelPairs };
}

// ---------- 电容/电感储能（对齐本地 toolEnergy，app.js:450-464） ----------

export interface EnergyInputs {
  c: string;
  v: string;
  l: string;
  i: string;
}

export interface EnergyResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * 储能：电容 ½CV² 与电荷 Q = CV，电感 ½LI²，两组独立计算、可各自留空。
 * 语义对齐本地版 toolEnergy（app.js:450-464）。
 */
export function solveEnergy(inputs: EnergyInputs): EnergyResult {
  const c = parseSI(inputs.c);
  const v = parseSI(inputs.v);
  const l = parseSI(inputs.l);
  const i = parseSI(inputs.i);

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  if (Number.isFinite(c) && Number.isFinite(v) && c > 0) {
    rows.push({ label: "电容储能 ½CV²", value: formatSI(0.5 * c * v * v, "J", 4) });
    rows.push({ label: "电容电荷 Q = CV", value: formatSI(c * v, "C", 4) });
  }
  if (Number.isFinite(l) && Number.isFinite(i) && l > 0) {
    rows.push({ label: "电感储能 ½LI²", value: formatSI(0.5 * l * i * i, "J", 4) });
  }
  if (!rows.length) notes.push({ text: "请输入 C 与 V，或 L 与 I。", warn: false });
  return { rows, notes };
}

// ---------- RC 电路（对齐本地 toolRc，app.js:466-489） ----------

export interface RcInputs {
  r: string;
  c: string;
}

export interface RcResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/** 1τ–5τ 充放电百分比表（本地版固定文案，不做计算派生）。 */
export const RC_TAU_TABLE: Readonly<{ charge: readonly string[]; discharge: readonly string[] }> = {
  charge: ["63.2%", "86.5%", "95.0%", "98.2%", "99.3%"],
  discharge: ["36.8%", "13.5%", "5.0%", "1.8%", "0.7%"],
};

/**
 * RC 电路：τ = RC、fc = 1/(2πRC)、充到 90%/放到 10% 时间 = τ·ln10。
 * 语义对齐本地版 toolRc（app.js:466-489）。
 */
export function solveRc(inputs: RcInputs): RcResult {
  const r = parseSI(inputs.r);
  const c = parseSI(inputs.c);

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  if (Number.isFinite(r) && Number.isFinite(c) && r > 0 && c > 0) {
    const tau = r * c;
    rows.push({ label: "时间常数 τ", value: formatSI(tau, "s", 4) });
    rows.push({ label: "截止频率 fc", value: formatSI(1 / (2 * Math.PI * tau), "Hz", 4) });
    rows.push({ label: "充到 90% / 放到 10% 所需时间", value: formatSI(tau * Math.LN10, "s", 4) });
    return { rows, notes };
  }
  notes.push({ text: "请输入 R 与 C（如 10k、100n）。", warn: false });
  return { rows, notes };
}

// ---------- 555 定时器（对齐本地 tool555，app.js:510-541） ----------

export type Timer555Mode = "astable" | "mono";

export interface Timer555Inputs {
  c: string;
  r1: string;
  r2: string;
  /** mono 模式的定时电阻 R。 */
  rm: string;
}

export interface Timer555Result {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * 555 定时器：astable f = 1.44/((R1+2R2)C)（t_H = 0.693(R1+R2)C、t_L = 0.693·R2·C），
 * mono t = 1.1·R·C；占空比 (R1+R2)/(R1+2R2) ≤ 50% 时警告标准接法不可达。
 * 语义对齐本地版 tool555（app.js:510-541）。
 */
export function solveTimer555(mode: Timer555Mode, inputs: Timer555Inputs): Timer555Result {
  const c = parseSI(inputs.c);
  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];

  if (mode === "astable") {
    const r1 = parseSI(inputs.r1);
    const r2 = parseSI(inputs.r2);
    if (Number.isFinite(r1) && Number.isFinite(r2) && Number.isFinite(c) && c > 0 && r1 + 2 * r2 > 0) {
      const tHigh = 0.693 * (r1 + r2) * c;
      const tLow = 0.693 * r2 * c;
      const period = tHigh + tLow;
      const duty = (r1 + r2) / (r1 + 2 * r2);
      rows.push({ label: "频率 f", value: formatSI(1 / period, "Hz", 4) });
      rows.push({ label: "周期 T", value: formatSI(period, "s", 4) });
      rows.push({ label: "占空比", value: `${(duty * 100).toFixed(1)}%` });
      rows.push({ label: "高电平时间", value: formatSI(tHigh, "s", 4) });
      rows.push({ label: "低电平时间", value: formatSI(tLow, "s", 4) });
      if (duty <= 0.5) {
        notes.push({
          warn: true,
          text: "⚠ 标准接法占空比恒 > 50%；需要 < 50% 时用二极管旁路 R2（充电仅经 R1）。",
        });
      }
    } else {
      notes.push({ text: "请输入 R1、R2、C。", warn: false });
    }
  } else {
    const r = parseSI(inputs.rm);
    if (Number.isFinite(r) && Number.isFinite(c) && r > 0 && c > 0) {
      const t = 1.1 * r * c;
      rows.push({ label: "单稳脉冲宽度 t", value: formatSI(t, "s", 4) });
      rows.push({ label: "等效频率 1/t", value: formatSI(1 / t, "Hz", 4) });
      notes.push({ text: "触发脉宽需远小于 t；t 范围受 555 型号限制（典型 µs ~ 分钟级）。", warn: false });
    } else {
      notes.push({ text: "请输入 R、C。", warn: false });
    }
  }
  return { rows, notes };
}

// ---------- PCB 走线宽度（对齐本地 toolPcb，app.js:544-571） ----------

export interface PcbTraceInputs {
  i: string;
  dt: string;
  /** 铜厚下拉原始值（"0.5" / "1" / "2" / "3"）。 */
  oz: string;
  /** "ext" 外层（默认）/ "int" 内层；其余值按外层处理。 */
  layer: string;
  /** 走线长度 mm（可选，空或 ≤0 时不输出电阻/压降/功耗）。 */
  len: string;
}

export interface PcbTraceResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * IPC-2221 最小走线宽度：I = k·ΔT^0.44·A^0.725（k 外层 0.048 / 内层 0.024），
 * 线宽 mil = 截面积/(oz·1.378)；长度有效时按 20°C 铜阻率 1.724e-8 Ω·m 算电阻/压降/功耗。
 * 语义对齐本地版 toolPcb（app.js:544-571）。
 */
export function solvePcbTrace(inputs: PcbTraceInputs): PcbTraceResult {
  const i = parseSI(inputs.i);
  const dt = parseSI(inputs.dt);
  const oz = Number.parseFloat(inputs.oz);
  const k = inputs.layer === "int" ? 0.024 : 0.048;
  const len = parseSI(inputs.len);

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];

  if (Number.isFinite(i) && Number.isFinite(dt) && i > 0 && dt > 0) {
    const area = (i / (k * dt ** 0.44)) ** (1 / 0.725); // mil²
    const wMil = area / (oz * 1.378);
    const wMm = wMil * 0.0254;
    const tMm = oz * 0.0348;
    rows.push({ label: "建议线宽", value: `${wMil.toFixed(1)} mil（${wMm.toFixed(3)} mm）` });
    rows.push({ label: "导体截面积", value: `${area.toFixed(1)} mil²（${(area * 0.00064516).toFixed(4)} mm²）` });
    rows.push({ label: "铜厚", value: `${tMm.toFixed(3)} mm（${oz} oz）` });
    if (Number.isFinite(len) && len > 0) {
      const rOhm = 1.724e-8 * (len / 1000) / ((wMm / 1000) * (tMm / 1000));
      rows.push({ label: "走线电阻 @20°C", value: formatSI(rOhm, "Ω", 4) });
      rows.push({ label: "压降", value: formatSI(i * rOhm, "V", 4) });
      rows.push({ label: "功耗", value: formatSI(i * i * rOhm, "W", 4) });
    }
    if (wMil < 6) {
      notes.push({
        warn: true,
        text: `⚠ 计算线宽 ${wMil.toFixed(1)} mil 低于常见工艺下限（6 mil），请确认板厂能力。`,
      });
    }
    notes.push({
      text: "IPC-2221 经验公式（外层 k=0.048，内层 k=0.024），结果偏保守；大电流请再核对 IPC-2152。",
      warn: false,
    });
  } else {
    notes.push({ text: "请输入电流与允许温升。", warn: false });
  }
  return { rows, notes };
}

// ---------- AWG 线规（对齐本地 toolAwg，app.js:574-589） ----------

export interface AwgResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * AWG 线规 → 公制：d = 0.127·92^((36−n)/39) mm，截面积 π/4·d²，
 * 铜阻 17.241/area Ω/km @20°C、铜重 8.96·area kg/km；
 * n ∈ [−3, 40]，n < 0 显示 00/000/0000（2/0、3/0、4/0）名称。
 * 语义对齐本地版 toolAwg（app.js:574-589）。
 */
export function solveAwg(nRaw: string): AwgResult {
  const n = Number.parseFloat(nRaw);
  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];

  if (Number.isFinite(n) && n >= -3 && n <= 40) {
    const dMm = 0.127 * 92 ** ((36 - n) / 39);
    const area = Math.PI / 4 * dMm * dMm;
    rows.push({ label: "线径", value: `${dMm.toFixed(3)} mm（${(dMm / 25.4).toFixed(4)} in）` });
    rows.push({ label: "截面积", value: `${area.toFixed(3)} mm²` });
    rows.push({ label: "铜阻 @20°C", value: `${(17.241 / area).toFixed(2)} Ω/km` });
    rows.push({ label: "铜重", value: `${(8.96 * area).toFixed(2)} kg/km` });
    const name = n < 0 ? `${1 - n}/0 AWG` : `AWG ${n}`;
    notes.push({
      text: `${name}：载流量与绝缘、散热强相关，经验值约 3–8 A/mm²（短时可更高），请按场景降额。`,
      warn: false,
    });
    if (n < 0) {
      notes.push({ text: "编号 −1 / −2 / −3 对应 00（2/0）、000（3/0）、0000（4/0）。", warn: false });
    }
  } else {
    notes.push({ text: "请输入 −3 ~ 40 的 AWG 编号（00 = −1）。", warn: false });
  }
  return { rows, notes };
}

// ---------- 阻抗/谐振（对齐本地 toolReactance，app.js:491-520） ----------

export interface ReactanceInputs {
  f: string;
  c: string;
  l: string;
  r: string;
}

export interface ReactanceResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * 阻抗/谐振：|Xc| = 1/(2πfC)、|XL| = 2πfL；C 与 L 同时给出时输出
 * 谐振频率 1/(2π√(LC))、串联总阻抗 hypot(r, XL−Xc)、阻抗角与品质因数（r > 0 时）。
 * 语义对齐本地版 toolReactance（app.js:491-520）。
 */
export function solveReactance(inputs: ReactanceInputs): ReactanceResult {
  const f = parseSI(inputs.f);
  const c = parseSI(inputs.c);
  const l = parseSI(inputs.l);
  const r = parseSI(inputs.r);

  const xc = Number.isFinite(f) && Number.isFinite(c) && f > 0 && c > 0 ? 1 / (2 * Math.PI * f * c) : Number.NaN;
  const xl = Number.isFinite(f) && Number.isFinite(l) && f > 0 && l > 0 ? 2 * Math.PI * f * l : Number.NaN;

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  if (Number.isFinite(xc)) rows.push({ label: "容抗 |Xc|", value: formatSI(xc, "Ω", 4) });
  if (Number.isFinite(xl)) rows.push({ label: "感抗 |XL|", value: formatSI(xl, "Ω", 4) });
  if (Number.isFinite(xc) && Number.isFinite(xl)) {
    rows.push({ label: "谐振频率 f0", value: formatSI(1 / (2 * Math.PI * Math.sqrt(l * c)), "Hz", 4) });
    const x = xl - xc;
    if (Number.isFinite(r) && r > 0) {
      rows.push({ label: "串联总阻抗 |Z|", value: formatSI(Math.hypot(r, x), "Ω", 4) });
      rows.push({ label: "阻抗角 φ", value: `${(Math.atan2(x, r) * 180 / Math.PI).toFixed(1)}°` });
      rows.push({ label: "品质因数 Q", value: (Math.abs(x) / r).toFixed(2) });
    }
    notes.push({
      text: x < 0
        ? "当前频率下电路呈容性（Xc > XL）。"
        : x > 0
          ? "当前频率下电路呈感性（XL > Xc）。"
          : "当前频率恰为谐振点（XL = Xc）。",
      warn: false,
    });
  }
  if (!rows.length) notes.push({ text: "请输入频率 f，以及 C / L（可再加串联 R）。", warn: false });
  return { rows, notes };
}

// ---------- 大整数运算（自包含 section，不依赖 SI 函数库；对齐本地 toolBigint，app.js:634-668、797-836） ----------

/**
 * 数字分组：每 size 位插入一个空格，负号前置（结果千位分组 / 十六进制 4 位分组共用）。
 * 语义对齐本地版 groupDigits（app.js:634-640）。
 */
export function groupDigits(text: string, size: number): string {
  let body = text;
  let negative = false;
  if (body.startsWith("-")) {
    negative = true;
    body = body.slice(1);
  }
  let out = "";
  while (body.length > size) {
    out = ` ${body.slice(-size)}${out}`;
    body = body.slice(0, -size);
  }
  return `${negative ? "-" : ""}${body}${out}`;
}

/**
 * 大整数操作数解析：去空白与下划线，支持 +/-、0x/0b/0o 前缀与十进制；非法或空返回 null。
 * 语义对齐本地版 parseBigPrefixed（app.js:663-679）。
 * 有意偏差：本地版对负号 + 前缀（如 "-0x10"）会因 BigInt("-0x10") 抛出未捕获的 SyntaxError，
 * 输入处理中断、结果区停滞；移植改为显式拼接符号后解析，返回正确值（覆盖笔记 §3.12「支持 +/-」的声明）。
 */
export function parseBigPrefixed(raw: string | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return null;
  const text = raw.trim().replace(/[\s_]/gu, "").toLowerCase();
  if (!text) return null;
  let sign = "";
  let body = text;
  if (body[0] === "-" || body[0] === "+") {
    sign = body[0] === "-" ? "-" : "";
    body = body.slice(1);
  }
  const prefixed = body.match(/^(0x[0-9a-f]+|0b[01]+|0o[0-7]+)$/u);
  if (prefixed) {
    try {
      // BigInt("−0x…") 在 V8 会抛 SyntaxError，须先解析无符号幅值再取负
      const magnitude = BigInt(prefixed[1]);
      return sign ? -magnitude : magnitude;
    } catch {
      return null;
    }
  }
  if (/^\d+$/u.test(body)) return BigInt(`${sign}${body}`);
  return null;
}

export type BigintOp = "add" | "sub" | "mul" | "div" | "mod" | "pow";

export interface BigintResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/** bigint → 「0x + 4 位分组大写」，负号前置（本地版 toolBigint 的十六进制行格式）。 */
function formatBigHex(value: bigint): string {
  const negative = value < BigInt(0);
  const magnitude = (negative ? -value : value).toString(16).toUpperCase();
  return `${negative ? "-" : ""}0x${groupDigits(magnitude, 4)}`;
}

/**
 * 任意精度大整数运算：add/sub/mul/div(整除)/mod/pow。
 * 边界对齐本地版（app.js:797-836）：div/mod 除(模)数为 0、pow 负指数、指数 >4096、
 * 结果（含负号）超 20000 位各自提示；对超宽 pow 先按 10^((位数−1)·指数)+1 的下界提前判定，
 * 输出与本地版一致且避免浏览器长时间卡死。
 */
export function solveBigint(aRaw: string, op: BigintOp, bRaw: string): BigintResult {
  const a = parseBigPrefixed(aRaw);
  const b = parseBigPrefixed(bRaw);
  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  if (a === null || b === null) {
    notes.push({ text: "操作数无法解析（支持十进制与 0x/0b/0o 前缀）。", warn: true });
    return { rows, notes };
  }

  let result: bigint | null = null;
  let errorMessage: string | null = null;
  if (op === "add") result = a + b;
  else if (op === "sub") result = a - b;
  else if (op === "mul") result = a * b;
  else if (op === "div") {
    if (b === BigInt(0)) errorMessage = "除数为 0。";
    else result = a / b;
  } else if (op === "mod") {
    if (b === BigInt(0)) errorMessage = "模数为 0。";
    else result = a % b;
  } else if (b < BigInt(0)) {
    errorMessage = "不支持负指数。";
  } else if (b > BigInt(4096)) {
    errorMessage = "指数过大（≤ 4096）。";
  } else {
    // 提前判定：|a| ≥ 10^(d−1) ⇒ |a^b| ≥ 10^((d−1)·b)，位数下界 (d−1)·b + 1（d 为 |a| 十进制位数）
    const digitCount = (a < BigInt(0) ? -a : a).toString(10).length;
    if ((digitCount - 1) * Number(b) + 1 > 20000) {
      errorMessage = "结果位数过大，已放弃显示。";
    } else {
      const powered = a ** b;
      // 本地版按含负号的字符串长度计数
      if (powered.toString(10).length > 20000) errorMessage = "结果位数过大，已放弃显示。";
      else result = powered;
    }
  }

  if (result === null) {
    notes.push({ text: `✗ ${errorMessage ?? "无法计算。"}`, warn: true });
    return { rows, notes };
  }
  rows.push({ label: "结果（十进制）", value: groupDigits(result.toString(10), 3) });
  rows.push({ label: "结果（十六进制）", value: formatBigHex(result) });
  rows.push({ label: "结果位数（十进制）", value: `${result.toString(10).replace("-", "").length} 位` });
  return { rows, notes };
}

// ---------- 位运算（自包含 section；对齐本地 toolBitops，app.js:642-661、710-740） ----------

/**
 * 按进制解析位运算操作数：去空白与下划线，前缀按所选进制剥除（16→0x、2→0b、8→0o），非法返回 null。
 * 语义对齐本地版 parseBigInt（app.js:642-661）。
 */
export function parseBigIntRadix(raw: string | null | undefined, base: number): bigint | null {
  if (raw === null || raw === undefined) return null;
  let text = raw.trim().replace(/[\s_]/gu, "").toLowerCase();
  if (!text) return null;
  let negative = false;
  if (text[0] === "-") {
    negative = true;
    text = text.slice(1);
  } else if (text[0] === "+") {
    text = text.slice(1);
  }
  if (base === 16 && text.startsWith("0x")) text = text.slice(2);
  else if (base === 2 && text.startsWith("0b")) text = text.slice(2);
  else if (base === 8 && text.startsWith("0o")) text = text.slice(2);
  if (!/^[0-9a-z]+$/u.test(text)) return null;
  let value = BigInt(0);
  const baseBig = BigInt(base);
  for (const char of text) {
    const digit = Number.parseInt(char, 36);
    if (!Number.isFinite(digit) || digit >= base) return null;
    value = value * baseBig + BigInt(digit);
  }
  return negative ? -value : value;
}

export interface BitopsInputs {
  a: string;
  aBase: number;
  b: string;
  bBase: number;
  width: number;
  /** 移位量原始输入；clamp 到 0–128，非数字按 0。 */
  shift: string;
}

export interface BitopsResult {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * 位运算七行：AND / OR / XOR / NOT / << / >>（算术）/ >>>（逻辑）。
 * 输入先按 w 位掩码截断（负数回绕为补码位型），每行输出 0x…大写（补零到 w/4 位）·
 * 补码十进制 · 4 位分组二进制。语义对齐本地版 toolBitops（app.js:710-740）。
 */
export function solveBitops(inputs: BitopsInputs): BitopsResult {
  const width = inputs.width;
  const shift = Math.max(0, Math.min(128, Number.parseInt(inputs.shift, 10) || 0));
  const mod = BigInt(1) << BigInt(width);
  const half = mod >> BigInt(1);
  const mask = mod - BigInt(1);
  const a = parseBigIntRadix(inputs.a, inputs.aBase);
  const b = parseBigIntRadix(inputs.b, inputs.bBase);

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  if (a === null || b === null) {
    notes.push({ text: "操作数无法解析。", warn: true });
    return { rows, notes };
  }

  const toUnsigned = (value: bigint) => ((value % mod) + mod) % mod;
  const toSigned = (unsigned: bigint) => (unsigned >= half ? unsigned - mod : unsigned);
  const ua = toUnsigned(a);
  const ub = toUnsigned(b);

  const show = (label: string, unsigned: bigint) => {
    const hex = `0x${unsigned.toString(16).toUpperCase().padStart(width / 4, "0")}`;
    const bin = groupDigits(unsigned.toString(2).padStart(width, "0"), 4);
    rows.push({ label, value: `${hex} · ${toSigned(unsigned)} · ${bin}B` });
  };

  show("A AND B", ua & ub);
  show("A OR B", ua | ub);
  show("A XOR B", ua ^ ub);
  show("NOT A", ~ua & mask);
  const shiftBig = BigInt(shift);
  show(`A << ${shift}`, (ua << shiftBig) & mask);
  show(`A >> ${shift}（算术）`, toUnsigned(toSigned(ua) >> shiftBig));
  show(`A >>> ${shift}（逻辑）`, ua >> shiftBig);
  notes.push({ text: `输入已按 ${width} 位掩码截断；十进制列为补码（有符号）解释。`, warn: false });
  return { rows, notes };
}

// ---------- IEEE 754（自包含 section；对齐本地 toolFloat，app.js:742-795） ----------

/** 浮点值 → 显示文本：NaN / ±Infinity 特判，其余走最短十进制表示（本地版 fmtFloat）。 */
export function formatFloatValue(value: number): string {
  if (Number.isNaN(value)) return "NaN";
  if (!Number.isFinite(value)) return value > 0 ? "Infinity" : "-Infinity";
  return String(value);
}

export interface Float754Inputs {
  num: string;
  hex32: string;
  hex64: string;
}

export interface Float754Result {
  rows: ToolRow[];
  notes: ToolNote[];
}

/**
 * IEEE 754 分解：十进制数值（接受 "nan"）→ float32/float64 位型、float32 实际表示值、
 * 符号/指数/尾数拆解与分类（规格化/非规格化/零/无穷/NaN）、float32 小端内存字节；
 * HEX 路径位注入反向得值。语义对齐本地版 toolFloat（app.js:742-795）。
 * 有意偏差：本地版 HEX 合法性正则 ^0x?… 要求首字符为 "0"（形如 "4048F5C3" 的裸值，
 * 含输入框 placeholder 示例本身，会被误判无效）；移植改为可选 0x 前缀 ^(?:0x)?…，
 * 本地版全部合法输入依旧合法，另接受裸十六进制。
 */
export function solveFloat754(inputs: Float754Inputs): Float754Result {
  const numRaw = inputs.num.trim();
  const hex32 = inputs.hex32.trim();
  const hex64 = inputs.hex64.trim();

  const rows: ToolRow[] = [];
  const notes: ToolNote[] = [];
  let any = false;

  if (numRaw !== "") {
    const x = Number(numRaw);
    if (!Number.isNaN(x) || /^nan$/iu.test(numRaw)) {
      any = true;
      const f32 = new Float32Array(1);
      f32[0] = x;
      const u32 = new Uint32Array(f32.buffer)[0];
      const f64 = new Float64Array(1);
      f64[0] = x;
      const u64 = new BigUint64Array(f64.buffer)[0];
      rows.push({ label: "float32 HEX", value: u32.toString(16).toUpperCase().padStart(8, "0") });
      rows.push({ label: "float64 HEX", value: u64.toString(16).toUpperCase().padStart(16, "0") });
      rows.push({ label: "float32 实际表示值", value: formatFloatValue(f32[0]) });
      const sign = (u32 >>> 31) === 1 ? "-" : "+";
      const exponent = (u32 >>> 23) & 0xff;
      const mantissa = u32 & 0x7fffff;
      let kind = "规格化数";
      if (exponent === 0xff) kind = mantissa === 0 ? "无穷大" : "NaN";
      else if (exponent === 0) kind = mantissa === 0 ? "零" : "非规格化数";
      rows.push({
        label: "float32 拆解",
        value: `${kind} · 符号 ${sign} · 指数 ${exponent} · 尾数 0x${mantissa.toString(16).toUpperCase().padStart(6, "0")}`,
      });
      const littleEndian = [u32 & 0xff, (u32 >>> 8) & 0xff, (u32 >>> 16) & 0xff, (u32 >>> 24) & 0xff]
        .map((byte) => byte.toString(16).padStart(2, "0").toUpperCase())
        .join(" ");
      rows.push({ label: "float32 内存字节（小端）", value: littleEndian });
    } else {
      notes.push({ text: "无法解析数值。", warn: true });
    }
  }
  if (hex32 !== "") {
    if (/^(?:0x)?[0-9a-f]{1,8}$/iu.test(hex32)) {
      any = true;
      const u = Number(BigInt(`0x${hex32.replace(/^0x/iu, "")}`));
      const f32 = new Float32Array(1);
      new Uint32Array(f32.buffer)[0] = u;
      rows.push({ label: "HEX → float32 值", value: formatFloatValue(f32[0]) });
    } else {
      notes.push({ text: "float32 HEX 格式无效（应为 ≤8 位十六进制）。", warn: true });
    }
  }
  if (hex64 !== "") {
    if (/^(?:0x)?[0-9a-f]{1,16}$/iu.test(hex64)) {
      any = true;
      const u = BigInt(`0x${hex64.replace(/^0x/iu, "")}`);
      const f64 = new Float64Array(1);
      new BigUint64Array(f64.buffer)[0] = u;
      rows.push({ label: "HEX → float64 值", value: formatFloatValue(f64[0]) });
    } else {
      notes.push({ text: "float64 HEX 格式无效（应为 ≤16 位十六进制）。", warn: true });
    }
  }
  if (!any && !notes.length) notes.push({ text: "请输入十进制数值或 HEX（任一侧即可）。", warn: false });
  return { rows, notes };
}

// ---------- HTML 实体 ----------

/**
 * 转义 5 个 HTML 特殊字符：& < > " '。
 * 单引号用数字实体 &#39;（与本地版一致），其余字符原样不动。
 */
export function escapeHtmlEntities(input: string): string {
  return input.replace(/[&<>"']/g, (char) => {
    if (char === "&") return "&amp;";
    if (char === "<") return "&lt;";
    if (char === ">") return "&gt;";
    if (char === '"') return "&quot;";
    return "&#39;";
  });
}

/**
 * 数字实体码点校验：0–0x10FFFF 且排除代理区 D800–DFFF；
 * 非法时原样保留实体文本（raw）。
 */
export function safeFromCodePoint(n: number, raw: string): string {
  if (Number.isFinite(n) && n >= 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff)) {
    return String.fromCodePoint(n);
  }
  return raw;
}

/**
 * 反转义：命名（lt/gt/quot/apos/nbsp）+ 十进制 &#N; + 十六进制 &#xH;。
 * 最后才替换 &amp; → &，保证 &amp;lt; 保持字面 &lt;（不二次解码）。
 * 本地版把 &nbsp; 还原为普通空格（不是 U+00A0），此处保持一致。
 */
export function unescapeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (raw, digits: string) => safeFromCodePoint(Number.parseInt(digits, 10), raw))
    .replace(/&#[xX]([0-9a-fA-F]+);/g, (raw, hex: string) => safeFromCodePoint(Number.parseInt(hex, 16), raw))
    .replace(/&amp;/g, "&");
}

// ---------- HTTP 状态码 ----------

export type HttpCodeEntry = readonly [code: number, phrase: string, description: string];

/**
 * 35 条常用 HTTP 状态码：[状态码, 英文短语, 中文说明]，顺序与内容对齐本地版 app.js HTTP_CODES。
 *
 * 双表分工（lautung/online-toolbox#24）：本表只作为本地电子工程版 http-status-codes 工具
 * （src/components/tools/ee-tools.tsx）的移植数据源，与 src/lib/expanded-tool-utils.ts 的
 * HTTP_STATUS_REFERENCES（远程既有 http-ref 工具的数据源）彼此独立、暂不合并——
 * 两表 phrase 口径不同：本表沿用本地版 RFC 7231 时代短语（413 "Payload Too Large"、
 * 422 "Unprocessable Entity"），远程表用现行 RFC 9110 短语（413 "Content Too Large"、
 * 422 "Unprocessable Content"）；合并需改动远程既有工具的展示行为，见 #24。
 */
export const HTTP_CODES: readonly HttpCodeEntry[] = [
  [100, "Continue", "继续：已收到请求头，客户端应继续发送主体"],
  [101, "Switching Protocols", "切换协议（如升级 WebSocket）"],
  [200, "OK", "成功"],
  [201, "Created", "已创建（POST/PUT 成功）"],
  [202, "Accepted", "已接受，处理尚未完成"],
  [204, "No Content", "成功但无返回体"],
  [206, "Partial Content", "部分内容（Range 分段请求）"],
  [301, "Moved Permanently", "永久重定向"],
  [302, "Found", "临时重定向"],
  [303, "See Other", "用 GET 访问其他 URI"],
  [304, "Not Modified", "缓存仍有效"],
  [307, "Temporary Redirect", "临时重定向（不改变方法）"],
  [308, "Permanent Redirect", "永久重定向（不改变方法）"],
  [400, "Bad Request", "请求语法错误"],
  [401, "Unauthorized", "未认证（需要登录/凭据）"],
  [403, "Forbidden", "已认证但无权限"],
  [404, "Not Found", "资源不存在"],
  [405, "Method Not Allowed", "HTTP 方法不支持"],
  [408, "Request Timeout", "请求超时"],
  [409, "Conflict", "状态冲突"],
  [410, "Gone", "资源已永久删除"],
  [413, "Payload Too Large", "请求体过大"],
  [414, "URI Too Long", "URI 过长"],
  [415, "Unsupported Media Type", "媒体类型不支持"],
  [418, "I'm a teapot", "我是一个茶壶（彩蛋）"],
  [422, "Unprocessable Entity", "语义错误（常用于校验失败）"],
  [429, "Too Many Requests", "请求过多（限流）"],
  [431, "Request Header Fields Too Large", "请求头过大"],
  [451, "Unavailable For Legal Reasons", "因法律原因不可用"],
  [500, "Internal Server Error", "服务器内部错误"],
  [501, "Not Implemented", "未实现"],
  [502, "Bad Gateway", "网关收到无效的上游响应"],
  [503, "Service Unavailable", "服务暂不可用（过载/维护）"],
  [504, "Gateway Timeout", "网关等待上游超时"],
  [505, "HTTP Version Not Supported", "HTTP 版本不支持"],
];

/**
 * 状态码筛选：按状态码数字 / 英文短语 / 中文说明的 toLowerCase includes；
 * 空查询（含纯空白，trim 后为空）返回全表。
 */
export function filterHttpCodes(query: string): readonly HttpCodeEntry[] {
  const f = query.trim().toLowerCase();
  if (!f) return HTTP_CODES;
  return HTTP_CODES.filter(([code, phrase, description]) =>
    String(code).includes(f) || phrase.toLowerCase().includes(f) || description.toLowerCase().includes(f));
}

// ---------- 公式速查（内容型参考页数据） ----------

export interface FormulaSegment {
  text: string;
  code: boolean;
}

export interface FormulaRow {
  topic: string;
  segments: readonly FormulaSegment[];
}

const seg = (text: string, code = false): FormulaSegment => ({ text, code });

/** 11 行常用公式/常数/换算，内容对齐本地版 formulas.html 两列表格。 */
export const EE_FORMULA_ROWS: readonly FormulaRow[] = [
  { topic: "欧姆定律", segments: [seg("V = I·R", true), seg("，"), seg("P = V·I = I²R = V²/R", true)] },
  { topic: "电阻串并联", segments: [seg("串联 R = R1+R2+…", true), seg("，"), seg("并联 R = R1·R2/(R1+R2)", true)] },
  { topic: "分压 / 分流", segments: [seg("Vout = Vin·R2/(R1+R2)", true), seg("，"), seg("I1 = I·R2/(R1+R2)", true)] },
  {
    topic: "RC / RL",
    segments: [seg("τ = RC（或 L/R）", true), seg("，"), seg("vc(t) = Vs·(1−e^(−t/τ))", true), seg("，"), seg("fc = 1/(2πRC)", true)],
  },
  {
    topic: "电抗 / 谐振",
    segments: [seg("Xc = 1/(2πfC)", true), seg("，"), seg("XL = 2πfL", true), seg("，"), seg("f0 = 1/(2π√(LC))", true)],
  },
  {
    topic: "555 定时器",
    segments: [seg("f = 1.44/((R1+2R2)·C)", true), seg("，"), seg("占空比 = (R1+R2)/(R1+2R2)", true), seg("，"), seg("单稳 t = 1.1RC", true)],
  },
  { topic: "储能", segments: [seg("E = ½CV²", true), seg("，"), seg("E = ½LI²", true), seg("，"), seg("Q = CV", true)] },
  {
    topic: "PCB 线宽（IPC-2221）",
    segments: [seg("I = k·ΔT^0.44·A^0.725", true), seg("（外层 k=0.048，内层 k=0.024，A 单位 mil²）；1 oz 铜厚 ≈ 34.8 µm ≈ 1.37 mil")],
  },
  {
    topic: "AWG 线规",
    segments: [seg("d(mm) = 0.127·92^((36−n)/39)", true), seg("；铜 ρ(20°C) = 1.724×10⁻⁸ Ω·m；密度 8.96 g/cm³")],
  },
  {
    topic: "常用常数",
    segments: [seg("c = 3×10⁸ m/s；e = 1.602×10⁻¹⁹ C；k_B = 1.381×10⁻²³ J/K；V_T(300K) ≈ 26 mV；ε₀ = 8.854 pF/m；µ₀ = 4π×10⁻⁷ H/m")],
  },
  {
    topic: "常用换算",
    segments: [seg("1 mil = 25.4 µm；1 mm = 39.37 mil；1 oz 铜厚 ≈ 34.8 µm；ΔT(°F) = ΔT(°C) × 9/5")],
  },
];

/** 表格外三条参考 note：封装功率 / 逻辑电平 / 小阻值采样电阻。 */
export const EE_FORMULA_NOTES: readonly (readonly FormulaSegment[])[] = [
  [seg("电阻封装常规功率（约）：0201 1/20W · 0402 1/16W · 0603 1/10W · 0805 1/8W · 1206 1/4W · 2512 1W。")],
  [seg("逻辑电平（近似）：TTL@5V：V_IL 0.8 / V_IH 2.0；CMOS@5V：1.5 / 3.5；74HC：约 0.3·Vcc / 0.7·Vcc。")],
  [seg("1 Ω 以下色环最低可表示 0.1 Ω（4 环）；小阻值请直接选 "), seg("R050", true), seg(" 等合金采样电阻。")],
];
