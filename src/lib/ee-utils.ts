// 电子工程共享纯函数库。
// 语义对齐本地版 ee-toolbox/app.js 的共享引擎（§2.1 parseSI / §2.2 formatSI），
// 后续 ticket 的 E 系列取值、色环映射等继续并入本文件，保持 lib 纯函数、可在 node 环境测试。

// ---------- SI 工程记数 ----------

// 词头乘数表：k 与 K 同为 1e3、u/U/n/N/p/P 大小写并存；
// R/r（小数点简写）与 F/H/V/A/W/S（末尾单位）乘数为 1。
const PFX_MULT: Record<string, number> = {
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

// formatSI 词头阶梯：10^-12 … 10^12，T 封顶不升。
const SI_PREFIXES: readonly { p: string; e: number }[] = [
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
  const multiplier = Object.prototype.hasOwnProperty.call(PFX_MULT, match[2]) ? PFX_MULT[match[2]] : Number.NaN;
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
