// 电气工程（供配电系统）与结构工程共享域契约及纯函数校验、截断、格式化原语。
// 遵循 GLOSSARY.md 受控领域词汇，保持纯 TypeScript、零 React/DOM 依赖。

import {
  SQRT3,
  overallAlertSeverity,
  parseField as parseElectricianField,
  parseNonNegativeNumber,
  parsePositiveNumber,
  parsePowerFactor as parseUnitFactor,
  roundTo as electricianRoundTo,
  type AlertLevel,
  type PresetItem,
  type RelatedToolLinkItem,
  type StandardRef,
} from "@/lib/electrician/common";

export {
  SQRT3,
  overallAlertSeverity,
  parseNonNegativeNumber,
  parsePositiveNumber,
  parseUnitFactor,
  type AlertLevel,
  type PresetItem,
  type RelatedToolLinkItem,
  type StandardRef,
};

export type EngineeringDomain = "electrical" | "structural";

export interface EngineeringAlert {
  readonly id: string;
  readonly level: AlertLevel;
  readonly title: string;
  readonly detail: string;
}

export const SQRT2 = Math.SQRT2;

/** 解析表单文本或数字输入；空白或非有限值返回 NaN（由各工具求解器统一报错）。 */
export function parseField(raw: string | number): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : Number.NaN;
  }
  const parsed = parseElectricianField(raw);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/** 校验并解析位于指定区间内的有限数值，默认两端闭区间。 */
export function parseNumberInRange(
  raw: number | string,
  min: number,
  max: number,
  options?: { readonly minInclusive?: boolean; readonly maxInclusive?: boolean }
): number | null {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) return null;
  const value = parseField(raw);
  if (Number.isNaN(value)) return null;
  const minInclusive = options?.minInclusive ?? true;
  const maxInclusive = options?.maxInclusive ?? true;
  if (minInclusive ? value < min : value <= min) return null;
  if (maxInclusive ? value > max : value >= max) return null;
  return value;
}

/** 将数值截断到闭区间 [min, max] 内；NaN 或无效上下限返回 NaN，-0 归一化为 0。 */
export function clampNumber(value: number, min: number, max: number): number {
  if (
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min > max ||
    Number.isNaN(value)
  ) {
    return Number.NaN;
  }
  const clamped = Math.min(max, Math.max(min, value));
  return Object.is(clamped, -0) ? 0 : clamped;
}

/** 将有限数值四舍五入至指定小数位（0–15），并将 -0 归一化为 0；非有限值返回 NaN。 */
export function roundTo(value: number, digits = 2): number {
  if (!Number.isFinite(value)) return Number.NaN;
  const safeDigits = Math.min(15, Math.max(0, Math.trunc(digits)));
  return electricianRoundTo(value, safeDigits);
}

/** 格式化计算数值并去除多余尾零；非有限值返回兜底占位符（默认 "—"）。 */
export function formatEngineeringNumber(
  value: number,
  digits = 2,
  fallback = "—"
): string {
  if (!Number.isFinite(value)) return fallback;
  return String(roundTo(value, digits));
}

/** 格式化带单位的计算结果；非有限值返回兜底占位符（默认 "—"）。 */
export function formatEngineeringWithUnit(
  value: number,
  unit: string,
  digits = 2,
  fallback = "—"
): string {
  if (!Number.isFinite(value)) return fallback;
  return `${formatEngineeringNumber(value, digits, fallback)} ${unit}`;
}

/** 将比例值格式化为百分比字符串（例如 0.854 -> "85.4%"）；非有限值返回兜底占位符。 */
export function formatPercent(
  ratio: number,
  digits = 1,
  fallback = "—"
): string {
  if (!Number.isFinite(ratio)) return fallback;
  return `${formatEngineeringNumber(ratio * 100, digits, fallback)}%`;
}

/** 剥离互链路径中的查询参数与片段，确保跨工具跳转严格无参、不泄露输入。 */
export function stripHrefQuery(href: string): string {
  const qIndex = href.indexOf("?");
  const hIndex = href.indexOf("#");
  let end = href.length;
  if (qIndex !== -1) end = Math.min(end, qIndex);
  if (hIndex !== -1) end = Math.min(end, hIndex);
  return href.slice(0, end);
}
