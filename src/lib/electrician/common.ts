// 强电「电工工具」分类共享域契约与纯函数校验/格式化原语。
// 遵循 GLOSSARY.md 受控词汇（强电、标称截面、参考载流量、施工估算、本地处理），
// 保持纯 TS、零浏览器/DOM 依赖，供各板块求解器与组件复用。

export type PhaseMode = "three" | "single";
export type ConductorMaterial = "copper" | "aluminum";
export type InsulationType = "pvc" | "xlpe";
export type InstallMethod = "B1" | "C" | "E";
export type CalcMode = "by-current" | "by-size";
export type LoadCurve = "B" | "C" | "D";

export type AlertLevel = "ok" | "warn" | "danger";

export interface ElectricianAlert {
  readonly id: string;
  readonly level: AlertLevel;
  readonly title: string;
  readonly detail: string;
}

export interface StandardRef {
  readonly code: string;
  readonly clause?: string;
  readonly note: string;
}

export interface PresetItem<T> {
  readonly id: string;
  readonly label: string;
  readonly tag: string;
  readonly note?: string;
  readonly data: T;
}

export interface RelatedToolLinkItem {
  readonly href: string;
  readonly label: string;
}

function toFiniteNumber(raw: number | string): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** 校验并解析严格大于 0 的有限数值（如功率、电压、电流）。 */
export function parsePositiveNumber(raw: number | string): number | null {
  const value = toFiniteNumber(raw);
  if (value === null || value <= 0) return null;
  return value;
}

/** 校验并解析大于等于 0 的有限数值（如支路额定功率）。 */
export function parseNonNegativeNumber(raw: number | string): number | null {
  const value = toFiniteNumber(raw);
  if (value === null || value < 0) return null;
  return value;
}

/** 校验并解析位于 (0, 1] 区间的系数或功率因数（cosφ / Kx / KΣ）。 */
export function parsePowerFactor(raw: number | string): number | null {
  const value = toFiniteNumber(raw);
  if (value === null || value <= 0 || value > 1) return null;
  return value;
}

export const SQRT3 = Math.sqrt(3);

/** 将有限数值四舍五入至指定小数位，并将 -0 归一化为 0。 */
export function roundTo(value: number, digits: number): number {
  const rounded = Number(value.toFixed(digits));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** 解析表单文本输入为数字；空白字符串返回 NaN（由求解器统一校验报错）。 */
export function parseField(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return Number.NaN;
  return Number(trimmed);
}

/** 格式化计算数值并去除多余尾零；非有限值返回 "—" 。 */
export function formatElectricianNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return String(roundTo(value, digits));
}

/** 根据分级告警集合归纳整体严重度（danger > warn > ok）。 */
export function overallAlertSeverity(
  alerts: readonly ElectricianAlert[]
): AlertLevel {
  if (alerts.some((alert) => alert.level === "danger")) return "danger";
  if (alerts.some((alert) => alert.level === "warn")) return "warn";
  return "ok";
}
