"use client";

import {
  ArrowRight,
  CheckCircle,
  ShieldWarning,
  Warning,
} from "@phosphor-icons/react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  stripHrefQuery,
  type EngineeringAlert,
  type EngineeringDomain,
  type PresetItem,
  type RelatedToolLinkItem,
  type StandardRef,
} from "@/lib/engineering/common";
import { ToolError, ToolLabel } from "../shared";
import styles from "./engineering.module.css";

interface EngineeringWorkspaceProps {
  domain: EngineeringDomain;
  children: ReactNode;
  className?: string;
}

/** 工程工作区主题隔离根容器（电气工程 #0284c7，结构工程 #9a3412）。 */
export function EngineeringWorkspace({
  domain,
  children,
  className,
}: EngineeringWorkspaceProps) {
  const domainClass =
    domain === "structural"
      ? styles.workspaceStructural
      : styles.workspaceElectrical;
  const classes = [styles.workspaceRoot, domainClass, className]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes} data-engineering-domain={domain}>
      {children}
    </div>
  );
}

interface PresetBarProps<T> {
  label?: string;
  presets: readonly PresetItem<T>[];
  activeId: string | null;
  onSelect: (preset: PresetItem<T>) => void;
}

/** 顶部快捷工程工况预设条。 */
export function PresetBar<T>({
  label = "常用工程工况预设（点击一键填入）",
  presets,
  activeId,
  onSelect,
}: PresetBarProps<T>) {
  return (
    <div className={styles.presetSection}>
      <ToolLabel>{label}</ToolLabel>
      <div className={styles.presetStrip}>
        {presets.map((preset) => {
          const active = activeId === preset.id;
          return (
            <button
              aria-pressed={active}
              className={`${styles.presetChip} ${active ? styles.presetChipActive : ""}`}
              key={preset.id}
              onClick={() => onSelect(preset)}
              title={preset.note}
              type="button"
            >
              <strong>{preset.label}</strong>
              <span>{preset.tag}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 三级分级告警栈：danger 复用全站 <ToolError>，warn 琥珀提示，ok 绿色通过卡片。 */
export function AlertStack({
  alerts,
}: {
  alerts: readonly EngineeringAlert[];
}) {
  if (alerts.length === 0) return null;
  return (
    <div className={styles.alertStack}>
      {alerts.map((alert) => {
        if (alert.level === "danger") {
          return (
            <ToolError key={alert.id}>
              <strong>{alert.title}：</strong>
              {alert.detail}
            </ToolError>
          );
        }
        const cls = alert.level === "warn" ? styles.alertWarn : styles.alertOk;
        const Icon = alert.level === "warn" ? Warning : CheckCircle;
        return (
          <div
            className={`${styles.alertBox} ${cls}`}
            key={alert.id}
            role="status"
          >
            <Icon aria-hidden="true" className={styles.alertIcon} size={16} />
            <div>
              <strong>{alert.title}：</strong>
              {alert.detail}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Tier A：紧邻计算结果的常驻工程估算免责条（遵循 GLOSSARY.md 词汇，无避用词）。 */
export function TierADisclaimer({
  domain,
  extraNote,
}: {
  domain: EngineeringDomain;
  extraNote?: string;
}) {
  return (
    <div className={styles.safetyDisclaimerA}>
      <strong>工程估算提示：</strong>
      本结果仅为<strong>工程估算</strong>
      与复核参考，不替代正式设计计算书及审图结论；参数输入与计算均在浏览器
      <strong>本地处理</strong>，不上传服务端；最终方案与选型须由
      {domain === "electrical"
        ? "注册电气工程师依据现行国标及厂家试验报告核定。"
        : "注册结构工程师依据现行国标及设计文件核定。"}
      {extraNote ? ` ${extraNote}` : ""}
    </div>
  );
}

interface TierBComplianceBannerProps {
  domain: EngineeringDomain;
  title?: string;
  children?: ReactNode;
}

/** Tier B：可配置强条红线横幅（用于高压供配电安全与结构通用规范底线工具顶部）。 */
export function TierBComplianceBanner({
  domain,
  title,
  children,
}: TierBComplianceBannerProps) {
  const defaultTitle =
    domain === "electrical" ? "强条与高压红线：" : "通用规范红线：";
  return (
    <div className={styles.safetyBannerB} role="alert">
      <ShieldWarning
        aria-hidden="true"
        className={styles.alertIcon}
        size={20}
      />
      <div>
        <strong>{title ?? defaultTitle}</strong>
        {children ??
          (domain === "electrical" ? (
            <>
              严禁应急电源与备用电源并列运行；严禁借用或断开
              PEN；共用接地电阻须取各系统最小值（
              <code>GB 55024-2022</code>
              ），本工具仅作供配电系统方案估算，不覆盖高压输变电及全网仿真整定。
            </>
          ) : (
            <>
              严禁混用承载能力与正常使用<strong>极限状态</strong>分项系数（
              <code>GB 55001 / 55002 / 55008-2021</code>
              ）；仅采用现行结构材料牌号与不低于 C25
              的结构混凝土；本工具仅作单个构件本地处理估算，不用于整楼结构建模。
            </>
          ))}
      </div>
    </div>
  );
}

interface TierCStandardDetailsProps {
  summary?: string;
  formulas: readonly string[];
  references: readonly StandardRef[];
  defaultOpen?: boolean;
}

/** Tier C：底部可折叠计算公式、适用边界与依据国标条款面板。 */
export function TierCStandardDetails({
  summary = "计算公式、适用边界与依据国标条款（点击展开）",
  formulas,
  references,
  defaultOpen = false,
}: TierCStandardDetailsProps) {
  return (
    <details className={styles.detailsBlock} open={defaultOpen}>
      <summary>{summary}</summary>
      <div className={styles.detailsBody}>
        {formulas.map((formula) => (
          <div key={formula}>
            <code>{formula}</code>
          </div>
        ))}
        <ul className={styles.refList}>
          {references.map((ref) => (
            <li key={`${ref.code}-${ref.clause ?? ""}`}>
              <strong>{ref.code}</strong>
              {ref.clause ? `（${ref.clause}）` : ""}：{ref.note}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

export interface SubMetricItem {
  readonly label: string;
  readonly value: string;
}

interface ResultMetricCardProps {
  label: string;
  value: string;
  badge?: string;
  subMetrics: readonly SubMetricItem[];
}

/** 统一主结论指标卡（大号主指标 + 3 格辅助指标）。 */
export function ResultMetricCard({
  label,
  value,
  badge,
  subMetrics,
}: ResultMetricCardProps) {
  return (
    <div className={styles.heroCard}>
      <div className={styles.heroMetricRow}>
        <div>
          <span className={styles.heroLabel}>{label}</span>
          <div className={styles.heroValue}>{value}</div>
        </div>
        {badge ? <span className="tool-meta-chip">{badge}</span> : null}
      </div>
      <div className={styles.subMetricGrid}>
        {subMetrics.map((metric) => (
          <div className={styles.miniMetric} key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 无参跨工具互链按钮组（严格剥离 query string 与 fragment）。 */
export function RelatedToolLinks({
  links,
}: {
  links: readonly RelatedToolLinkItem[];
}) {
  if (links.length === 0) return null;
  return (
    <div className={styles.relatedRow}>
      {links.map((item) => {
        const cleanHref = stripHrefQuery(item.href);
        return (
          <Link
            className={`secondary-button ${styles.relatedLink}`}
            href={cleanHref}
            key={cleanHref}
          >
            <span>{item.label}</span>
            <ArrowRight aria-hidden="true" size={14} />
          </Link>
        );
      })}
    </div>
  );
}
