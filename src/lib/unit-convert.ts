/**
 * 单位换算单一数据源（lautung/online-toolbox#26）：unit 工具从「长度 + SI 词头」
 * 扩为 11 类换算。triage 决策：① 类别全量 11 类；② SI + 常用英制；③ 数据量
 * 双轨（10³ / 2¹⁰）由 UI 标注口径差异；④ 温度用 toBase/fromBase 仿射函数对，
 * 与线性类别共用同一 convert 引擎。
 *
 * 换算系数基准（票面给定）：精确约定值直接入表（in=0.0254 m、lb=0.45359237 kg、
 * bar=10⁵ Pa、atm=101325 Pa、cal=4.184 J、Wh=3600 J、ha=10⁴ m²、
 * gal(US)=3.785411784 L、数据量 10³ 与 2¹⁰ 幂次表等）；导出/惯例值用容差口径
 * （psi、mmHg、hp、lb/ft³），带 approx 标记，UI 标注「约」。
 * 消费方：src/components/tools/finance-tools.tsx（unit 工具）。
 */

export interface LinearUnitDef {
  symbol: string;
  label: string;
  /** toBase 乘数：基准值 = value × factor */
  factor: number;
  /** 惯例约值（psi/mmHg/hp/lb/ft³ 等导出值），UI 标注「约」 */
  approx?: boolean;
}

export interface AffineUnitDef {
  symbol: string;
  label: string;
  toBase: (value: number) => number;
  fromBase: (value: number) => number;
}

interface UnitCategoryCommon {
  id: string;
  /** 中文类别名（UI 下拉与错误提示共用） */
  label: string;
  /** 基准单位符号 */
  base: string;
  /** 口径/约值说明，UI 显示在换算面板内 */
  note?: string;
  /** UI 进入该类别时的默认换算对（length 必须保持 m→cm） */
  defaultFrom: string;
  defaultTo: string;
}

export interface LinearUnitCategory extends UnitCategoryCommon {
  kind: "linear";
  units: readonly LinearUnitDef[];
}

export interface AffineUnitCategory extends UnitCategoryCommon {
  kind: "affine";
  units: readonly AffineUnitDef[];
}

export type UnitCategory = LinearUnitCategory | AffineUnitCategory;

// 数据量双轨：10³（kB/MB/GB/TB）与 2¹⁰（KiB/MiB/GiB/TiB）两张 factor 表，共用基准 B。
const DATA_DECIMAL_UNITS: readonly LinearUnitDef[] = [
  { symbol: "B", label: "字节", factor: 1 },
  { symbol: "kB", label: "千字节（10³）", factor: 1e3 },
  { symbol: "MB", label: "兆字节（10³）", factor: 1e6 },
  { symbol: "GB", label: "吉字节（10³）", factor: 1e9 },
  { symbol: "TB", label: "太字节（10³）", factor: 1e12 },
];

const DATA_BINARY_UNITS: readonly LinearUnitDef[] = [
  { symbol: "KiB", label: "二进制千字节（2¹⁰）", factor: 1024 },
  { symbol: "MiB", label: "二进制兆字节（2¹⁰）", factor: 1024 ** 2 },
  { symbol: "GiB", label: "二进制吉字节（2¹⁰）", factor: 1024 ** 3 },
  { symbol: "TiB", label: "二进制太字节（2¹⁰）", factor: 1024 ** 4 },
];

// 温度：K 为基准的非线性（仿射）类别，不混入线性 factor 表。
const TEMPERATURE_UNITS: readonly AffineUnitDef[] = [
  { symbol: "°C", label: "摄氏度", toBase: (value) => value + 273.15, fromBase: (value) => value - 273.15 },
  { symbol: "°F", label: "华氏度", toBase: (value) => ((value - 32) * 5) / 9 + 273.15, fromBase: (value) => ((value - 273.15) * 9) / 5 + 32 },
  { symbol: "K", label: "开尔文", toBase: (value) => value, fromBase: (value) => value },
];

export const UNIT_CATEGORIES: readonly UnitCategory[] = [
  {
    id: "length",
    label: "长度",
    base: "m",
    kind: "linear",
    defaultFrom: "m",
    defaultTo: "cm",
    units: [
      { symbol: "mm", label: "毫米", factor: 1e-3 },
      { symbol: "cm", label: "厘米", factor: 1e-2 },
      { symbol: "m", label: "米", factor: 1 },
      { symbol: "km", label: "千米", factor: 1e3 },
      { symbol: "in", label: "英寸", factor: 0.0254 },
      { symbol: "ft", label: "英尺", factor: 0.3048 },
      { symbol: "mi", label: "英里", factor: 1609.344 },
    ],
  },
  {
    id: "area",
    label: "面积",
    base: "m²",
    kind: "linear",
    defaultFrom: "m²",
    defaultTo: "ha",
    units: [
      { symbol: "cm²", label: "平方厘米", factor: 1e-4 },
      { symbol: "m²", label: "平方米", factor: 1 },
      { symbol: "ha", label: "公顷", factor: 1e4 },
      { symbol: "km²", label: "平方千米", factor: 1e6 },
      { symbol: "ft²", label: "平方英尺", factor: 0.09290304 },
      { symbol: "acre", label: "英亩", factor: 4046.8564224 },
    ],
  },
  {
    id: "volume",
    label: "体积",
    base: "m³",
    kind: "linear",
    note: "加仑为美制定义：1 gal(US) = 3.785411784 L；英制加仑不在支持范围。",
    defaultFrom: "L",
    defaultTo: "gal(US)",
    units: [
      { symbol: "mL", label: "毫升", factor: 1e-6 },
      { symbol: "L", label: "升", factor: 1e-3 },
      { symbol: "m³", label: "立方米", factor: 1 },
      { symbol: "gal(US)", label: "加仑（美制）", factor: 3.785411784e-3 },
      { symbol: "ft³", label: "立方英尺", factor: 0.3048 ** 3 },
    ],
  },
  {
    id: "mass",
    label: "质量",
    base: "kg",
    kind: "linear",
    defaultFrom: "kg",
    defaultTo: "lb",
    units: [
      { symbol: "mg", label: "毫克", factor: 1e-6 },
      { symbol: "g", label: "克", factor: 1e-3 },
      { symbol: "kg", label: "千克", factor: 1 },
      { symbol: "t", label: "吨", factor: 1e3 },
      { symbol: "oz", label: "盎司", factor: 0.028349523125 },
      { symbol: "lb", label: "磅", factor: 0.45359237 },
    ],
  },
  {
    id: "temperature",
    label: "温度",
    base: "K",
    kind: "affine",
    note: "以开尔文（K）为基准做仿射换算；低于绝对零度（0 K）的输入会被拒绝。",
    defaultFrom: "°C",
    defaultTo: "°F",
    units: TEMPERATURE_UNITS,
  },
  {
    id: "speed",
    label: "速度",
    base: "m/s",
    kind: "linear",
    defaultFrom: "km/h",
    defaultTo: "m/s",
    units: [
      { symbol: "m/s", label: "米/秒", factor: 1 },
      { symbol: "km/h", label: "千米/小时", factor: 1 / 3.6 },
      { symbol: "mph", label: "英里/小时", factor: 0.44704 },
      { symbol: "knot", label: "节", factor: 1852 / 3600 },
    ],
  },
  {
    id: "pressure",
    label: "压力",
    base: "Pa",
    kind: "linear",
    note: "psi、mmHg 为惯例换算值（约）；bar、atm 为精确定义。",
    defaultFrom: "MPa",
    defaultTo: "psi",
    units: [
      { symbol: "Pa", label: "帕斯卡", factor: 1 },
      { symbol: "kPa", label: "千帕", factor: 1e3 },
      { symbol: "MPa", label: "兆帕", factor: 1e6 },
      { symbol: "bar", label: "巴", factor: 1e5 },
      { symbol: "atm", label: "标准大气压", factor: 101325 },
      { symbol: "psi", label: "磅力/平方英寸", factor: 6894.757293168, approx: true },
      { symbol: "mmHg", label: "毫米汞柱", factor: 133.322387415, approx: true },
    ],
  },
  {
    id: "power",
    label: "功率",
    base: "W",
    kind: "linear",
    note: "hp（马力）为惯例换算值（约）。",
    defaultFrom: "kW",
    defaultTo: "hp",
    units: [
      { symbol: "mW", label: "毫瓦", factor: 1e-3 },
      { symbol: "W", label: "瓦特", factor: 1 },
      { symbol: "kW", label: "千瓦", factor: 1e3 },
      { symbol: "MW", label: "兆瓦", factor: 1e6 },
      { symbol: "hp", label: "马力", factor: 745.699871582, approx: true },
    ],
  },
  {
    id: "energy",
    label: "能量",
    base: "J",
    kind: "linear",
    defaultFrom: "kWh",
    defaultTo: "kcal",
    units: [
      { symbol: "J", label: "焦耳", factor: 1 },
      { symbol: "kJ", label: "千焦", factor: 1e3 },
      { symbol: "Wh", label: "瓦时", factor: 3600 },
      { symbol: "kWh", label: "千瓦时", factor: 3.6e6 },
      { symbol: "cal", label: "卡路里", factor: 4.184 },
      { symbol: "kcal", label: "大卡（千卡）", factor: 4184 },
    ],
  },
  {
    id: "density",
    label: "密度",
    base: "kg/m³",
    kind: "linear",
    note: "g/cm³、kg/L 均等于 1000 kg/m³；lb/ft³ 为惯例换算值（约）。",
    defaultFrom: "g/cm³",
    defaultTo: "kg/m³",
    units: [
      { symbol: "kg/m³", label: "千克/立方米", factor: 1 },
      { symbol: "g/cm³", label: "克/立方厘米", factor: 1e3 },
      { symbol: "kg/L", label: "千克/升", factor: 1e3 },
      { symbol: "lb/ft³", label: "磅/立方英尺", factor: 0.45359237 / 0.3048 ** 3, approx: true },
    ],
  },
  {
    id: "data",
    label: "数据量",
    base: "B",
    kind: "linear",
    note: "kB/MB/GB/TB 按 10³ 进位（1 kB = 1000 B）；KiB/MiB/GiB/TiB 按 2¹⁰ 进位（1 KiB = 1024 B）；跨口径换算经基准 B 折算。",
    defaultFrom: "GB",
    defaultTo: "GiB",
    units: [...DATA_DECIMAL_UNITS, ...DATA_BINARY_UNITS],
  },
];

export function getUnitCategory(categoryId: string): UnitCategory | undefined {
  return UNIT_CATEGORIES.find((category) => category.id === categoryId);
}

function requireUnit(category: AffineUnitCategory, symbol: string): AffineUnitDef;
function requireUnit(category: LinearUnitCategory, symbol: string): LinearUnitDef;
function requireUnit(category: UnitCategory, symbol: string): LinearUnitDef | AffineUnitDef {
  const units = category.units as readonly (LinearUnitDef | AffineUnitDef)[];
  const unit = units.find((entry) => entry.symbol === symbol);
  if (!unit) throw new Error(`${category.label}类别不支持单位「${symbol}」`);
  return unit;
}

/**
 * 纯函数换算：value × from单位 → 基准 → to单位。
 * 未知类别/单位、非有限数值、低于绝对零度的温度输入均抛出中文错误（UI 直接展示）。
 */
export function convert(value: number, from: string, to: string, categoryId: string): number {
  const category = getUnitCategory(categoryId);
  if (!category) throw new Error(`未知单位类别：${categoryId}`);
  if (!Number.isFinite(value)) throw new Error("请输入有限数值。");
  if (category.kind === "affine") {
    const fromUnit = requireUnit(category, from);
    const toUnit = requireUnit(category, to);
    const base = fromUnit.toBase(value);
    if (base < 0) throw new Error("温度低于绝对零度（0 K），无法换算。");
    return toUnit.fromBase(base);
  }
  const fromUnit = requireUnit(category, from);
  const toUnit = requireUnit(category, to);
  return (value * fromUnit.factor) / toUnit.factor;
}
