"use client";

import {
  ArrowRight,
  CheckCircle,
  ShieldWarning,
  Warning,
} from "@phosphor-icons/react";
import Link from "next/link";
import type {
  ElectricianAlert,
  PresetItem,
  RelatedToolLinkItem,
  StandardRef,
} from "@/lib/electrician/common";
import { ToolError, ToolLabel } from "../shared";
import styles from "./electrician.module.css";

interface PresetBarProps<T> {
  label?: string;
  presets: readonly PresetItem<T>[];
  activeId: string | null;
  onSelect: (preset: PresetItem<T>) => void;
}

/** 顶部快捷工况/模板预设条。 */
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
        {presets.map((preset) => (
          <button
            className={`${styles.presetChip} ${activeId === preset.id ? styles.presetChipActive : ""}`}
            key={preset.id}
            onClick={() => onSelect(preset)}
            title={preset.note}
            type="button"
          >
            <strong>{preset.label}</strong>
            <span>{preset.tag}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** 三级分级告警栈：danger 复用全站 <ToolError>，warn 琥珀提示，ok 绿色通过卡片。 */
export function AlertStack({
  alerts,
}: {
  alerts: readonly ElectricianAlert[];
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

/** 档位 A：紧邻计算结果的紧凑施工估算免责条（遵循 GLOSSARY.md 词汇）。 */
export function TierADisclaimer() {
  return (
    <div className={styles.safetyTemplateA}>
      <strong>施工估算提示：</strong>
      本工具依据现行国标公开公式计算，仅供前期备料与方案
      <strong>施工估算</strong>
      参考，不替代设计院施工图或现场验收；未建模谐波、局部热阻或压降须由
      <strong>持证电工</strong>核定并实测。输入与结果均在浏览器
      <strong>本地处理</strong>。
    </div>
  );
}

/** 档位 B：接线/接地/防护等级等强电安全工具顶部常驻高压触电警示卡。 */
export function TierBHighVoltageBanner() {
  return (
    <div className={styles.safetyTemplateB} role="alert">
      <ShieldWarning
        aria-hidden="true"
        className={styles.alertIcon}
        size={20}
      />
      <div>
        <strong>高压触电危险与作业边界：</strong>
        本工具结果与原理示意仅供技术校核与参考，严禁脱离设计施工图接线；强电作业须由
        <strong>持证电工</strong>严格执行停电、验电、挂牌上锁规程，通电前须用
        500V 兆欧表及接地电阻仪实测验收。
      </div>
    </div>
  );
}

interface TierCStandardDetailsProps {
  summary?: string;
  formulas: readonly string[];
  references: readonly StandardRef[];
}

/** 档位 C：底部可折叠计算公式、适用边界与依据国标版本面板。 */
export function TierCStandardDetails({
  summary = "计算公式、适用边界与依据国标版本（点击展开）",
  formulas,
  references,
}: TierCStandardDetailsProps) {
  return (
    <details className={styles.detailsBlock}>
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

/** 无参跨页互链按钮组（严格不带 query string）。 */
export function RelatedToolLinks({
  links,
}: {
  links: readonly RelatedToolLinkItem[];
}) {
  return (
    <>
      {links.map((item) => (
        <Link
          className={`secondary-button ${styles.relatedLink}`}
          href={item.href}
          key={item.href}
        >
          <span>{item.label}</span>
          <ArrowRight aria-hidden="true" size={14} />
        </Link>
      ))}
    </>
  );
}

interface SubMetricItem {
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
    <div className={styles.heroResultCard}>
      <div className={styles.heroMetricRow}>
        <div>
          <span className={styles.heroMetricLabel}>{label}</span>
          <div className={styles.heroValue}>{value}</div>
        </div>
        {badge ? <span className="tool-meta-chip">{badge}</span> : null}
      </div>
      <div className={styles.heroSubMetrics}>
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
