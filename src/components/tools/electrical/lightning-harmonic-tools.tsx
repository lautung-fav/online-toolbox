"use client";

import { useMemo, useState } from "react";
import {
  GROUNDING_PRESETS,
  GROUNDING_SCENARIO_LIMITS,
  HARMONIC_FILTER_PRESETS,
  HARMONIC_TABLE1_VOLTAGE_LIMITS,
  LIGHTNING_CLASS_PARAMETERS,
  LIGHTNING_PRESETS,
  PARALLEL_ROD_COUNTS_BY_ARRANGEMENT,
  solveGroundingResistance,
  solveHarmonicReactorFilter,
  solveLightningRollingSphere,
  type AirTerminalRodMode,
  type ConductorShape,
  type GroundingForm,
  type GroundingResistanceInput,
  type GroundingResistanceResult,
  type GroundingScenario,
  type HarmonicBackgroundType,
  type HarmonicReactorFilterInput,
  type HarmonicVoltageKv,
  type LightningBuildingImportance,
  type LightningClassNumber,
  type LightningRollingSphereInput,
  type LightningRollingSphereResult,
  type LightningToolMode,
  type ParallelArrangement,
  type ReactancePresetKey,
  type SpacingRatioMode,
} from "@/lib/electrical/lightning-harmonic";
import {
  formatEngineeringNumber,
  parseField,
  type PresetItem,
} from "@/lib/engineering/common";
import styles from "../engineering/engineering.module.css";
import {
  AlertStack,
  EngineeringWorkspace,
  PresetBar,
  RelatedToolLinks,
  ResultMetricCard,
  TierADisclaimer,
  TierBComplianceBanner,
  TierCStandardDetails,
} from "../engineering/shared";
import { CopyButton, ToolLabel } from "../shared";

// ============================================================================
// 纯 JSX SVG 1：滚球法保护包络与 h > hr 截断警示动态剖面图
// ============================================================================

function LightningRollingSphereSvg({
  input,
  result,
}: {
  input: LightningRollingSphereInput;
  result: LightningRollingSphereResult;
}) {
  if (result.mode === "classification") {
    const dM = result.expansionWidthDM ?? 0;
    const isHighRise = result.isHighRiseDVerificationRequired;
    const strokeAccent = isHighRise ? "#d97706" : "#0284c7";

    return (
      <div className={styles.svgWrap}>
        <svg
          aria-label="建筑物等效面积 Ae 与扩大宽度 D 示意图"
          className={styles.svgResponsive}
          role="img"
          viewBox="0 0 640 216"
        >
          <rect
            fill="var(--surface)"
            height="212"
            rx="10"
            stroke="var(--line)"
            width="636"
            x="2"
            y="2"
          />
          <text fill="var(--text)" fontSize="11.5" fontWeight="700" x="20" y="26">
            建筑物等效受雷面积 Ae 平面投影（GB 50057-2010 附录 A）
          </text>
          <text
            fill={isHighRise ? "#d97706" : "#0284c7"}
            fontSize="10.5"
            fontWeight="700"
            textAnchor="end"
            x="620"
            y="26"
          >
            {isHighRise
              ? `H ≥ 100 m · 切换 D = H = ${formatEngineeringNumber(dM, 1)} m`
              : `D = √[H(200−H)] = ${formatEngineeringNumber(dM, 2)} m`}
          </text>

          {/* 扩大等效面积边界 */}
          <rect
            fill={`color-mix(in srgb, ${strokeAccent} 10%, var(--surface))`}
            height="140"
            rx="42"
            stroke={strokeAccent}
            strokeDasharray="6 4"
            strokeWidth="2"
            width="360"
            x="140"
            y="48"
          />
          {/* 建筑本体平面 */}
          <rect
            fill="var(--surface-soft)"
            height="68"
            rx="4"
            stroke="var(--text)"
            strokeWidth="2"
            width="180"
            x="230"
            y="84"
          />
          <text fill="var(--text)" fontSize="11" fontWeight="700" textAnchor="middle" x="320" y="114">
            L={formatEngineeringNumber(input.lengthM, 1)} m × W={formatEngineeringNumber(input.widthM, 1)} m
          </text>
          <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="320" y="132">
            H = {formatEngineeringNumber(input.heightM, 1)} m
          </text>

          {/* D 标注线 */}
          <line stroke={strokeAccent} strokeWidth="1.6" x1="140" x2="230" y1="118" y2="118" />
          <text fill={strokeAccent} fontSize="10" fontWeight="700" textAnchor="middle" x="185" y="111">
            D={formatEngineeringNumber(dM, 1)}m
          </text>

          <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="middle" x="320" y="203">
            Ae = {formatEngineeringNumber(result.equivalentAreaKm2 ?? Number.NaN, 5)} km² · 年预计雷击次数 N ={" "}
            {formatEngineeringNumber(result.annualLightningStrikesN ?? Number.NaN, 4)} 次/a
          </text>
        </svg>
      </div>
    );
  }

  const hr = result.rollingSphereRadiusHrM;
  const hEff = result.effectiveRodHeightM ?? Math.min(input.rodHeightM || 20, hr);
  const r0 = result.groundRadiusR0M ?? 0;
  const rx = result.targetHeightRadiusRxM ?? 0;
  const clamped = result.isHeightClamped;
  const isDouble = input.rodMode === "double";

  const groundY = 186;
  const maxVertM = Math.max(hr * 1.05, clamped ? Math.min(input.rodHeightM, hr * 1.28) : hEff * 1.15, 30);
  const scaleY = 132 / maxVertM;
  const hrPx = hr * scaleY;
  const hEffPx = hEff * scaleY;
  const rawRodPx = clamped ? Math.min(156, Math.max(hEffPx + 18, input.rodHeightM * scaleY)) : hEffPx;

  const maxSpanM = Math.max(hr * 1.2, r0 * 2.2, 60);
  const r0Px = Math.min(230, Math.max(28, (r0 / maxSpanM) * 400));
  const rxPx = Math.min(190, Math.max(16, (rx / maxSpanM) * 400));

  const rodX = isDouble ? 245 : 320;
  const spacingPx = isDouble ? Math.min(180, Math.max(48, (input.rodSpacingM / maxSpanM) * 340)) : 0;
  const rod1X = isDouble ? 320 - spacingPx / 2 : rodX;
  const rod2X = isDouble ? 320 + spacingPx / 2 : rodX;
  const rodTopY = groundY - hEffPx;
  const rawTopY = groundY - rawRodPx;
  const targetH = Math.max(0, Math.min(input.protectedHeightM || 0, maxVertM));
  const targetY = groundY - targetH * scaleY;
  const saddlePx =
    isDouble && result.midpointSaddleHeightM !== null
      ? Math.max(0, result.midpointSaddleHeightM * scaleY)
      : 0;
  const midCurveY = isDouble ? groundY - saddlePx : rodTopY;

  return (
    <div className={styles.svgWrap}>
      <svg
        aria-label="防雷滚球法保护范围动态剖面示意图"
        className={styles.svgResponsive}
        role="img"
        viewBox="0 0 640 232"
      >
        <rect
          fill="var(--surface)"
          height="228"
          rx="10"
          stroke={clamped ? "#d97706" : "var(--line)"}
          strokeWidth={clamped ? "1.6" : "1"}
          width="636"
          x="2"
          y="2"
        />

        {/* 滚球虚拟圆 */}
        <circle
          cx={Math.max(hrPx + 14, rod1X - r0Px * 0.58)}
          cy={groundY - hrPx}
          fill="color-mix(in srgb, #0284c7 8%, transparent)"
          r={hrPx}
          stroke="#0284c7"
          strokeDasharray="5 4"
          strokeWidth="1.5"
        />
        <text fill="#0284c7" fontSize="10.5" fontWeight="700" x="20" y="24">
          滚球半径 hr = {hr} m（第{input.lightningClass === 1 ? "一" : input.lightningClass === 2 ? "二" : "三"}类防雷）
        </text>

        {/* 截断警示徽章 */}
        {clamped && (
          <g>
            <rect className={styles.svgDangerRect} height="22" rx="6" width="224" x="396" y="10" />
            <text className={styles.svgDangerText} fontSize="10" fontWeight="700" textAnchor="middle" x="508" y="25">
              h &gt; hr 强制截断：h_eff = {hr} m
            </text>
          </g>
        )}

        {/* 保护包络阴影 */}
        <path
          d={
            isDouble
              ? result.jointProtectionActive
                ? `M ${rod1X - r0Px * 0.85} ${groundY} Q ${rod1X - r0Px * 0.35} ${groundY - hEffPx * 0.35} ${rod1X} ${rodTopY} Q 320 ${midCurveY + 14} ${rod2X} ${rodTopY} Q ${rod2X + r0Px * 0.35} ${groundY - hEffPx * 0.35} ${rod2X + r0Px * 0.85} ${groundY} Z`
                : `M ${rod1X - r0Px * 0.75} ${groundY} Q ${rod1X - r0Px * 0.3} ${groundY - hEffPx * 0.35} ${rod1X} ${rodTopY} Q ${rod1X + r0Px * 0.3} ${groundY - hEffPx * 0.35} ${rod1X + r0Px * 0.75} ${groundY} M ${rod2X - r0Px * 0.75} ${groundY} Q ${rod2X - r0Px * 0.3} ${groundY - hEffPx * 0.35} ${rod2X} ${rodTopY} Q ${rod2X + r0Px * 0.3} ${groundY - hEffPx * 0.35} ${rod2X + r0Px * 0.75} ${groundY}`
              : `M ${rod1X - r0Px} ${groundY} Q ${rod1X - r0Px * 0.45} ${groundY - hEffPx * 0.35} ${rod1X} ${rodTopY} Q ${rod1X + r0Px * 0.45} ${groundY - hEffPx * 0.35} ${rod1X + r0Px} ${groundY} Z`
          }
          fill="color-mix(in srgb, #0284c7 14%, var(--surface))"
          stroke="#0284c7"
          strokeWidth="2"
        />

        {/* 被保护高度辅助线与被保护物 */}
        <line stroke="#f59e0b" strokeDasharray="4 3" strokeWidth="1.4" x1="72" x2="568" y1={targetY} y2={targetY} />
        <rect
          fill="color-mix(in srgb, #f59e0b 18%, var(--surface))"
          height={Math.max(4, groundY - targetY)}
          stroke={input.protectedHeightM > hEff ? "#dc2626" : "#d97706"}
          strokeWidth="1.5"
          width="42"
          x={Math.min(540, (isDouble ? rod2X : rod1X) + Math.max(24, rxPx * 0.45))}
          y={targetY}
        />
        <text
          fill={input.protectedHeightM > hEff ? "#dc2626" : "#d97706"}
          fontSize="10"
          fontWeight="700"
          x={Math.min(542, (isDouble ? rod2X : rod1X) + Math.max(24, rxPx * 0.45) + 48)}
          y={Math.min(groundY - 6, targetY + 12)}
        >
          hx={formatEngineeringNumber(input.protectedHeightM, 1)}m
        </text>

        {/* 超高截断虚线杆段（h > hr 时显示） */}
        {clamped && (
          <g>
            <line stroke="#dc2626" strokeDasharray="4 3" strokeWidth="2.5" x1={rod1X} x2={rod1X} y1={rawTopY} y2={rodTopY} />
            <circle cx={rod1X} cy={rawTopY} fill="none" r="4" stroke="#dc2626" strokeWidth="1.8" />
            {isDouble && (
              <>
                <line stroke="#dc2626" strokeDasharray="4 3" strokeWidth="2.5" x1={rod2X} x2={rod2X} y1={rawTopY} y2={rodTopY} />
                <circle cx={rod2X} cy={rawTopY} fill="none" r="4" stroke="#dc2626" strokeWidth="1.8" />
              </>
            )}
          </g>
        )}

        {/* 有效计算接闪杆 */}
        <line stroke="var(--text)" strokeWidth="3.5" x1={rod1X} x2={rod1X} y1={rodTopY} y2={groundY} />
        <circle cx={rod1X} cy={rodTopY} fill="#dc2626" r="4" />
        <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="middle" x={rod1X} y={rodTopY - 9}>
          {clamped ? `h_eff=${hEff}m` : `h=${hEff}m`}
        </text>

        {isDouble && (
          <>
            <line stroke="var(--text)" strokeWidth="3.5" x1={rod2X} x2={rod2X} y1={rodTopY} y2={groundY} />
            <circle cx={rod2X} cy={rodTopY} fill="#dc2626" r="4" />
            <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="middle" x={rod2X} y={rodTopY - 9}>
              D={formatEngineeringNumber(input.rodSpacingM, 1)}m
            </text>
          </>
        )}

        {/* 地面与底栏指标 */}
        <line stroke="var(--text-soft)" strokeWidth="2" x1="20" x2="620" y1={groundY} y2={groundY} />
        <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="middle" x="320" y="210">
          地面保护半径 r0 = {formatEngineeringNumber(r0, 2)} m · hx 处 rx = {formatEngineeringNumber(rx, 2)} m
          {isDouble && result.midpointWidthB0M !== null
            ? ` · 中点最小宽度 b0 = ${formatEngineeringNumber(result.midpointWidthB0M, 2)} m`
            : ""}
        </text>
      </svg>
    </div>
  );
}

// ============================================================================
// 纯 JSX SVG 2：接地极与复合接地网几何轮廓示意图
// ============================================================================

function GroundingGridSvg({
  input,
  result,
}: {
  input: GroundingResistanceInput;
  result: GroundingResistanceResult;
}) {
  const pass = result.compliant;
  const rText =
    result.estimatedResistanceOhm !== null
      ? `${formatEngineeringNumber(result.estimatedResistanceOhm, 2)} Ω`
      : "—";
  const statusStroke = pass ? "#16a34a" : "#dc2626";

  return (
    <div className={styles.svgWrap}>
      <svg
        aria-label="接地极与复合接地网几何轮廓示意图"
        className={styles.svgResponsive}
        role="img"
        viewBox="0 0 640 222"
      >
        <rect
          fill="var(--surface)"
          height="218"
          rx="10"
          stroke="var(--line)"
          width="636"
          x="2"
          y="2"
        />
        <text fill="var(--text)" fontSize="11.5" fontWeight="700" x="20" y="25">
          {input.form === "composite-grid"
            ? "闭合复合接地网平面轮廓（附录 A.0.3）"
            : input.form === "parallel-vertical"
              ? `并联垂直接地极布置示意（${input.parallelArrangement === "perimeter" ? "环形" : "一字形"} ${input.parallelCount} 根）`
              : input.form === "horizontal"
                ? "水平接地极埋设剖面（附录 A.0.2）"
                : "单根垂直接地极土壤散流剖面（附录 A.0.1）"}
        </text>
        <text fill={statusStroke} fontSize="10.5" fontWeight="700" textAnchor="end" x="620" y="25">
          R = {rText}（限值 ≤ {result.limitOhm} Ω · {pass ? "满足" : "超限"}）
        </text>

        {input.form === "composite-grid" ? (
          <g>
            {/* 地网外框 */}
            <rect
              fill="color-mix(in srgb, #0284c7 8%, var(--surface))"
              height="120"
              rx="4"
              stroke="#0284c7"
              strokeWidth="2.8"
              width="280"
              x="160"
              y="54"
            />
            {/* 网孔网格线 */}
            {[230, 300, 370].map((vx) => (
              <line key={vx} stroke="#0284c7" strokeWidth="1.6" x1={vx} x2={vx} y1="54" y2="174" />
            ))}
            {[94, 134].map((hy) => (
              <line key={hy} stroke="#0284c7" strokeWidth="1.6" x1="160" x2="440" y1={hy} y2={hy} />
            ))}
            {/* 尺寸与参数标注 */}
            <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="middle" x="300" y="47">
              长 L1 = {formatEngineeringNumber(input.gridLengthM, 1)} m · 周长 L0 ={" "}
              {formatEngineeringNumber(result.gridPerimeterM ?? Number.NaN, 1)} m
            </text>
            <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="end" x="148" y="118">
              宽 L2={formatEngineeringNumber(input.gridWidthM, 1)}m
            </text>
            <text fill="var(--text-muted)" fontSize="10" x="458" y="88">
              面积 S = {formatEngineeringNumber(result.gridAreaM2 ?? Number.NaN, 0)} m²
            </text>
            <text fill="var(--text-muted)" fontSize="10" x="458" y="108">
              水平总长 L = {formatEngineeringNumber(input.totalHorizontalLengthM, 0)} m
            </text>
            <text fill="var(--text-muted)" fontSize="10" x="458" y="128">
              埋深 h = {formatEngineeringNumber(input.burialDepthM, 2)} m
            </text>
            <text fill="#0284c7" fontSize="10" fontWeight="700" x="458" y="148">
              ρ = {formatEngineeringNumber(input.soilResistivityOhmM, 0)} Ω·m
            </text>
          </g>
        ) : input.form === "parallel-vertical" ? (
          <g>
            <line stroke="var(--text-soft)" strokeWidth="2" x1="40" x2="600" y1="68" y2="68" />
            <text fill="var(--text-muted)" fontSize="9.5" x="44" y="61">
              地面线
            </text>
            {/* 水平连接母线 */}
            <line stroke="#0284c7" strokeWidth="2.8" x1="120" x2="520" y1="88" y2="88" />
            {Array.from({ length: Math.min(8, Math.max(2, Math.round(input.parallelCount))) }).map(
              (_, idx, arr) => {
                const x = 120 + (idx * 400) / Math.max(1, arr.length - 1);
                return (
                  <g key={x}>
                    <line stroke="#0284c7" strokeWidth="4" x1={x} x2={x} y1="88" y2="176" />
                    <circle cx={x} cy="88" fill="#0284c7" r="3.5" />
                  </g>
                );
              },
            )}
            <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="middle" x="320" y="198">
              n = {input.parallelCount} 根并联 · l = {formatEngineeringNumber(input.verticalLengthM, 2)} m · 利用系数 η ={" "}
              {formatEngineeringNumber(result.utilizationFactorEta ?? Number.NaN, 2)} · 单极 Rv ={" "}
              {formatEngineeringNumber(result.singleVerticalOhm ?? Number.NaN, 2)} Ω
            </text>
          </g>
        ) : input.form === "horizontal" ? (
          <g>
            <line stroke="var(--text-soft)" strokeWidth="2" x1="40" x2="600" y1="74" y2="74" />
            <line stroke="#0284c7" strokeWidth="5" x1="110" x2="530" y1="126" y2="126" />
            <line stroke="var(--text-muted)" strokeDasharray="3 3" strokeWidth="1.3" x1="160" x2="160" y1="74" y2="126" />
            <text fill="var(--text)" fontSize="10" fontWeight="700" x="168" y="104">
              埋深 h = {formatEngineeringNumber(input.burialDepthM, 2)} m
            </text>
            <text fill="#0284c7" fontSize="11" fontWeight="700" textAnchor="middle" x="320" y="150">
              水平接地极总长 L = {formatEngineeringNumber(input.horizontalLengthM, 1)} m · 形状系数 A ={" "}
              {formatEngineeringNumber(input.horizontalShapeFactorA, 2)}
            </text>
            <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="320" y="194">
              等效直径 d = {formatEngineeringNumber((result.equivalentDiameterM ?? 0) * 1000, 1)} mm · ρ ={" "}
              {formatEngineeringNumber(input.soilResistivityOhmM, 0)} Ω·m
            </text>
          </g>
        ) : (
          <g>
            <line stroke="var(--text-soft)" strokeWidth="2" x1="60" x2="580" y1="72" y2="72" />
            {/* 散流半圆等势线 */}
            <path d="M 250 72 A 70 70 0 0 0 390 72" fill="none" stroke="#0284c7" strokeDasharray="4 4" strokeOpacity="0.45" strokeWidth="1.5" />
            <path d="M 215 72 A 105 105 0 0 0 425 72" fill="none" stroke="#0284c7" strokeDasharray="4 4" strokeOpacity="0.3" strokeWidth="1.5" />
            {/* 单根垂直接地极 */}
            <line stroke="#0284c7" strokeWidth="6" x1="320" x2="320" y1="60" y2="176" />
            <text fill="var(--text)" fontSize="10.5" fontWeight="700" x="344" y="122">
              长度 l = {formatEngineeringNumber(input.verticalLengthM, 2)} m
            </text>
            <text fill="var(--text-muted)" fontSize="10" x="344" y="140">
              等效直径 d = {formatEngineeringNumber((result.equivalentDiameterM ?? 0) * 1000, 1)} mm
            </text>
            <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="middle" x="320" y="204">
              ρ = {formatEngineeringNumber(input.soilResistivityOhmM, 0)} Ω·m · 单极估算阻值 Rv = {rText}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

// ============================================================================
// 1. 建筑物防雷分类与滚球法保护范围（lightning-rolling-sphere）
// ============================================================================

export function LightningRollingSphereTool() {
  const initial = LIGHTNING_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(LIGHTNING_PRESETS[0].id);
  const [mode, setMode] = useState<LightningToolMode>(initial.mode);
  const [lengthRaw, setLengthRaw] = useState(String(initial.lengthM));
  const [widthRaw, setWidthRaw] = useState(String(initial.widthM));
  const [heightRaw, setHeightRaw] = useState(String(initial.heightM));
  const [tdRaw, setTdRaw] = useState(String(initial.thunderstormDaysTd));
  const [kRaw, setKRaw] = useState(String(initial.correctionFactorK));
  const [importance, setImportance] = useState<LightningBuildingImportance>(
    initial.buildingImportance,
  );
  const [lightningClass, setLightningClass] = useState<LightningClassNumber>(
    initial.lightningClass,
  );
  const [rodMode, setRodMode] = useState<AirTerminalRodMode>(initial.rodMode);
  const [rodHeightRaw, setRodHeightRaw] = useState(String(initial.rodHeightM));
  const [rodSpacingRaw, setRodSpacingRaw] = useState(String(initial.rodSpacingM));
  const [protectedHeightRaw, setProtectedHeightRaw] = useState(String(initial.protectedHeightM));

  const parsedInput = useMemo<LightningRollingSphereInput>(
    () => ({
      mode,
      lengthM: parseField(lengthRaw),
      widthM: parseField(widthRaw),
      heightM: parseField(heightRaw),
      thunderstormDaysTd: parseField(tdRaw),
      correctionFactorK: parseField(kRaw),
      buildingImportance: importance,
      lightningClass,
      rodMode,
      rodHeightM: parseField(rodHeightRaw),
      rodSpacingM: parseField(rodSpacingRaw),
      protectedHeightM: parseField(protectedHeightRaw),
    }),
    [
      mode,
      lengthRaw,
      widthRaw,
      heightRaw,
      tdRaw,
      kRaw,
      importance,
      lightningClass,
      rodMode,
      rodHeightRaw,
      rodSpacingRaw,
      protectedHeightRaw,
    ],
  );

  const result = useMemo(() => solveLightningRollingSphere(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<LightningRollingSphereInput>) => {
    setActivePresetId(preset.id);
    setMode(preset.data.mode);
    setLengthRaw(String(preset.data.lengthM));
    setWidthRaw(String(preset.data.widthM));
    setHeightRaw(String(preset.data.heightM));
    setTdRaw(String(preset.data.thunderstormDaysTd));
    setKRaw(String(preset.data.correctionFactorK));
    setImportance(preset.data.buildingImportance);
    setLightningClass(preset.data.lightningClass);
    setRodMode(preset.data.rodMode);
    setRodHeightRaw(String(preset.data.rodHeightM));
    setRodSpacingRaw(String(preset.data.rodSpacingM));
    setProtectedHeightRaw(String(preset.data.protectedHeightM));
  };

  const copyText = useMemo(() => {
    if (mode === "classification") {
      return [
        "建筑物防雷分类与年预计雷击次数（GB 50057-2010 附录 A）",
        `尺寸 L×W×H：${lengthRaw}×${widthRaw}×${heightRaw} m · Td=${tdRaw} d/a · k=${kRaw}`,
        `扩大宽度 D：${formatEngineeringNumber(result.expansionWidthDM ?? Number.NaN, 2)} m${result.isHighRiseDVerificationRequired ? "（H ≥ 100 m 按 D = H 复核）" : ""}`,
        `等效面积 Ae：${formatEngineeringNumber(result.equivalentAreaKm2 ?? Number.NaN, 5)} km² · 年预计雷击次数 N：${formatEngineeringNumber(result.annualLightningStrikesN ?? Number.NaN, 4)} 次/a`,
        `分类结论：${result.recommendedClassLabel}（滚球半径 hr = ${result.rollingSphereRadiusHrM} m，屋面网格 ${result.roofMeshSizeText}）`,
        "工程估算提示：本结果仅供供配电与防雷方案比选复核参考，不替代正式设计文件及审图结论。",
      ].join("\n");
    }
    return [
      `防雷滚球法保护范围（第${lightningClass === 1 ? "一" : lightningClass === 2 ? "二" : "三"}类 · hr=${result.rollingSphereRadiusHrM} m）`,
      `接闪杆模式：${rodMode === "double" ? `双等高杆（D=${rodSpacingRaw} m）` : "单支杆"} · 杆高 h=${rodHeightRaw} m（有效计算高度 h_eff=${formatEngineeringNumber(result.effectiveRodHeightM ?? Number.NaN, 2)} m）`,
      `地面保护半径 r0：${formatEngineeringNumber(result.groundRadiusR0M ?? Number.NaN, 2)} m · hx=${protectedHeightRaw} m 保护半径 rx：${formatEngineeringNumber(result.targetHeightRadiusRxM ?? Number.NaN, 2)} m`,
      result.midpointWidthB0M !== null
        ? `双杆中心垂直平分线最小保护宽度 b0：${formatEngineeringNumber(result.midpointWidthB0M, 2)} m`
        : "单支保护模式",
      "工程估算提示：本结果仅供工程估算与复核参考，不替代正式设计文件及审图结论。",
    ].join("\n");
  }, [
    mode,
    lengthRaw,
    widthRaw,
    heightRaw,
    tdRaw,
    kRaw,
    lightningClass,
    rodMode,
    rodSpacingRaw,
    rodHeightRaw,
    protectedHeightRaw,
    result,
  ]);

  return (
    <EngineeringWorkspace domain="electrical">
      <TierBComplianceBanner domain="electrical">
        依据 <code>GB 50057-2010</code> 与 <code>GB 55024-2022</code>：第一类防雷以爆炸危险场所性质直接划定，不得以年预计雷击次数 <code>N</code> 放宽；滚球法当接闪杆高度 <code>h &gt; hr</code> 时严禁外推，必须强制截断取 <code>h_eff = hr</code>；建筑 <code>H ≥ 100 m</code> 时不得套用 <code>√[H(200−H)]</code>。
      </TierBComplianceBanner>

      <PresetBar
        activeId={activePresetId}
        label="典型防雷分类与滚球法工况预设（点击一键填入）"
        onSelect={handlePreset}
        presets={LIGHTNING_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>计算模式与防雷几何参数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>计算模式切换</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${mode === "rolling-sphere" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMode("rolling-sphere");
                  }}
                  type="button"
                >
                  模式 B：滚球法保护范围
                </button>
                <button
                  className={`${styles.segButton} ${mode === "classification" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMode("classification");
                  }}
                  type="button"
                >
                  模式 A：防雷分类与雷击次数 N
                </button>
              </div>
            </div>

            {mode === "classification" ? (
              <>
                <div>
                  <ToolLabel htmlFor="lt-len">建筑长度 L (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="lt-len"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setLengthRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={lengthRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="lt-wid">建筑宽度 W (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="lt-wid"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setWidthRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={widthRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="lt-hei">建筑高度 H (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="lt-hei"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setHeightRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={heightRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="lt-td">年平均雷暴日 Td (d/a)</ToolLabel>
                  <input
                    className="tool-input"
                    id="lt-td"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setTdRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={tdRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="lt-k">校正系数 k</ToolLabel>
                  <input
                    className="tool-input"
                    id="lt-k"
                    inputMode="decimal"
                    max={3}
                    min={0.5}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setKRaw(e.target.value);
                    }}
                    step="0.1"
                    type="number"
                    value={kRaw}
                  />
                  <div className={styles.quickChipsRow}>
                    {[
                      { val: "1", label: "1.0 一般" },
                      { val: "1.5", label: "1.5 临水/风口" },
                      { val: "1.7", label: "1.7 金属屋面未接地" },
                      { val: "2", label: "2.0 山顶/旷野" },
                    ].map((item) => (
                      <button
                        className={`${styles.quickChip} ${Number(kRaw) === Number(item.val) ? styles.quickChipActive : ""}`}
                        key={item.val}
                        onClick={() => {
                          setActivePresetId(null);
                          setKRaw(item.val);
                        }}
                        type="button"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <ToolLabel htmlFor="lt-imp">建筑物重要性与使用性质</ToolLabel>
                  <select
                    className="tool-input"
                    id="lt-imp"
                    onChange={(e) => {
                      setActivePresetId(null);
                      setImportance(e.target.value as LightningBuildingImportance);
                    }}
                    value={importance}
                  >
                    <option value="general-civil-industrial">
                      一般民用/工业建筑（N &gt; 0.25 二类，0.05–0.25 三类）
                    </option>
                    <option value="important-public-fire">
                      重要公共/人员密集/火灾危险（N &gt; 0.05 二类，0.01–0.05 三类）
                    </option>
                    <option value="national-archive-hall">
                      国家级重点文物/大型会堂/省级以上大型档案馆（直接二类）
                    </option>
                    <option value="explosive-special">
                      0 区 / 20 区爆炸危险场所等重大危险建筑（直接一类）
                    </option>
                  </select>
                </div>
              </>
            ) : (
              <>
                <div>
                  <ToolLabel>防雷类别（决定滚球半径 hr）</ToolLabel>
                  <div className={styles.segmentedRow}>
                    {([1, 2, 3] as const).map((cls) => (
                      <button
                        className={`${styles.segButton} ${lightningClass === cls ? styles.segButtonActive : ""}`}
                        key={cls}
                        onClick={() => {
                          setActivePresetId(null);
                          setLightningClass(cls);
                        }}
                        type="button"
                      >
                        {cls === 1 ? "一类 hr=30m" : cls === 2 ? "二类 hr=45m" : "三类 hr=60m"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <ToolLabel>接闪杆布置形式</ToolLabel>
                  <div className={styles.segmentedRow}>
                    <button
                      className={`${styles.segButton} ${rodMode === "single" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setRodMode("single");
                      }}
                      type="button"
                    >
                      单支接闪杆
                    </button>
                    <button
                      className={`${styles.segButton} ${rodMode === "double" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setRodMode("double");
                      }}
                      type="button"
                    >
                      双等高接闪杆
                    </button>
                  </div>
                </div>

                <div>
                  <ToolLabel htmlFor="lt-rod-h">接闪杆高度 h (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="lt-rod-h"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setRodHeightRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={rodHeightRaw}
                  />
                </div>

                {rodMode === "double" && (
                  <div>
                    <ToolLabel htmlFor="lt-rod-d">两杆水平间距 D (m)</ToolLabel>
                    <input
                      className="tool-input"
                      id="lt-rod-d"
                      inputMode="decimal"
                      min={1}
                      onChange={(e) => {
                        setActivePresetId(null);
                        setRodSpacingRaw(e.target.value);
                      }}
                      step="1"
                      type="number"
                      value={rodSpacingRaw}
                    />
                  </div>
                )}

                <div>
                  <ToolLabel htmlFor="lt-hx">被保护物高度 hx (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="lt-hx"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setProtectedHeightRaw(e.target.value);
                    }}
                    step="0.5"
                    type="number"
                    value={protectedHeightRaw}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <div className="tool-panel">
          <h3>{mode === "classification" ? "防雷分类与等效面积结果" : "滚球法保护包络与剖面图"}</h3>

          {mode === "classification" ? (
            <ResultMetricCard
              badge={result.recommendedClassLabel}
              label="年预计雷击次数 N"
              subMetrics={[
                {
                  label: "等效受雷面积 Ae",
                  value: `${formatEngineeringNumber(result.equivalentAreaKm2 ?? Number.NaN, 5)} km²`,
                },
                {
                  label: result.isHighRiseDVerificationRequired ? "扩大宽度 (D=H)" : "扩大宽度 D",
                  value: `${formatEngineeringNumber(result.expansionWidthDM ?? Number.NaN, 2)} m`,
                },
                {
                  label: "屋面接闪网格",
                  value: result.roofMeshSizeText,
                },
              ]}
              value={`${formatEngineeringNumber(result.annualLightningStrikesN ?? Number.NaN, 4)} 次/a`}
            />
          ) : (
            <ResultMetricCard
              badge={
                result.isHeightClamped
                  ? `hr=${result.rollingSphereRadiusHrM} m（已截断）`
                  : `hr=${result.rollingSphereRadiusHrM} m`
              }
              label="地面最大保护半径 r0"
              subMetrics={[
                {
                  label: `hx=${protectedHeightRaw || 0} m 处保护半径 rx`,
                  value: `${formatEngineeringNumber(result.targetHeightRadiusRxM ?? Number.NaN, 2)} m`,
                },
                {
                  label: "有效计算高度 h_eff",
                  value: `${formatEngineeringNumber(result.effectiveRodHeightM ?? Number.NaN, 2)} m`,
                },
                {
                  label: rodMode === "double" ? "双杆中点最小宽度 b0" : "屋面接闪网格参考",
                  value:
                    rodMode === "double"
                      ? `${formatEngineeringNumber(result.midpointWidthB0M ?? Number.NaN, 2)} m`
                      : result.roofMeshSizeText,
                },
              ]}
              value={`${formatEngineeringNumber(result.groundRadiusR0M ?? Number.NaN, 2)} m`}
            />
          )}

          <LightningRollingSphereSvg input={parsedInput} result={result} />

          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>防雷类别</th>
                  <th>滚球半径 hr</th>
                  <th>屋面接闪网格</th>
                  <th>引下线间距</th>
                </tr>
              </thead>
              <tbody>
                {([1, 2, 3] as const).map((cls) => {
                  const meta = LIGHTNING_CLASS_PARAMETERS[cls];
                  const active = result.recommendedClass === cls;
                  return (
                    <tr className={active ? styles.dataRowActive : ""} key={cls}>
                      <td>{meta.label}</td>
                      <td>{meta.hrM} m</td>
                      <td>{meta.roofMeshSizeText}</td>
                      <td>{meta.downConductorSpacingText}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/grounding-resistance", label: "接地极与复合接地网阻值估算" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "年预计雷击次数：N = k · Ng · Ae；Ng = 0.1 · Td；当 H < 100 m 时 D = √[H(200 − H)]，Ae = [LW + 2(L + W)D + πD²] × 10⁻⁶；当 H ≥ 100 m 时按 D = H（式 A.0.3-5）复核",
          "单支接闪杆（h_eff = min(h, hr)）：r0 = √[h_eff(2hr − h_eff)]；rx = r0 − √[hx(2hr − hx)]",
          "双等高接闪杆（D < 2r0）：b0 = r0 − D/2；中点联合保护上边线高度 h0 = h_eff − hr + √[hr² − (D/2)²]",
        ]}
        references={[
          {
            code: "GB 50057-2010",
            clause: "第 3.0.2–3.0.4 条 / 第 5.2.12 条 / 附录 A / 附录 D",
            note: "建筑物防雷分类阈值、一/二/三类滚球半径 30/45/60 m、屋面网格及单/双等高接闪杆计算口径。",
          },
          {
            code: "GB 55024-2022",
            clause: "第 7.2.7 条",
            note: "建筑防雷、强电与智能化共用接地系统时，接地电阻必须满足各系统中的最小值。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}

// ============================================================================
// 2. 接地极与复合接地网阻值估算（grounding-resistance）
// ============================================================================

export function GroundingResistanceTool() {
  const initial = GROUNDING_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(GROUNDING_PRESETS[0].id);
  const [scenario, setScenario] = useState<GroundingScenario>(initial.scenario);
  const [rhoRaw, setRhoRaw] = useState(String(initial.soilResistivityOhmM));
  const [form, setForm] = useState<GroundingForm>(initial.form);
  const [conductorShape, setConductorShape] = useState<ConductorShape>(initial.conductorShape);
  const [dimMmRaw, setDimMmRaw] = useState(String(initial.conductorDimMm));
  const [verticalLenRaw, setVerticalLenRaw] = useState(String(initial.verticalLengthM));
  const [parallelCountRaw, setParallelCountRaw] = useState(String(initial.parallelCount));
  const [parallelArrangement, setParallelArrangement] = useState<ParallelArrangement>(
    initial.parallelArrangement,
  );
  const [spacingRatioMode, setSpacingRatioMode] = useState<SpacingRatioMode>(
    initial.spacingRatioMode,
  );
  const [customEtaRaw, setCustomEtaRaw] = useState(String(initial.customEta));
  const [gridLenRaw, setGridLenRaw] = useState(String(initial.gridLengthM));
  const [gridWidRaw, setGridWidRaw] = useState(String(initial.gridWidthM));
  const [totalHorizLenRaw, setTotalHorizLenRaw] = useState(String(initial.totalHorizontalLengthM));
  const [depthRaw, setDepthRaw] = useState(String(initial.burialDepthM));
  const [horizLenRaw, setHorizLenRaw] = useState(String(initial.horizontalLengthM));
  const [shapeARaw, setShapeARaw] = useState(String(initial.horizontalShapeFactorA));

  const parsedInput = useMemo<GroundingResistanceInput>(
    () => ({
      scenario,
      soilResistivityOhmM: parseField(rhoRaw),
      form,
      conductorShape,
      conductorDimMm: parseField(dimMmRaw),
      verticalLengthM: parseField(verticalLenRaw),
      parallelCount: parseField(parallelCountRaw),
      parallelArrangement,
      spacingRatioMode,
      customEta: parseField(customEtaRaw),
      gridLengthM: parseField(gridLenRaw),
      gridWidthM: parseField(gridWidRaw),
      totalHorizontalLengthM: parseField(totalHorizLenRaw),
      burialDepthM: parseField(depthRaw),
      horizontalLengthM: parseField(horizLenRaw),
      horizontalShapeFactorA: parseField(shapeARaw),
    }),
    [
      scenario,
      rhoRaw,
      form,
      conductorShape,
      dimMmRaw,
      verticalLenRaw,
      parallelCountRaw,
      parallelArrangement,
      spacingRatioMode,
      customEtaRaw,
      gridLenRaw,
      gridWidRaw,
      totalHorizLenRaw,
      depthRaw,
      horizLenRaw,
      shapeARaw,
    ],
  );

  const result = useMemo(() => solveGroundingResistance(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<GroundingResistanceInput>) => {
    setActivePresetId(preset.id);
    setScenario(preset.data.scenario);
    setRhoRaw(String(preset.data.soilResistivityOhmM));
    setForm(preset.data.form);
    setConductorShape(preset.data.conductorShape);
    setDimMmRaw(String(preset.data.conductorDimMm));
    setVerticalLenRaw(String(preset.data.verticalLengthM));
    setParallelCountRaw(String(preset.data.parallelCount));
    setParallelArrangement(preset.data.parallelArrangement);
    setSpacingRatioMode(preset.data.spacingRatioMode);
    setCustomEtaRaw(String(preset.data.customEta));
    setGridLenRaw(String(preset.data.gridLengthM));
    setGridWidRaw(String(preset.data.gridWidthM));
    setTotalHorizLenRaw(String(preset.data.totalHorizontalLengthM));
    setDepthRaw(String(preset.data.burialDepthM));
    setHorizLenRaw(String(preset.data.horizontalLengthM));
    setShapeARaw(String(preset.data.horizontalShapeFactorA));
  };

  const scenarioMeta = GROUNDING_SCENARIO_LIMITS[scenario];
  const discreteCounts = PARALLEL_ROD_COUNTS_BY_ARRANGEMENT[parallelArrangement];

  const copyText = useMemo(
    () =>
      [
        `接地极与复合接地网阻值估算（${scenarioMeta.label} · 限值 ≤ ${result.limitOhm} Ω）`,
        `土壤电阻率 ρ = ${rhoRaw} Ω·m · 接地形式：${form}`,
        `估算工频接地电阻：${formatEngineeringNumber(result.estimatedResistanceOhm ?? Number.NaN, 2)} Ω（${result.compliant ? "满足" : "超限"}，占限值 ${formatEngineeringNumber(result.ratioToLimitPct ?? Number.NaN, 1)}%）`,
        `等效直径 d = ${formatEngineeringNumber((result.equivalentDiameterM ?? Number.NaN) * 1000, 1)} mm`,
        "工程估算提示：本结果仅供工程估算与复核参考，不替代正式设计文件及现场实测验收结论。",
      ].join("\n"),
    [scenarioMeta.label, result, rhoRaw, form],
  );

  return (
    <EngineeringWorkspace domain="electrical">
      <TierBComplianceBanner domain="electrical">
        依据 <code>GB 55024-2022</code> 第 7.2.7 条（全文强制）：建筑共用接地装置的接地电阻必须按各系统中的<strong>最小值</strong>确定（综合建筑常规 <strong>≤ 1 Ω</strong>）；实际土壤存在分层与季节干湿变化，高阻地区须辅以跨步/接触电压及防腐热稳定校核。
      </TierBComplianceBanner>

      <PresetBar
        activeId={activePresetId}
        label="典型接地网与人工接地极工况预设（点击一键填入）"
        onSelect={handlePreset}
        presets={GROUNDING_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>接地场景、土壤电阻率与布置尺寸</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>接地场景与规范限值</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "shared", label: "共用 ≤1 Ω" },
                    { id: "working", label: "工作 ≤4 Ω" },
                    { id: "lightning-10", label: "防雷 ≤10 Ω" },
                    { id: "lightning-30", label: "放宽 ≤30 Ω" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${scenario === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setScenario(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="gr-rho">土壤电阻率 ρ (Ω·m)</ToolLabel>
              <input
                className="tool-input"
                id="gr-rho"
                inputMode="decimal"
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setRhoRaw(e.target.value);
                }}
                step="10"
                type="number"
                value={rhoRaw}
              />
            </div>

            <div>
              <ToolLabel>接地装置形式</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "composite-grid", label: "闭合复合网" },
                    { id: "parallel-vertical", label: "并联垂直极" },
                    { id: "single-vertical", label: "单根垂直极" },
                    { id: "horizontal", label: "水平接地极" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${form === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setForm(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="gr-shape">接地体截面型式</ToolLabel>
              <select
                className="tool-input"
                id="gr-shape"
                onChange={(e) => {
                  setActivePresetId(null);
                  setConductorShape(e.target.value as ConductorShape);
                }}
                value={conductorShape}
              >
                <option value="flat">扁钢（等效 d = b / 2）</option>
                <option value="equal-angle">等边角钢（等效 d = 0.84 b）</option>
                <option value="round">圆钢（等效 d = 外径）</option>
                <option value="pipe">钢管（等效 d = 外径 d1）</option>
                <option value="custom-diameter">自定义等效直径 d</option>
              </select>
            </div>

            <div>
              <ToolLabel htmlFor="gr-dim">
                {conductorShape === "flat"
                  ? "扁钢宽度 b (mm)"
                  : conductorShape === "equal-angle"
                    ? "角钢边宽 b (mm)"
                    : "外径 / 等效直径 (mm)"}
              </ToolLabel>
              <input
                className="tool-input"
                id="gr-dim"
                inputMode="decimal"
                min={4}
                onChange={(e) => {
                  setActivePresetId(null);
                  setDimMmRaw(e.target.value);
                }}
                step="2"
                type="number"
                value={dimMmRaw}
              />
            </div>

            {(form === "single-vertical" || form === "parallel-vertical") && (
              <div>
                <ToolLabel htmlFor="gr-vlen">垂直接地极长度 l (m)</ToolLabel>
                <input
                  className="tool-input"
                  id="gr-vlen"
                  inputMode="decimal"
                  min={0.5}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setVerticalLenRaw(e.target.value);
                  }}
                  step="0.5"
                  type="number"
                  value={verticalLenRaw}
                />
              </div>
            )}

            {form === "parallel-vertical" && (
              <>
                <div>
                  <ToolLabel>并联排列方式</ToolLabel>
                  <div className={styles.segmentedRow}>
                    <button
                      className={`${styles.segButton} ${parallelArrangement === "perimeter" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setParallelArrangement("perimeter");
                      }}
                      type="button"
                    >
                      四周环形布置
                    </button>
                    <button
                      className={`${styles.segButton} ${parallelArrangement === "line" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setParallelArrangement("line");
                      }}
                      type="button"
                    >
                      一字形排列
                    </button>
                  </div>
                </div>

                <div>
                  <ToolLabel htmlFor="gr-pcount">并联接地极根数 n</ToolLabel>
                  <input
                    className="tool-input"
                    id="gr-pcount"
                    inputMode="numeric"
                    min={2}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setParallelCountRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={parallelCountRaw}
                  />
                  <div className={styles.quickChipsRow}>
                    {discreteCounts.map((n) => (
                      <button
                        className={`${styles.quickChip} ${Number(parallelCountRaw) === n ? styles.quickChipActive : ""}`}
                        key={n}
                        onClick={() => {
                          setActivePresetId(null);
                          setParallelCountRaw(String(n));
                        }}
                        type="button"
                      >
                        {n} 根
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <ToolLabel>间距比 a/l 与利用系数 η</ToolLabel>
                  <div className={styles.segmentedRow}>
                    {(
                      [
                        { id: "1", label: "a/l = 1" },
                        { id: "2", label: "a/l = 2" },
                        { id: "3", label: "a/l = 3" },
                        { id: "custom", label: "自定义 η" },
                      ] as const
                    ).map((item) => (
                      <button
                        className={`${styles.segButton} ${spacingRatioMode === item.id ? styles.segButtonActive : ""}`}
                        key={item.id}
                        onClick={() => {
                          setActivePresetId(null);
                          setSpacingRatioMode(item.id);
                        }}
                        type="button"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {spacingRatioMode === "custom" && (
                  <div>
                    <ToolLabel htmlFor="gr-eta">自定义利用系数 η（0 &lt; η ≤ 1）</ToolLabel>
                    <input
                      className="tool-input"
                      id="gr-eta"
                      inputMode="decimal"
                      max={1}
                      min={0.1}
                      onChange={(e) => {
                        setActivePresetId(null);
                        setCustomEtaRaw(e.target.value);
                      }}
                      step="0.05"
                      type="number"
                      value={customEtaRaw}
                    />
                  </div>
                )}
              </>
            )}

            {form === "composite-grid" && (
              <>
                <div>
                  <ToolLabel htmlFor="gr-gl">地网长度 L1 (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="gr-gl"
                    inputMode="decimal"
                    min={2}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setGridLenRaw(e.target.value);
                    }}
                    step="5"
                    type="number"
                    value={gridLenRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="gr-gw">地网宽度 L2 (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="gr-gw"
                    inputMode="decimal"
                    min={2}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setGridWidRaw(e.target.value);
                    }}
                    step="5"
                    type="number"
                    value={gridWidRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="gr-gtotal">网内水平接地极总长 L (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="gr-gtotal"
                    inputMode="decimal"
                    min={8}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setTotalHorizLenRaw(e.target.value);
                    }}
                    step="20"
                    type="number"
                    value={totalHorizLenRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="gr-gdepth">接地网埋深 h (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="gr-gdepth"
                    inputMode="decimal"
                    min={0.3}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setDepthRaw(e.target.value);
                    }}
                    step="0.1"
                    type="number"
                    value={depthRaw}
                  />
                </div>
              </>
            )}

            {form === "horizontal" && (
              <>
                <div>
                  <ToolLabel htmlFor="gr-hlen">水平接地极总长 L (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="gr-hlen"
                    inputMode="decimal"
                    min={2}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setHorizLenRaw(e.target.value);
                    }}
                    step="5"
                    type="number"
                    value={horizLenRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="gr-hdepth">埋深 h (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="gr-hdepth"
                    inputMode="decimal"
                    min={0.3}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setDepthRaw(e.target.value);
                    }}
                    step="0.1"
                    type="number"
                    value={depthRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="gr-shapea">自定义形状系数 A（表 A.0.2）</ToolLabel>
                  <input
                    className="tool-input"
                    id="gr-shapea"
                    inputMode="decimal"
                    max={10}
                    min={-5}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setShapeARaw(e.target.value);
                    }}
                    step="0.1"
                    type="number"
                    value={shapeARaw}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <div className="tool-panel">
          <h3>接地阻值估算与几何轮廓</h3>
          <ResultMetricCard
            badge={result.compliant ? `满足 ≤ ${result.limitOhm} Ω` : `超限 > ${result.limitOhm} Ω`}
            label="估算工频接地电阻"
            subMetrics={[
              {
                label: "规范目标限值",
                value: `≤ ${result.limitOhm} Ω`,
              },
              {
                label: "占限值比例",
                value: `${formatEngineeringNumber(result.ratioToLimitPct ?? Number.NaN, 1)}%`,
              },
              {
                label:
                  form === "composite-grid"
                    ? "简估式 0.5ρ/√S"
                    : form === "parallel-vertical"
                      ? "利用系数 η"
                      : "等效直径 d",
                value:
                  form === "composite-grid"
                    ? `${formatEngineeringNumber(result.approxGridOhm ?? Number.NaN, 2)} Ω`
                    : form === "parallel-vertical"
                      ? `${formatEngineeringNumber(result.utilizationFactorEta ?? Number.NaN, 2)}`
                      : `${formatEngineeringNumber((result.equivalentDiameterM ?? Number.NaN) * 1000, 1)} mm`,
              },
            ]}
            value={`${formatEngineeringNumber(result.estimatedResistanceOhm ?? Number.NaN, 2)} Ω`}
          />

          <GroundingGridSvg input={parsedInput} result={result} />

          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>接地场景</th>
                  <th>限值</th>
                  <th>依据标准与条款</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(GROUNDING_SCENARIO_LIMITS) as GroundingScenario[]).map((key) => {
                  const row = GROUNDING_SCENARIO_LIMITS[key];
                  return (
                    <tr className={scenario === key ? styles.dataRowActive : ""} key={key}>
                      <td>{row.label}</td>
                      <td>≤ {row.limitOhm} Ω</td>
                      <td>{row.clause}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/lightning-rolling-sphere", label: "建筑物防雷分类与滚球法保护范围" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "单根垂直接地极（A.0.1）：Rv = (ρ / 2πl) · [ln(8l / d) − 1]；多根并联 Rvn = Rv / (n · η)",
          "水平接地极（A.0.2）：Rh = (ρ / 2πL) · [ln(L² / (h · d)) + A]（形状系数 A 查表 A.0.2）",
          "闭合复合接地网（A.0.3）：Rn = α1 · Re；Re = 0.213·(ρ/√S)·(1+B) + (ρ/2πL)·[ln(S / (9hd)) − 5B]；α1 = (3·ln(L0/√S) − 0.2)·√S/L0；B = 1 / [1 + 4.6·(h/√S)]",
        ]}
        references={[
          {
            code: "GB 55024-2022",
            clause: "第 7.2.7 条（全文强制）",
            note: "共用接地装置接地电阻取各系统最小值（综合建筑常规 ≤ 1 Ω）。",
          },
          {
            code: "GB/T 50065-2011",
            clause: "第 6.1.1 / 7.2.5 条 & 附录 A",
            note: "交流电气装置工频接地电阻限值（≤ 4 Ω）与人工接地极/复合接地网简化计算公式。",
          },
          {
            code: "GB 50057-2010",
            clause: "第 4 章",
            note: "一/二类防雷独立引下线常规 ≤ 10 Ω，三类防雷及特殊放宽工况 ≤ 30 Ω。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}

// ============================================================================
// 3. 谐波限值校核与串联电抗率选型（harmonic-reactor-filter）
// ============================================================================

const REACTANCE_OPTIONS: readonly {
  readonly key: ReactancePresetKey;
  readonly label: string;
  readonly kPct: number;
}[] = [
  { key: "0.5", label: "0.5% 限涌流", kPct: 0.5 },
  { key: "1", label: "1% 限涌流", kPct: 1 },
  { key: "6", label: "6% 抑 5/7 次", kPct: 6 },
  { key: "7", label: "7% 抑 5/7 次", kPct: 7 },
  { key: "12", label: "12% 抑 3 次", kPct: 12 },
  { key: "14", label: "14% 抑 3 次", kPct: 14 },
  { key: "custom", label: "自定义 K%", kPct: 5 },
];

export function HarmonicReactorFilterTool() {
  const initial = HARMONIC_FILTER_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(
    HARMONIC_FILTER_PRESETS[0].id,
  );
  const [voltageKv, setVoltageKv] = useState<HarmonicVoltageKv>(initial.systemVoltageKv);
  const [thduRaw, setThduRaw] = useState(String(initial.measuredThduPct));
  const [oddRaw, setOddRaw] = useState(String(initial.measuredOddContentPct));
  const [evenRaw, setEvenRaw] = useState(String(initial.measuredEvenContentPct));
  const [sskRaw, setSskRaw] = useState(String(initial.pccShortCircuitMva));
  const [orderRaw, setOrderRaw] = useState(String(initial.harmonicOrder));
  const [ihRaw, setIhRaw] = useState(String(initial.measuredHarmonicCurrentA));
  const [background, setBackground] = useState<HarmonicBackgroundType>(initial.harmonicBackground);
  const [reactancePreset, setReactancePreset] = useState<ReactancePresetKey>(
    initial.reactanceRatePreset,
  );
  const [customKRaw, setCustomKRaw] = useState(String(initial.customReactanceRatePct));
  const [capUnRaw, setCapUnRaw] = useState(String(initial.capacitorNominalUnKv));

  const parsedInput = useMemo<HarmonicReactorFilterInput>(
    () => ({
      systemVoltageKv: voltageKv,
      measuredThduPct: parseField(thduRaw),
      measuredOddContentPct: parseField(oddRaw),
      measuredEvenContentPct: parseField(evenRaw),
      pccShortCircuitMva: parseField(sskRaw),
      harmonicOrder: parseField(orderRaw),
      measuredHarmonicCurrentA: parseField(ihRaw),
      harmonicBackground: background,
      reactanceRatePreset: reactancePreset,
      customReactanceRatePct: parseField(customKRaw),
      capacitorNominalUnKv: parseField(capUnRaw),
    }),
    [
      voltageKv,
      thduRaw,
      oddRaw,
      evenRaw,
      sskRaw,
      orderRaw,
      ihRaw,
      background,
      reactancePreset,
      customKRaw,
      capUnRaw,
    ],
  );

  const result = useMemo(() => solveHarmonicReactorFilter(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<HarmonicReactorFilterInput>) => {
    setActivePresetId(preset.id);
    setVoltageKv(preset.data.systemVoltageKv);
    setThduRaw(String(preset.data.measuredThduPct));
    setOddRaw(String(preset.data.measuredOddContentPct));
    setEvenRaw(String(preset.data.measuredEvenContentPct));
    setSskRaw(String(preset.data.pccShortCircuitMva));
    setOrderRaw(String(preset.data.harmonicOrder));
    setIhRaw(String(preset.data.measuredHarmonicCurrentA));
    setBackground(preset.data.harmonicBackground);
    setReactancePreset(preset.data.reactanceRatePreset);
    setCustomKRaw(String(preset.data.customReactanceRatePct));
    setCapUnRaw(String(preset.data.capacitorNominalUnKv));
  };

  const handleVoltageSelect = (kv: HarmonicVoltageKv) => {
    setActivePresetId(null);
    setVoltageKv(kv);
    const defaultCapUn = kv === 0.38 ? 0.4 : kv === 10 ? 10.5 : kv;
    setCapUnRaw(String(defaultCapUn));
  };

  const copyText = useMemo(
    () =>
      [
        `谐波限值校核与串联电抗率选型（${voltageKv} kV · GB/T 14549-93 & GB 50227-2017）`,
        `实测 THDu=${thduRaw}%（限值 ${result.thduLimitPct}%）· ${orderRaw} 次电流 ${ihRaw} A（${result.allowedHarmonicCurrentA !== null ? `允许 Ihp=${formatEngineeringNumber(result.allowedHarmonicCurrentA, 2)} A` : "表 2 未内置，须查正版表 2"}）`,
        `串联电抗率 K=${formatEngineeringNumber(result.reactanceRatePct ?? Number.NaN, 1)}% · 调谐频率 fr=${formatEngineeringNumber(result.tunedFrequencyHz ?? Number.NaN, 1)} Hz`,
        `电容器基波端电压 Uc=${formatEngineeringNumber(result.capacitorTerminalVoltageKv ?? Number.NaN, 3)} kV（抬升 +${formatEngineeringNumber(result.voltageRisePct ?? Number.NaN, 2)}%）${result.recommendedLvCapacitorKv !== null ? ` · 建议低压电容器额定电压 ${result.recommendedLvCapacitorKv} kV` : ""}`,
        "工程估算提示：本结果仅供工程估算与复核参考，不替代正式设计文件及审图结论。",
      ].join("\n"),
    [voltageKv, thduRaw, orderRaw, ihRaw, result],
  );

  return (
    <EngineeringWorkspace domain="electrical">
      <TierBComplianceBanner domain="electrical">
        依据 <code>GB/T 14549-93</code> 与 <code>GB 50227-2017</code>：存在 5/7 次背景谐波时串联电抗率宜选 <code>6%–7%</code>（调谐点低于 <code>250 Hz</code>），含较强 3 次谐波时宜选 <code>12%–14%</code>（低于 <code>150 Hz</code>），并同步抬高电容器额定电压；未内置的表 2 次数（如 10 kV 偶次与 35 kV+）严禁插值或估猜，须查正版标准表 2。
      </TierBComplianceBanner>

      <PresetBar
        activeId={activePresetId}
        label="典型 PCC 谐波校核与串联电抗率工况预设（点击一键填入）"
        onSelect={handlePreset}
        presets={HARMONIC_FILTER_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>电网谐波测算与电容器电抗器参数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>电网标称电压（表 1）</ToolLabel>
              <div className={styles.segmentedRow}>
                {([0.38, 6, 10, 35, 66, 110] as const).map((kv) => (
                  <button
                    className={`${styles.segButton} ${voltageKv === kv ? styles.segButtonActive : ""}`}
                    key={kv}
                    onClick={() => handleVoltageSelect(kv)}
                    type="button"
                  >
                    {kv} kV
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="hr-thdu">实测电压总畸变率 THDu (%)</ToolLabel>
              <input
                className="tool-input"
                id="hr-thdu"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setThduRaw(e.target.value);
                }}
                step="0.2"
                type="number"
                value={thduRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="hr-odd">实测最大奇次含有率 (%)</ToolLabel>
              <input
                className="tool-input"
                id="hr-odd"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setOddRaw(e.target.value);
                }}
                step="0.2"
                type="number"
                value={oddRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="hr-even">实测最大偶次含有率 (%)</ToolLabel>
              <input
                className="tool-input"
                id="hr-even"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setEvenRaw(e.target.value);
                }}
                step="0.1"
                type="number"
                value={evenRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="hr-ssk">PCC 实际最小短路容量 Ssk (MVA)</ToolLabel>
              <input
                className="tool-input"
                id="hr-ssk"
                inputMode="decimal"
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setSskRaw(e.target.value);
                }}
                step="5"
                type="number"
                value={sskRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="hr-order">校核谐波次数 h（2–25 次）</ToolLabel>
              <input
                className="tool-input"
                id="hr-order"
                inputMode="numeric"
                max={25}
                min={2}
                onChange={(e) => {
                  setActivePresetId(null);
                  setOrderRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={orderRaw}
              />
              <div className={styles.quickChipsRow}>
                {[2, 3, 4, 5, 7, 9, 11, 13].map((h) => (
                  <button
                    className={`${styles.quickChip} ${Number(orderRaw) === h ? styles.quickChipActive : ""}`}
                    key={h}
                    onClick={() => {
                      setActivePresetId(null);
                      setOrderRaw(String(h));
                    }}
                    type="button"
                  >
                    {h} 次
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="hr-ih">实测第 {orderRaw || "?"} 次注入电流 Ih (A)</ToolLabel>
              <input
                className="tool-input"
                id="hr-ih"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setIhRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={ihRaw}
              />
            </div>

            <div>
              <ToolLabel>无功补偿背景谐波场景</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "inrush-only", label: "仅限合闸涌流" },
                    { id: "5th-7th", label: "5/7 次谐波为主" },
                    { id: "3rd-heavy", label: "含较强 3 次谐波" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${background === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setBackground(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>串联电抗率 K</ToolLabel>
              <div className={styles.segmentedRow}>
                {REACTANCE_OPTIONS.map((opt) => (
                  <button
                    className={`${styles.segButton} ${reactancePreset === opt.key ? styles.segButtonActive : ""}`}
                    key={opt.key}
                    onClick={() => {
                      setActivePresetId(null);
                      setReactancePreset(opt.key);
                    }}
                    type="button"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {reactancePreset === "custom" && (
              <div>
                <ToolLabel htmlFor="hr-customk">自定义电抗率 K (%)</ToolLabel>
                <input
                  className="tool-input"
                  id="hr-customk"
                  inputMode="decimal"
                  max={25}
                  min={0.1}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setCustomKRaw(e.target.value);
                  }}
                  step="0.5"
                  type="number"
                  value={customKRaw}
                />
              </div>
            )}

            <div>
              <ToolLabel htmlFor="hr-capun">补偿支路系统基准电压 Un (kV)</ToolLabel>
              <input
                className="tool-input"
                id="hr-capun"
                inputMode="decimal"
                min={0.2}
                onChange={(e) => {
                  setActivePresetId(null);
                  setCapUnRaw(e.target.value);
                }}
                step="0.05"
                type="number"
                value={capUnRaw}
              />
            </div>
          </div>
        </div>

        <div className="tool-panel">
          <h3>谐波校核结论与电抗率耐压对照</h3>
          <ResultMetricCard
            badge={
              result.recommendedLvCapacitorKv !== null
                ? `推荐耐压 ${result.recommendedLvCapacitorKv} kV`
                : `抬升 +${formatEngineeringNumber(result.voltageRisePct ?? Number.NaN, 2)}%`
            }
            label="调谐频率 fr / 电容端电压 Uc"
            subMetrics={[
              {
                label: `THDu（限值 ${result.thduLimitPct}%）`,
                value: result.thduCompliant ? `${thduRaw || 0}%（合格）` : `${thduRaw || 0}%（超限）`,
              },
              {
                label: `第 ${orderRaw || "?"} 次允许 Ihp`,
                value:
                  result.allowedHarmonicCurrentA !== null
                    ? `${formatEngineeringNumber(result.allowedHarmonicCurrentA, 1)} A（${result.currentCompliant ? "合格" : "超限"}）`
                    : "未内置（查表 2）",
              },
              {
                label: "基波端电压 Uc",
                value: `${formatEngineeringNumber(result.capacitorTerminalVoltageKv ?? Number.NaN, 3)} kV (+${formatEngineeringNumber(result.voltageRisePct ?? Number.NaN, 1)}%)`,
              },
            ]}
            value={`${formatEngineeringNumber(result.tunedFrequencyHz ?? Number.NaN, 1)} Hz`}
          />

          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>电抗率 K</th>
                  <th>调谐频率 fr</th>
                  <th>电容端电压 Uc/Un</th>
                  <th>0.4 kV 常用耐压</th>
                  <th>适用谐波场景</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { k: 0.5, note: "仅限合闸涌流（无滤波能力）", cap: "0.45 kV" },
                  { k: 1, note: "仅限合闸涌流（无滤波能力）", cap: "0.45 kV" },
                  { k: 6, note: "抑制 5 次及以上（工程常用）", cap: "0.45 / 0.48 kV" },
                  { k: 7, note: "抑制 5 次及以上（工程常用）", cap: "0.48 kV" },
                  { k: 12, note: "抑制 3 次及以上谐波", cap: "0.48 / 0.525 kV" },
                  { k: 14, note: "强 3 次谐波防谐振放大", cap: "0.525 kV" },
                ].map((row) => {
                  const fr = 50 * Math.sqrt(100 / row.k);
                  const ratio = 1 / (1 - row.k / 100);
                  const active = result.reactanceRatePct === row.k;
                  return (
                    <tr className={active ? styles.dataRowActive : ""} key={row.k}>
                      <td>{row.k}%</td>
                      <td>{formatEngineeringNumber(fr, 1)} Hz</td>
                      <td>{formatEngineeringNumber(ratio, 3)} × Un</td>
                      <td>{row.cap}</td>
                      <td>{row.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={styles.noteBanner}>
            当前电压 {HARMONIC_TABLE1_VOLTAGE_LIMITS[voltageKv].label} 表 1 限值：THDu ≤{" "}
            {result.thduLimitPct}% · 奇次 ≤ {result.oddLimitPct}% · 偶次 ≤ {result.evenLimitPct}%。
            {result.currentTableStatus === "verified" && result.baseShortCircuitMva !== null
              ? ` 第 ${orderRaw} 次基准（S0=${result.baseShortCircuitMva} MVA）：Ih0=${result.baseHarmonicCurrentA} A，按 Ssk=${sskRaw} MVA 换算 Ihp=${formatEngineeringNumber(result.allowedHarmonicCurrentA ?? Number.NaN, 2)} A。`
              : " 当前电压或次数未内置表 2 基准电流，不虚构限值，请对照正版 GB/T 14549-93 表 2 核定。"}
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/power-factor-compensation", label: "低压无功补偿容量与电容器选型" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "PCC 注入电流短路容量换算（GB/T 14549-93 附录 B）：Ihp = Ih0 · (Ssk / S0)；0.38 kV 基准 S0 = 10 MVA，10 kV 基准 S0 = 100 MVA",
          "串联电抗器调谐频率（GB 50227-2017 第 5.5.2 条）：fr = 50 · √(1 / K)；电容器稳态端电压抬升 Uc = Un / (1 − K)",
        ]}
        references={[
          {
            code: "GB/T 14549-93",
            clause: "表 1 / 表 2（已核实项） / 附录 B",
            note: "公用电网谐波电压限值及 0.38 kV 2–13 次、10 kV 奇次（3/5/7/9/11/13）注入电流换算。",
          },
          {
            code: "GB 50227-2017",
            clause: "第 5.5.2 条",
            note: "并联电容器串联电抗率选型（4.5%–5% / 6%–7% 抑 5 次及以上；12%–14% 抑 3 次及以上）及端电压校核。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}
