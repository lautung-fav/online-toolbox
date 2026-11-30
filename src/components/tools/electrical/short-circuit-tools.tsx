"use client";

import { useMemo, useState } from "react";
import {
  DYN11_CATALOG_CAPACITIES_KVA,
  LV_CONDUCTOR_SIZES_MM2,
  LV_EARTH_FAULT_PRESETS,
  SHORT_CIRCUIT_PRESETS,
  THERMAL_C_TABLE,
  THERMAL_STABILITY_PRESETS,
  solveLvEarthFaultLoop,
  solveShortCircuitCurrent,
  solveThermalStabilitySizing,
  type ConductorMaterial,
  type DisconnectionTimeLimit,
  type EarthingSystem,
  type FaultBusNode,
  type HvVoltageKv,
  type LvEarthFaultLoopInput,
  type LvEarthFaultLoopResult,
  type ShortCircuitInput,
  type ShortCircuitResult,
  type ThermalInsulationType,
  type ThermalProtectionType,
  type ThermalStabilityInput,
  type TransformerSourceMode,
  type VoltageFactorC,
} from "@/lib/electrical/short-circuit";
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
// 纯 JSX SVG 1：供配电单线等效电抗与 F1/F2 短路节点示意图
// ============================================================================

function ShortCircuitSingleLineSvg({
  input,
  result,
}: {
  input: ShortCircuitInput;
  result: ShortCircuitResult;
}) {
  const f1Active = input.faultBus === "F1";
  const ik3Text = result.ik3Ka !== null ? `${formatEngineeringNumber(result.ik3Ka, f1Active ? 2 : 1)} kA` : "—";
  const ipText = result.ipKa !== null ? `${formatEngineeringNumber(result.ipKa, f1Active ? 2 : 1)} kA` : "—";

  return (
    <div className={styles.svgWrap}>
      <svg
        aria-label="供配电单线等效电抗与短路节点示意图"
        className={styles.svgResponsive}
        role="img"
        viewBox="0 0 640 220"
      >
        <rect
          fill="var(--surface)"
          height="216"
          rx="10"
          stroke="var(--line)"
          width="636"
          x="2"
          y="2"
        />

        {/* 上游系统电源 */}
        <circle cx="68" cy="96" fill="var(--surface-soft)" r="26" stroke="#0284c7" strokeWidth="2.5" />
        <text fill="#0284c7" fontSize="12" fontWeight="800" textAnchor="middle" x="68" y="93">
          {input.hvVoltageKv} kV
        </text>
        <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="68" y="109">
          Sd={formatEngineeringNumber(input.upstreamMva, 0)}MVA
        </text>
        <text fill="var(--text)" fontSize="11" fontWeight="700" textAnchor="middle" x="68" y="140">
          系统电源
        </text>
        <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="68" y="156">
          Xs*={formatEngineeringNumber(result.xSysPu, 3)}
        </text>

        {/* 高压进线线路 */}
        <line stroke="#0284c7" strokeWidth="3" x1="94" x2="220" y1="96" y2="96" />
        <rect fill="var(--surface-subtle)" height="32" rx="6" stroke="var(--line-strong)" width="102" x="107" y="54" />
        <text fill="var(--text)" fontSize="10.5" fontWeight="700" textAnchor="middle" x="158" y="68">
          高压进线 {formatEngineeringNumber(input.hvLineLengthKm, 1)}km
        </text>
        <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="158" y="81">
          XL1*={formatEngineeringNumber(result.xHvLinePu, 3)}
        </text>

        {/* 高压母线与 F1 节点 */}
        <line stroke="#0284c7" strokeWidth="4.5" x1="220" x2="220" y1="54" y2="140" />
        <text fill="var(--text)" fontSize="11" fontWeight="700" textAnchor="middle" x="220" y="42">
          高压母线
        </text>
        {f1Active && (
          <g>
            <path d="M 220 140 L 210 162 L 222 162 L 214 184" fill="none" stroke="#dc2626" strokeWidth="2.5" />
            <rect className={styles.svgDangerRect} height="34" rx="6" width="150" x="145" y="176" />
            <text className={styles.svgDangerText} fontSize="10.5" fontWeight="700" textAnchor="middle" x="220" y="191">
              F1 短路点 · Ik3={ik3Text}
            </text>
            <text className={styles.svgDangerText} fontSize="9.5" textAnchor="middle" x="220" y="204">
              峰值 ip={ipText}
            </text>
          </g>
        )}

        {/* 配电变压器 */}
        <line stroke="#0284c7" strokeWidth="2.5" x1="220" x2="316" y1="96" y2="96" />
        <circle cx="338" cy="96" fill="var(--surface-soft)" r="22" stroke="#0284c7" strokeWidth="2.2" />
        <circle cx="366" cy="96" fill="none" r="22" stroke="#0284c7" strokeWidth="2.2" />
        <text fill="var(--text)" fontSize="11" fontWeight="700" textAnchor="middle" x="352" y="54">
          Dyn11 {formatEngineeringNumber(input.transformerKva, 0)} kVA
        </text>
        <text fill="var(--text-muted)" fontSize="10" textAnchor="middle" x="352" y="68">
          Uk={formatEngineeringNumber(input.ukPercent, 1)}% · XT*={formatEngineeringNumber(result.xTransPu, 2)}
        </text>

        {/* 低压 0.4 kV 母线与 F2 节点 */}
        <line stroke={f1Active ? "var(--line-strong)" : "#0284c7"} strokeWidth="2.5" x1="388" x2="482" y1="96" y2="96" />
        <line stroke={f1Active ? "var(--line-strong)" : "#0284c7"} strokeWidth="5" x1="482" x2="482" y1="54" y2="140" />
        <text fill="var(--text)" fontSize="11" fontWeight="700" textAnchor="middle" x="482" y="42">
          0.4 kV 低压母线
        </text>
        {!f1Active && (
          <g>
            <path d="M 482 140 L 472 162 L 484 162 L 476 184" fill="none" stroke="#dc2626" strokeWidth="2.5" />
            <rect className={styles.svgDangerRect} height="34" rx="6" width="168" x="412" y="176" />
            <text className={styles.svgDangerText} fontSize="10.5" fontWeight="700" textAnchor="middle" x="496" y="191">
              F2 短路点 · Ik3={ik3Text}
            </text>
            <text className={styles.svgDangerText} fontSize="9.5" textAnchor="middle" x="496" y="204">
              峰值 ip={ipText}
            </text>
          </g>
        )}

        {/* 下游馈线 */}
        <line stroke="var(--line-strong)" strokeDasharray="4 4" strokeWidth="2" x1="482" x2="604" y1="78" y2="78" />
        <line stroke="var(--line-strong)" strokeDasharray="4 4" strokeWidth="2" x1="482" x2="604" y1="114" y2="114" />
        <text fill="var(--text-muted)" fontSize="10" x="498" y="71">
          {input.lvLineLengthM > 0
            ? `低压进线 ${formatEngineeringNumber(input.lvLineLengthM, 0)}m`
            : "出线回路 1"}
        </text>
        <text fill="var(--text-muted)" fontSize="10" x="498" y="107">
          {input.lvLineLengthM > 0
            ? `XL2*=${formatEngineeringNumber(result.xLvLinePu, 3)}`
            : "出线回路 2"}
        </text>
      </svg>
    </div>
  );
}

// ============================================================================
// 纯 JSX SVG 2：0.4 kV TN / TT 单相接地故障回路与返回路径示意图
// ============================================================================

function LvEarthFaultLoopSvg({
  input,
  result,
}: {
  input: LvEarthFaultLoopInput;
  result: LvEarthFaultLoopResult;
}) {
  const isTt = input.earthingSystem === "TT";
  const isTncs = input.earthingSystem === "TN-C-S";
  const returnStroke = isTt ? "#d97706" : "#16a34a";
  const ik1Label = result.ik1A !== null ? `${formatEngineeringNumber(result.ik1A, 1)} A` : "—";
  const zsLabel =
    result.zsMohm !== null
      ? result.zsMohm >= 1000
        ? `${formatEngineeringNumber(result.zsMohm / 1000, 2)} Ω`
        : `${formatEngineeringNumber(result.zsMohm, 1)} mΩ`
      : "—";

  return (
    <div className={styles.svgWrap}>
      <svg
        aria-label="0.4 kV 单相接地故障回路与返回路径示意图"
        className={styles.svgResponsive}
        role="img"
        viewBox="0 0 640 230"
      >
        <rect
          fill="var(--surface)"
          height="226"
          rx="10"
          stroke="var(--line)"
          width="636"
          x="2"
          y="2"
        />

        {/* 标题与制式标签 */}
        <text fill="var(--text)" fontSize="11.5" fontWeight="700" x="20" y="26">
          {input.earthingSystem} 单相接地故障回路（复阻抗 |Zs| = {zsLabel}）
        </text>
        <text fill="var(--text-muted)" fontSize="10" textAnchor="end" x="620" y="26">
          RΣ = {formatEngineeringNumber(result.rTotalMohm ?? Number.NaN, 1)} mΩ · XΣ ={" "}
          {formatEngineeringNumber(result.xTotalMohm ?? Number.NaN, 1)} mΩ
        </text>

        {/* Dyn11 配变二次侧 */}
        <rect
          fill="var(--surface-soft)"
          height="104"
          rx="8"
          stroke="#0284c7"
          strokeWidth="2"
          width="112"
          x="24"
          y="54"
        />
        <text fill="#0284c7" fontSize="11" fontWeight="800" textAnchor="middle" x="80" y="76">
          Dyn11 二次侧
        </text>
        <text fill="var(--text-muted)" fontSize="9.5" textAnchor="middle" x="80" y="93">
          {input.transformerSourceMode === "dyn11-catalog"
            ? `${input.transformerKva} kVA`
            : "自定义电源"}
        </text>
        <text fill="var(--text-muted)" fontSize="9.5" textAnchor="middle" x="80" y="109">
          RT={formatEngineeringNumber(result.rTransMohm ?? Number.NaN, 2)} mΩ
        </text>
        <text fill="var(--text-muted)" fontSize="9.5" textAnchor="middle" x="80" y="123">
          XT={formatEngineeringNumber(result.xTransMohm ?? Number.NaN, 2)} mΩ
        </text>
        <text fill="var(--text)" fontSize="10" fontWeight="700" textAnchor="middle" x="80" y="146">
          U0 = 220 V
        </text>

        {/* 相线正向路径 */}
        <line stroke="#0284c7" strokeWidth="3" x1="136" x2="466" y1="74" y2="74" />
        <polygon fill="#0284c7" points="318,68 332,74 318,80" />
        <rect fill="var(--surface-subtle)" height="32" rx="6" stroke="var(--line-strong)" width="174" x="210" y="38" />
        <text fill="var(--text)" fontSize="10" fontWeight="700" textAnchor="middle" x="297" y="52">
          相线 L：{input.phaseMaterial === "copper" ? "Cu" : "Al"} {input.phaseSizeMm2} mm² · {input.lineLengthM} m
        </text>
        <text fill="var(--text-muted)" fontSize="9.5" textAnchor="middle" x="297" y="65">
          Rph={formatEngineeringNumber(result.rPhaseMohm ?? Number.NaN, 1)} mΩ · X线={formatEngineeringNumber(result.xLineMohm ?? Number.NaN, 1)} mΩ
        </text>

        {/* 保护开关示意 */}
        <rect fill="var(--surface)" height="22" rx="4" stroke="#0284c7" strokeWidth="1.8" width="48" x="150" y="63" />
        <text fill="#0284c7" fontSize="9.5" fontWeight="700" textAnchor="middle" x="174" y="77">
          {isTt ? "RCD" : `Im ${formatEngineeringNumber(input.instantTripCurrentA, 0)}A`}
        </text>

        {/* 故障设备外露可导电部分 */}
        <rect
          fill="var(--surface-soft)"
          height="94"
          rx="8"
          stroke={result.disconnectionCompliant ? "#0284c7" : "#dc2626"}
          strokeWidth="2"
          width="148"
          x="466"
          y="58"
        />
        <text fill="var(--text)" fontSize="11" fontWeight="700" textAnchor="middle" x="540" y="78">
          故障点设备外壳
        </text>
        <path d="M 526 84 L 516 102 L 527 102 L 520 120" fill="none" stroke="#dc2626" strokeWidth="2.4" />
        <rect className={styles.svgDangerRect} height="30" rx="5" width="128" x="476" y="114" />
        <text className={styles.svgDangerText} fontSize="10" fontWeight="700" textAnchor="middle" x="540" y="128">
          Ik(1) = {ik1Label}
        </text>
        <text className={styles.svgDangerText} fontSize="9" textAnchor="middle" x="540" y="139">
          {result.complianceLabel}
        </text>

        {/* 中性点工作接地 RB */}
        <line stroke="var(--text-soft)" strokeWidth="2" x1="80" x2="80" y1="158" y2="188" />
        <line stroke="var(--text-soft)" strokeWidth="2" x1="66" x2="94" y1="188" y2="188" />
        <line stroke="var(--text-soft)" strokeWidth="1.8" x1="71" x2="89" y1="194" y2="194" />
        <line stroke="var(--text-soft)" strokeWidth="1.6" x1="76" x2="84" y1="200" y2="200" />
        <text fill="var(--text-muted)" fontSize="9.5" x="98" y="196">
          {isTt ? `RB = ${formatEngineeringNumber(input.rbOhm, 1)} Ω` : "系统接地点"}
        </text>

        {/* 返回路径：TN 金属导体 vs TT 大地 */}
        {isTt ? (
          <g>
            <line stroke={returnStroke} strokeWidth="2.5" x1="540" x2="540" y1="152" y2="188" />
            <line stroke={returnStroke} strokeWidth="2" x1="526" x2="554" y1="188" y2="188" />
            <line stroke={returnStroke} strokeWidth="1.8" x1="531" x2="549" y1="194" y2="194" />
            <line stroke={returnStroke} strokeWidth="1.6" x1="536" x2="544" y1="200" y2="200" />
            <line
              stroke={returnStroke}
              strokeDasharray="6 4"
              strokeWidth="2.5"
              x1="524"
              x2="136"
              y1="176"
              y2="176"
            />
            <polygon fill={returnStroke} points="328,170 314,176 328,182" />
            <rect fill="var(--surface-subtle)" height="30" rx="6" stroke={returnStroke} width="226" x="206" y="182" />
            <text fill={returnStroke} fontSize="10" fontWeight="700" textAnchor="middle" x="319" y="196">
              TT 大地返回：Ra={formatEngineeringNumber(input.raOhm, 1)} Ω + Rb={formatEngineeringNumber(input.rbOhm, 1)} Ω
            </text>
            <text fill="var(--text-muted)" fontSize="9.5" textAnchor="middle" x="319" y="208">
              接触电压 Ra×IΔn = {formatEngineeringNumber(result.touchVoltageV ?? 0, 1)} V（限值 ≤ 50 V）
            </text>
          </g>
        ) : (
          <g>
            <line stroke={returnStroke} strokeWidth="3" x1="466" x2="136" y1="138" y2="138" />
            <polygon fill={returnStroke} points="328,132 314,138 328,144" />
            {isTncs && (
              <g>
                <circle cx="204" cy="138" fill={returnStroke} r="4.5" />
                <text fill={returnStroke} fontSize="9.5" fontWeight="700" textAnchor="middle" x="204" y="128">
                  PEN 分离点
                </text>
              </g>
            )}
            <rect fill="var(--surface-subtle)" height="32" rx="6" stroke={returnStroke} width="224" x="220" y="150" />
            <text fill={returnStroke} fontSize="10" fontWeight="700" textAnchor="middle" x="332" y="164">
              {isTncs ? "PEN/PE 返回" : "PE 金属返回"}：{input.peMaterial === "copper" ? "Cu" : "Al"} {input.peSizeMm2} mm²
            </text>
            <text fill="var(--text-muted)" fontSize="9.5" textAnchor="middle" x="332" y="177">
              Rpe={formatEngineeringNumber(result.rPeOrEarthMohm ?? Number.NaN, 1)} mΩ · 严禁借用/断开 PEN
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

// ============================================================================
// 1. 10kV/0.4kV 短路电流标幺值估算（short-circuit-current）
// ============================================================================

export function ShortCircuitCurrentTool() {
  const initial = SHORT_CIRCUIT_PRESETS[1].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(SHORT_CIRCUIT_PRESETS[1].id);
  const [hvVoltageKv, setHvVoltageKv] = useState<HvVoltageKv>(initial.hvVoltageKv);
  const [faultBus, setFaultBus] = useState<FaultBusNode>(initial.faultBus);
  const [upstreamMvaRaw, setUpstreamMvaRaw] = useState(String(initial.upstreamMva));
  const [hvLengthRaw, setHvLengthRaw] = useState(String(initial.hvLineLengthKm));
  const [hvX0Raw, setHvX0Raw] = useState(String(initial.hvLineX0OhmPerKm));
  const [transformerKvaRaw, setTransformerKvaRaw] = useState(String(initial.transformerKva));
  const [ukPercentRaw, setUkPercentRaw] = useState(String(initial.ukPercent));
  const [lvLengthRaw, setLvLengthRaw] = useState(String(initial.lvLineLengthM));
  const [lvX0Raw, setLvX0Raw] = useState(String(initial.lvLineX0OhmPerKm));
  const [voltageFactorC, setVoltageFactorC] = useState<VoltageFactorC>(initial.voltageFactorC);
  const [kappaRaw, setKappaRaw] = useState(String(initial.impulseFactorKappa));
  const [hasHvSwitchFuseCombo, setHasHvSwitchFuseCombo] = useState(initial.hasHvSwitchFuseCombo);

  const parsedInput = useMemo<ShortCircuitInput>(
    () => ({
      hvVoltageKv,
      faultBus,
      upstreamMva: parseField(upstreamMvaRaw),
      hvLineLengthKm: parseField(hvLengthRaw),
      hvLineX0OhmPerKm: parseField(hvX0Raw),
      transformerKva: parseField(transformerKvaRaw),
      ukPercent: parseField(ukPercentRaw),
      lvLineLengthM: parseField(lvLengthRaw),
      lvLineX0OhmPerKm: parseField(lvX0Raw),
      voltageFactorC,
      impulseFactorKappa: parseField(kappaRaw),
      hasHvSwitchFuseCombo,
    }),
    [
      hvVoltageKv,
      faultBus,
      upstreamMvaRaw,
      hvLengthRaw,
      hvX0Raw,
      transformerKvaRaw,
      ukPercentRaw,
      lvLengthRaw,
      lvX0Raw,
      voltageFactorC,
      kappaRaw,
      hasHvSwitchFuseCombo,
    ],
  );

  const result = useMemo(() => solveShortCircuitCurrent(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<ShortCircuitInput>) => {
    setActivePresetId(preset.id);
    setHvVoltageKv(preset.data.hvVoltageKv);
    setFaultBus(preset.data.faultBus);
    setUpstreamMvaRaw(String(preset.data.upstreamMva));
    setHvLengthRaw(String(preset.data.hvLineLengthKm));
    setHvX0Raw(String(preset.data.hvLineX0OhmPerKm));
    setTransformerKvaRaw(String(preset.data.transformerKva));
    setUkPercentRaw(String(preset.data.ukPercent));
    setLvLengthRaw(String(preset.data.lvLineLengthM));
    setLvX0Raw(String(preset.data.lvLineX0OhmPerKm));
    setVoltageFactorC(preset.data.voltageFactorC);
    setKappaRaw(String(preset.data.impulseFactorKappa));
    setHasHvSwitchFuseCombo(preset.data.hasHvSwitchFuseCombo);
  };

  const copyText = useMemo(
    () =>
      [
        `10kV/0.4kV 短路电流标幺值估算（${hvVoltageKv} kV · ${faultBus} 节点 · Sj=100 MVA）`,
        `三相短路电流 Ik(3)：${formatEngineeringNumber(result.ik3Ka ?? Number.NaN, 2)} kA`,
        `两相短路电流 Ik(2)：${formatEngineeringNumber(result.ik2Ka ?? Number.NaN, 2)} kA`,
        `峰值冲击电流 ip：${formatEngineeringNumber(result.ipKa ?? Number.NaN, 2)} kA · 短路容量 Sk：${formatEngineeringNumber(result.skMva ?? Number.NaN, 1)} MVA`,
        `总标幺电抗 XΣ*：${formatEngineeringNumber(result.xTotalPu, 4)}（c=${voltageFactorC}，κ=${kappaRaw}）`,
        "工程估算提示：基于 GB/T 15544.1 实用标幺值法估算，不替代正式设计计算书及审图结论。",
      ].join("\n"),
    [result, hvVoltageKv, faultBus, voltageFactorC, kappaRaw],
  );

  return (
    <EngineeringWorkspace domain="electrical">
      <TierBComplianceBanner domain="electrical">
        依据 <code>GB 55024-2022</code> 与 <code>GB/T 15544.1</code>：高压（6–35 kV）侧开关分断与关合能力校核须满足开断电流与峰值冲击电流；若采用高压负荷开关-限流熔断器组合电器，须严核<strong>转移电流</strong>与撞击器三相联动。
      </TierBComplianceBanner>

      <PresetBar
        activeId={activePresetId}
        label="典型 10kV/0.4kV 供配电短路工况预设（点击一键填入）"
        onSelect={handlePreset}
        presets={SHORT_CIRCUIT_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>系统、线路与配变参数（Sj = 100 MVA）</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>高压侧标称电压</ToolLabel>
              <div className={styles.segmentedRow}>
                {([6, 10, 20, 35] as const).map((kv) => (
                  <button
                    className={`${styles.segButton} ${hvVoltageKv === kv ? styles.segButtonActive : ""}`}
                    key={kv}
                    onClick={() => {
                      setActivePresetId(null);
                      setHvVoltageKv(kv);
                    }}
                    type="button"
                  >
                    {kv} kV
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>短路计算节点</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${faultBus === "F1" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setFaultBus("F1");
                  }}
                  type="button"
                >
                  F1 高压母线
                </button>
                <button
                  className={`${styles.segButton} ${faultBus === "F2" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setFaultBus("F2");
                  }}
                  type="button"
                >
                  F2 0.4 kV 低压母线
                </button>
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="sc-sd">上游系统短路容量 Sd (MVA)</ToolLabel>
              <input
                className="tool-input"
                id="sc-sd"
                inputMode="decimal"
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setUpstreamMvaRaw(e.target.value);
                }}
                step="10"
                type="number"
                value={upstreamMvaRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="sc-hv-len">高压进线长度 L1 (km)</ToolLabel>
              <input
                className="tool-input"
                id="sc-hv-len"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setHvLengthRaw(e.target.value);
                }}
                step="0.1"
                type="number"
                value={hvLengthRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="sc-hv-x0">高压单位正序电抗 x0 (Ω/km)</ToolLabel>
              <input
                className="tool-input"
                id="sc-hv-x0"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setHvX0Raw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={hvX0Raw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="sc-tx-kva">配电变压器容量 Sn (kVA)</ToolLabel>
              <input
                className="tool-input"
                id="sc-tx-kva"
                inputMode="decimal"
                min={30}
                onChange={(e) => {
                  setActivePresetId(null);
                  setTransformerKvaRaw(e.target.value);
                }}
                step="50"
                type="number"
                value={transformerKvaRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="sc-uk">变压器短路阻抗电压 Uk (%)</ToolLabel>
              <input
                className="tool-input"
                id="sc-uk"
                inputMode="decimal"
                max={25}
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setUkPercentRaw(e.target.value);
                }}
                step="0.5"
                type="number"
                value={ukPercentRaw}
              />
            </div>

            {faultBus === "F2" && (
              <>
                <div>
                  <ToolLabel htmlFor="sc-lv-len">低压母线/进线长度 L2 (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="sc-lv-len"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setLvLengthRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={lvLengthRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="sc-lv-x0">低压单位电抗 x0 (Ω/km)</ToolLabel>
                  <input
                    className="tool-input"
                    id="sc-lv-x0"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setLvX0Raw(e.target.value);
                    }}
                    step="0.01"
                    type="number"
                    value={lvX0Raw}
                  />
                </div>
              </>
            )}

            <div>
              <ToolLabel>电压系数 c（GB/T 15544.1）</ToolLabel>
              <div className={styles.segmentedRow}>
                {([1.0, 1.05, 1.1] as const).map((c) => (
                  <button
                    className={`${styles.segButton} ${voltageFactorC === c ? styles.segButtonActive : ""}`}
                    key={c}
                    onClick={() => {
                      setActivePresetId(null);
                      setVoltageFactorC(c);
                    }}
                    type="button"
                  >
                    c = {c.toFixed(2)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="sc-kappa">短路电流冲击系数 κ（1.0–2.0）</ToolLabel>
              <input
                className="tool-input"
                id="sc-kappa"
                inputMode="decimal"
                max={2.0}
                min={1.0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setKappaRaw(e.target.value);
                }}
                step="0.05"
                type="number"
                value={kappaRaw}
              />
            </div>
          </div>

          <label className={styles.checkRow}>
            <input
              checked={hasHvSwitchFuseCombo}
              onChange={(e) => {
                setActivePresetId(null);
                setHasHvSwitchFuseCombo(e.target.checked);
              }}
              type="checkbox"
            />
            <span>高压侧采用负荷开关-限流熔断器组合电器（提示转移电流配合）</span>
          </label>
        </div>

        <div className="tool-panel">
          <h3>短路电流计算结果与单线示意</h3>
          <ResultMetricCard
            badge={`${faultBus} · Uj=${result.baseVoltageKv} kV`}
            label="三相短路周期分量 Ik(3)"
            subMetrics={[
              {
                label: "两相短路 Ik(2)",
                value: `${formatEngineeringNumber(result.ik2Ka ?? Number.NaN, 2)} kA`,
              },
              {
                label: "峰值冲击 ip",
                value: `${formatEngineeringNumber(result.ipKa ?? Number.NaN, 2)} kA`,
              },
              {
                label: "短路容量 Sk",
                value: `${formatEngineeringNumber(result.skMva ?? Number.NaN, 1)} MVA`,
              },
            ]}
            value={`${formatEngineeringNumber(result.ik3Ka ?? Number.NaN, 2)} kA`}
          />

          <ShortCircuitSingleLineSvg input={parsedInput} result={result} />

          {result.reactanceShares.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>阻抗元件</th>
                    <th>标幺电抗 X*</th>
                    <th>占比</th>
                    <th>参与节点</th>
                  </tr>
                </thead>
                <tbody>
                  {result.reactanceShares.map((row) => (
                    <tr className={row.includedInFault ? styles.dataRowActive : ""} key={row.id}>
                      <td>{row.label}</td>
                      <td>{formatEngineeringNumber(row.perUnitX, 4)}</td>
                      <td>{row.includedInFault ? `${formatEngineeringNumber(row.sharePct, 1)}%` : "—"}</td>
                      <td>{row.includedInFault ? "计入" : "F1 未计入"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className={styles.noteBanner}>{result.hvFuseTransferNote}</div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/thermal-stability-sizing", label: "热稳定最小截面校验" },
                { href: "/tools/lv-earth-fault-loop", label: "0.4kV 单相接地故障" },
                { href: "/tools/transformer-sizing-loss", label: "配电变压器选型" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "统一基准值（Sj = 100 MVA）：Ij = Sj / (√3 · Uj)；Xs* = Sj / Sd；XT* = (Uk% / 100) · (Sj / SNT)；XL* = x0 · L · Sj / Uj²",
          "三相短路电流：F1 高压侧按 c_eff = c / (Uj1 / Un) 避免平均电压重复乘 1.05，F2 低压侧按 c_eff = c；Ik(3) = c_eff · Ij / XΣ*，Ik(2) = (√3 / 2) · Ik(3)，ip = κ · √2 · Ik(3)，Sk = c_eff · Sj / XΣ*",
        ]}
        references={[
          {
            code: "GB/T 15544.1-2013",
            clause: "等效电压源法",
            note: "最大短路电流通常取电压系数 c=1.05（0.4 kV 或特殊工况可取 1.10），平均额定电压 Uj 按 6.3/10.5/21/37/0.4 kV。",
          },
          {
            code: "GB 50053-2013 / GB 50062-2008",
            clause: "负荷开关-限流熔断器组合电器",
            note: "必须校核转移电流（Transfer Current）开断能力及撞击器三相联动脱扣，防止配变缺相运行。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}

// ============================================================================
// 2. 0.4kV 单相接地故障与灵敏度校验（lv-earth-fault-loop）
// ============================================================================

export function LvEarthFaultLoopTool() {
  const initial = LV_EARTH_FAULT_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(LV_EARTH_FAULT_PRESETS[0].id);
  const [earthingSystem, setEarthingSystem] = useState<EarthingSystem>(initial.earthingSystem);
  const [transformerSourceMode, setTransformerSourceMode] = useState<TransformerSourceMode>(
    initial.transformerSourceMode,
  );
  const [transformerKva, setTransformerKva] = useState<number>(initial.transformerKva);
  const [customRtRaw, setCustomRtRaw] = useState(String(initial.customRtMohm));
  const [customXtRaw, setCustomXtRaw] = useState(String(initial.customXtMohm));
  const [phaseMaterial, setPhaseMaterial] = useState<ConductorMaterial>(initial.phaseMaterial);
  const [phaseSizeMm2, setPhaseSizeMm2] = useState<number>(initial.phaseSizeMm2);
  const [peMaterial, setPeMaterial] = useState<ConductorMaterial>(initial.peMaterial);
  const [peSizeMm2, setPeSizeMm2] = useState<number>(initial.peSizeMm2);
  const [lineLengthRaw, setLineLengthRaw] = useState(String(initial.lineLengthM));
  const [loopX0Raw, setLoopX0Raw] = useState(String(initial.loopX0MohmPerM));
  const [instantTripRaw, setInstantTripRaw] = useState(String(initial.instantTripCurrentA));
  const [minRatioRaw, setMinRatioRaw] = useState(String(initial.minSensitivityRatio));
  const [maxTimeS, setMaxTimeS] = useState<DisconnectionTimeLimit>(initial.maxDisconnectionTimeS);
  const [raRaw, setRaRaw] = useState(String(initial.raOhm));
  const [rbRaw, setRbRaw] = useState(String(initial.rbOhm));
  const [rcdIdnRaw, setRcdIdnRaw] = useState(String(initial.rcdIdnMa));

  const parsedInput = useMemo<LvEarthFaultLoopInput>(
    () => ({
      earthingSystem,
      transformerSourceMode,
      transformerKva,
      customRtMohm: parseField(customRtRaw),
      customXtMohm: parseField(customXtRaw),
      phaseMaterial,
      phaseSizeMm2,
      peMaterial,
      peSizeMm2,
      lineLengthM: parseField(lineLengthRaw),
      loopX0MohmPerM: parseField(loopX0Raw),
      instantTripCurrentA: parseField(instantTripRaw),
      minSensitivityRatio: parseField(minRatioRaw),
      maxDisconnectionTimeS: maxTimeS,
      raOhm: parseField(raRaw),
      rbOhm: parseField(rbRaw),
      rcdIdnMa: parseField(rcdIdnRaw),
    }),
    [
      earthingSystem,
      transformerSourceMode,
      transformerKva,
      customRtRaw,
      customXtRaw,
      phaseMaterial,
      phaseSizeMm2,
      peMaterial,
      peSizeMm2,
      lineLengthRaw,
      loopX0Raw,
      instantTripRaw,
      minRatioRaw,
      maxTimeS,
      raRaw,
      rbRaw,
      rcdIdnRaw,
    ],
  );

  const result = useMemo(() => solveLvEarthFaultLoop(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<LvEarthFaultLoopInput>) => {
    setActivePresetId(preset.id);
    setEarthingSystem(preset.data.earthingSystem);
    setTransformerSourceMode(preset.data.transformerSourceMode);
    setTransformerKva(preset.data.transformerKva);
    setCustomRtRaw(String(preset.data.customRtMohm));
    setCustomXtRaw(String(preset.data.customXtMohm));
    setPhaseMaterial(preset.data.phaseMaterial);
    setPhaseSizeMm2(preset.data.phaseSizeMm2);
    setPeMaterial(preset.data.peMaterial);
    setPeSizeMm2(preset.data.peSizeMm2);
    setLineLengthRaw(String(preset.data.lineLengthM));
    setLoopX0Raw(String(preset.data.loopX0MohmPerM));
    setInstantTripRaw(String(preset.data.instantTripCurrentA));
    setMinRatioRaw(String(preset.data.minSensitivityRatio));
    setMaxTimeS(preset.data.maxDisconnectionTimeS);
    setRaRaw(String(preset.data.raOhm));
    setRbRaw(String(preset.data.rbOhm));
    setRcdIdnRaw(String(preset.data.rcdIdnMa));
  };

  const copyText = useMemo(
    () =>
      [
        `0.4kV 单相接地故障与灵敏度校验（${earthingSystem}）`,
        `相保复阻抗 |Zs|：${formatEngineeringNumber(result.zsMohm ?? Number.NaN, 1)} mΩ（RΣ=${formatEngineeringNumber(result.rTotalMohm ?? Number.NaN, 1)} mΩ，XΣ=${formatEngineeringNumber(result.xTotalMohm ?? Number.NaN, 1)} mΩ）`,
        `最小单相接地短路电流 Ik(1)：${formatEngineeringNumber(result.ik1A ?? Number.NaN, 1)} A`,
        `灵敏度比值 Ik(1)/Im：${formatEngineeringNumber(result.sensitivityRatio ?? Number.NaN, 2)} · 结论：${result.complianceLabel}`,
        "工程估算提示：基于 GB 50054-2011 与 GB 55024-2022 复阻抗估算，严禁忽略低压电阻。",
      ].join("\n"),
    [result, earthingSystem],
  );

  return (
    <EngineeringWorkspace domain="electrical">
      <TierBComplianceBanner domain="electrical">
        依据 <code>GB 55024-2022</code> 第 4.3.3 / 4.3.4 条（全文强制）：电气装置外露可导电部分<strong>严禁借用为 PEN</strong>；TN-C 系统<strong>严禁断开 PEN</strong> 或装设可断开 PEN 的开关；低压接地故障计算<strong>严禁忽略电阻</strong>仅按纯电抗估算。
      </TierBComplianceBanner>

      <PresetBar
        activeId={activePresetId}
        label="典型 TN / TT 低压单相接地故障校核预设（点击一键填入）"
        onSelect={handlePreset}
        presets={LV_EARTH_FAULT_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>接地制式、电源与相保回路参数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>低压接地制式</ToolLabel>
              <div className={styles.segmentedRow}>
                {(["TN-S", "TN-C-S", "TT"] as const).map((sys) => (
                  <button
                    className={`${styles.segButton} ${earthingSystem === sys ? styles.segButtonActive : ""}`}
                    key={sys}
                    onClick={() => {
                      setActivePresetId(null);
                      setEarthingSystem(sys);
                    }}
                    type="button"
                  >
                    {sys}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>Dyn11 配电变压器阻抗来源</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${transformerSourceMode === "dyn11-catalog" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setTransformerSourceMode("dyn11-catalog");
                  }}
                  type="button"
                >
                  典型 Dyn11 档位
                </button>
                <button
                  className={`${styles.segButton} ${transformerSourceMode === "custom" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setTransformerSourceMode("custom");
                  }}
                  type="button"
                >
                  自定义 RT / XT
                </button>
              </div>
            </div>

            {transformerSourceMode === "dyn11-catalog" ? (
              <div>
                <ToolLabel htmlFor="ef-tx-cap">Dyn11 变压器容量 (kVA)</ToolLabel>
                <select
                  className="tool-select"
                  id="ef-tx-cap"
                  onChange={(e) => {
                    setActivePresetId(null);
                    setTransformerKva(Number(e.target.value));
                  }}
                  value={transformerKva}
                >
                  {DYN11_CATALOG_CAPACITIES_KVA.map((cap) => (
                    <option key={cap} value={cap}>
                      {cap} kVA（10/0.4 kV Dyn11）
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div>
                  <ToolLabel htmlFor="ef-rt">电源/配变电阻 RT (mΩ)</ToolLabel>
                  <input
                    className="tool-input"
                    id="ef-rt"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setCustomRtRaw(e.target.value);
                    }}
                    step="0.1"
                    type="number"
                    value={customRtRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="ef-xt">电源/配变电抗 XT (mΩ)</ToolLabel>
                  <input
                    className="tool-input"
                    id="ef-xt"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setCustomXtRaw(e.target.value);
                    }}
                    step="0.5"
                    type="number"
                    value={customXtRaw}
                  />
                </div>
              </>
            )}

            <div>
              <ToolLabel htmlFor="ef-ph-mat">相线材质与标称截面</ToolLabel>
              <div className={styles.twoColStats} style={{ marginTop: 0 }}>
                <select
                  className="tool-select"
                  id="ef-ph-mat"
                  onChange={(e) => {
                    setActivePresetId(null);
                    setPhaseMaterial(e.target.value as ConductorMaterial);
                  }}
                  value={phaseMaterial}
                >
                  <option value="copper">铜芯 (Cu)</option>
                  <option value="aluminum">铝芯 (Al)</option>
                </select>
                <select
                  aria-label="相线标称截面"
                  className="tool-select"
                  onChange={(e) => {
                    setActivePresetId(null);
                    setPhaseSizeMm2(Number(e.target.value));
                  }}
                  value={phaseSizeMm2}
                >
                  {LV_CONDUCTOR_SIZES_MM2.map((size) => (
                    <option key={size} value={size}>
                      {size} mm²
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {earthingSystem !== "TT" ? (
              <div>
                <ToolLabel htmlFor="ef-pe-mat">
                  {earthingSystem === "TN-C-S" ? "PEN 导体材质与标称截面" : "PE 导体材质与标称截面"}
                </ToolLabel>
                <div className={styles.twoColStats} style={{ marginTop: 0 }}>
                  <select
                    className="tool-select"
                    id="ef-pe-mat"
                    onChange={(e) => {
                      setActivePresetId(null);
                      setPeMaterial(e.target.value as ConductorMaterial);
                    }}
                    value={peMaterial}
                  >
                    <option value="copper">铜芯 (Cu)</option>
                    <option value="aluminum">铝芯 (Al)</option>
                  </select>
                  <select
                    aria-label="PE 或 PEN 标称截面"
                    className="tool-select"
                    onChange={(e) => {
                      setActivePresetId(null);
                      setPeSizeMm2(Number(e.target.value));
                    }}
                    value={peSizeMm2}
                  >
                    {LV_CONDUCTOR_SIZES_MM2.map((size) => (
                      <option key={size} value={size}>
                        {size} mm²
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <ToolLabel htmlFor="ef-ra">设备保护接地电阻 Ra (Ω)</ToolLabel>
                  <input
                    className="tool-input"
                    id="ef-ra"
                    inputMode="decimal"
                    min={0.1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setRaRaw(e.target.value);
                    }}
                    step="0.5"
                    type="number"
                    value={raRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="ef-rb">电源中性点接地电阻 Rb (Ω)</ToolLabel>
                  <input
                    className="tool-input"
                    id="ef-rb"
                    inputMode="decimal"
                    min={0.1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setRbRaw(e.target.value);
                    }}
                    step="0.5"
                    type="number"
                    value={rbRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="ef-rcd">RCD 额定剩余动作电流 IΔn (mA)</ToolLabel>
                  <input
                    className="tool-input"
                    id="ef-rcd"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setRcdIdnRaw(e.target.value);
                    }}
                    step="10"
                    type="number"
                    value={rcdIdnRaw}
                  />
                </div>
              </>
            )}

            <div>
              <ToolLabel htmlFor="ef-len">回路供电长度 L (m)</ToolLabel>
              <input
                className="tool-input"
                id="ef-len"
                inputMode="decimal"
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setLineLengthRaw(e.target.value);
                }}
                step="5"
                type="number"
                value={lineLengthRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ef-x0">相保回路单位电抗 x0 (mΩ/m)</ToolLabel>
              <input
                className="tool-input"
                id="ef-x0"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setLoopX0Raw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={loopX0Raw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ef-im">开关瞬时/短延时脱扣整定 Im (A)</ToolLabel>
              <input
                className="tool-input"
                id="ef-im"
                inputMode="decimal"
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setInstantTripRaw(e.target.value);
                }}
                step="10"
                type="number"
                value={instantTripRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ef-ratio">目标灵敏度比值（常规 ≥ 1.3）</ToolLabel>
              <input
                className="tool-input"
                id="ef-ratio"
                inputMode="decimal"
                max={5}
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setMinRatioRaw(e.target.value);
                }}
                step="0.1"
                type="number"
                value={minRatioRaw}
              />
            </div>

            <div>
              <ToolLabel>允许最长切断时间（GB 50054）</ToolLabel>
              <div className={styles.segmentedRow}>
                {([0.4, 5.0] as const).map((sec) => (
                  <button
                    className={`${styles.segButton} ${maxTimeS === sec ? styles.segButtonActive : ""}`}
                    key={sec}
                    onClick={() => {
                      setActivePresetId(null);
                      setMaxTimeS(sec);
                    }}
                    type="button"
                  >
                    ≤ {sec} s（{sec === 0.4 ? "末端插座" : "配电干线"}）
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="tool-panel">
          <h3>相保复阻抗与脱扣灵敏度结论</h3>
          <ResultMetricCard
            badge={result.complianceLabel}
            label="最小单相接地短路电流 Ik(1)"
            subMetrics={[
              {
                label: "相保复阻抗 |Zs|",
                value:
                  result.zsMohm !== null
                    ? result.zsMohm >= 1000
                      ? `${formatEngineeringNumber(result.zsMohm / 1000, 2)} Ω`
                      : `${formatEngineeringNumber(result.zsMohm, 1)} mΩ`
                    : "—",
              },
              {
                label: "灵敏度 Ik(1)/Im",
                value:
                  result.sensitivityRatio !== null
                    ? `${formatEngineeringNumber(result.sensitivityRatio, 2)}×`
                    : "—",
              },
              {
                label: earthingSystem === "TT" ? "接触电压 Ra×IΔn" : "纯电抗误算值(对照)",
                value:
                  earthingSystem === "TT"
                    ? `${formatEngineeringNumber(result.touchVoltageV ?? Number.NaN, 1)} V`
                    : `${formatEngineeringNumber(result.ik1PureReactanceA ?? Number.NaN, 0)} A`,
              },
            ]}
            value={`${formatEngineeringNumber(result.ik1A ?? Number.NaN, 1)} A`}
          />

          <LvEarthFaultLoopSvg input={parsedInput} result={result} />

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/short-circuit-current", label: "10kV/0.4kV 短路电流" },
                { href: "/tools/breaker-rcd-selector", label: "断路器与 RCD 选型" },
                { href: "/tools/wiring-color-grounding", label: "相序线色与接地规范" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "相保复阻抗：RΣ = RT + Rph + Rpe（TT 制式含 Ra+Rb）；XΣ = XT + X线；|Zs| = √(RΣ² + XΣ²)",
          "最小单相接地短路电流：Ik(1) = U0 / |Zs|（U0 = 220 V，铜发热电阻率取 22.5 mΩ·mm²/m，铝取 36.0 mΩ·mm²/m）；TN 灵敏度比 = Ik(1) / Im",
        ]}
        references={[
          {
            code: "GB 50054-2011",
            clause: "第 5.2.8 条",
            note: "TN 系统相保阻抗需满足 Zs·Ia ≤ U0，220 V 终端回路切断时间 ≤0.4 s、干线 ≤5 s；TT 系统须满足 Ra·IΔn ≤ 50 V。",
          },
          {
            code: "GB 55024-2022",
            clause: "第 4.3.3 / 4.3.4 条",
            note: "严禁借用外露可导电部分作 PEN；TN-C 系统严禁断开 PEN 或装设可断开 PEN 的开关电器。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}

// ============================================================================
// 3. 电缆与母线热稳定最小截面校验（thermal-stability-sizing）
// ============================================================================

export function ThermalStabilitySizingTool() {
  const initial = THERMAL_STABILITY_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(
    THERMAL_STABILITY_PRESETS[0].id,
  );
  const [faultCurrentRaw, setFaultCurrentRaw] = useState(String(initial.faultCurrentKa));
  const [durationRaw, setDurationRaw] = useState(String(initial.durationS));
  const [material, setMaterial] = useState<ConductorMaterial>(initial.material);
  const [insulation, setInsulation] = useState<ThermalInsulationType>(initial.insulation);
  const [customCRaw, setCustomCRaw] = useState(String(initial.customC));
  const [protectionType, setProtectionType] = useState<ThermalProtectionType>(
    initial.protectionType,
  );
  const [fuseRatedRaw, setFuseRatedRaw] = useState(String(initial.fuseRatedCurrentA));
  const [cableAmpacityRaw, setCableAmpacityRaw] = useState(String(initial.cableAmpacityA));
  const [endMinFaultRaw, setEndMinFaultRaw] = useState(String(initial.endMinFaultCurrentA));

  const parsedInput = useMemo<ThermalStabilityInput>(
    () => ({
      faultCurrentKa: parseField(faultCurrentRaw),
      durationS: parseField(durationRaw),
      material,
      insulation,
      customC: parseField(customCRaw),
      protectionType,
      fuseRatedCurrentA: parseField(fuseRatedRaw),
      cableAmpacityA: parseField(cableAmpacityRaw),
      endMinFaultCurrentA: parseField(endMinFaultRaw),
    }),
    [
      faultCurrentRaw,
      durationRaw,
      material,
      insulation,
      customCRaw,
      protectionType,
      fuseRatedRaw,
      cableAmpacityRaw,
      endMinFaultRaw,
    ],
  );

  const result = useMemo(() => solveThermalStabilitySizing(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<ThermalStabilityInput>) => {
    setActivePresetId(preset.id);
    setFaultCurrentRaw(String(preset.data.faultCurrentKa));
    setDurationRaw(String(preset.data.durationS));
    setMaterial(preset.data.material);
    setInsulation(preset.data.insulation);
    setCustomCRaw(String(preset.data.customC));
    setProtectionType(preset.data.protectionType);
    setFuseRatedRaw(String(preset.data.fuseRatedCurrentA));
    setCableAmpacityRaw(String(preset.data.cableAmpacityA));
    setEndMinFaultRaw(String(preset.data.endMinFaultCurrentA));
  };

  const copyText = useMemo(
    () =>
      [
        `电缆与母线热稳定最小截面校验（I=${faultCurrentRaw} kA，t=${durationRaw} s）`,
        result.blockedNonAdiabatic
          ? "结论：t > 5 s 非绝热工况阻断，严禁套用绝热公式"
          : `最小热稳定截面 S_min：${formatEngineeringNumber(result.minSectionMm2 ?? Number.NaN, 2)} mm²（C=${result.effectiveC ?? "—"}）→ 推荐国标标称截面：${result.recommendedSectionMm2 ? `${result.recommendedSectionMm2} mm²` : "超单根常规档位"}`,
        `熔断器免校验判定：${result.thermalExemption.exempt ? "可免校验" : "须按公式校核"}（${result.thermalExemption.clause}）`,
        "工程估算提示：依据 GB 50217-2018 与 GB 50054-2011 绝热公式核算，不替代正式设计计算书及审图结论。",
      ].join("\n"),
    [result, faultCurrentRaw, durationRaw],
  );

  return (
    <EngineeringWorkspace domain="electrical">
      <TierBComplianceBanner domain="electrical">
        依据 <code>GB 50054-2011</code> 第 6.2.4 条与 <code>GB 50217-2018</code> 附录 E：绝热公式仅限短路持续时间{" "}
        <code>t ≤ 5 s</code>；当 <code>t &gt; 5 s</code> 时散热不可忽略，严禁套用绝热简化公式；PVC 截面 <code>&gt; 300 mm²</code> 须切换为对应降额系数{" "}
        <code>C = 103 / 68</code>。
      </TierBComplianceBanner>

      <PresetBar
        activeId={activePresetId}
        label="典型电缆与熔断器免校验工况预设（点击一键填入）"
        onSelect={handlePreset}
        presets={THERMAL_STABILITY_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>短路热量条件、导体绝缘与保护电器</h3>
          <div className="field-grid">
            <div>
              <ToolLabel htmlFor="th-ik">预期短路电流有效值 I (kA)</ToolLabel>
              <input
                className="tool-input"
                id="th-ik"
                inputMode="decimal"
                min={0.1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setFaultCurrentRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={faultCurrentRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="th-t">短路持续切除时间 t (s，上限 5 s)</ToolLabel>
              <input
                className="tool-input"
                id="th-t"
                inputMode="decimal"
                min={0.01}
                onChange={(e) => {
                  setActivePresetId(null);
                  setDurationRaw(e.target.value);
                }}
                step="0.05"
                type="number"
                value={durationRaw}
              />
            </div>

            <div>
              <ToolLabel>导体材质</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${material === "copper" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMaterial("copper");
                  }}
                  type="button"
                >
                  铜导体 (Cu)
                </button>
                <button
                  className={`${styles.segButton} ${material === "aluminum" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMaterial("aluminum");
                  }}
                  type="button"
                >
                  铝导体 (Al)
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>绝缘类型与热稳定系数 C</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "xlpe", label: "XLPE (143/94)" },
                    { id: "pvc", label: "PVC (115/76)" },
                    { id: "rubber-60", label: "60°C橡胶 (141/93)" },
                    { id: "mineral-pvc", label: "矿物绝缘 (115)" },
                    { id: "custom", label: "自定义 C" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${insulation === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setInsulation(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {insulation === "custom" && (
              <div>
                <ToolLabel htmlFor="th-custom-c">自定义热稳定系数 C (A·√s/mm²)</ToolLabel>
                <input
                  className="tool-input"
                  id="th-custom-c"
                  inputMode="decimal"
                  min={1}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setCustomCRaw(e.target.value);
                  }}
                  step="1"
                  type="number"
                  value={customCRaw}
                />
              </div>
            )}

            <div>
              <ToolLabel>保护电器类型（GB 50217 §3.6.7 免校验判别）</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${protectionType === "breaker" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setProtectionType("breaker");
                  }}
                  type="button"
                >
                  断路器
                </button>
                <button
                  className={`${styles.segButton} ${protectionType === "current-limiting-fuse" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setProtectionType("current-limiting-fuse");
                  }}
                  type="button"
                >
                  限流熔断器
                </button>
                <button
                  className={`${styles.segButton} ${protectionType === "non-limiting-fuse" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setProtectionType("non-limiting-fuse");
                  }}
                  type="button"
                >
                  常规熔断器
                </button>
              </div>
            </div>

            {protectionType === "non-limiting-fuse" && (
              <>
                <div>
                  <ToolLabel htmlFor="th-fuse-in">熔断体额定电流 IN (A)</ToolLabel>
                  <input
                    className="tool-input"
                    id="th-fuse-in"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setFuseRatedRaw(e.target.value);
                    }}
                    step="5"
                    type="number"
                    value={fuseRatedRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="th-iz">电缆参考载流量 Iz (A)</ToolLabel>
                  <input
                    className="tool-input"
                    id="th-iz"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setCableAmpacityRaw(e.target.value);
                    }}
                    step="10"
                    type="number"
                    value={cableAmpacityRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="th-ik-min">末端最小短路电流 Ik,min (A)</ToolLabel>
                  <input
                    className="tool-input"
                    id="th-ik-min"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setEndMinFaultRaw(e.target.value);
                    }}
                    step="50"
                    type="number"
                    value={endMinFaultRaw}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <div className="tool-panel">
          <h3>最小热稳定截面与国标归整结论</h3>
          <ResultMetricCard
            badge={
              result.blockedNonAdiabatic
                ? "t > 5s 非绝热阻断"
                : result.thermalExemption.exempt
                  ? "可免校验（§3.6.7）"
                  : result.pvcLargeSectionSwitched
                    ? "已切换大截面 C"
                    : undefined
            }
            label="理论最小热稳定截面 S_min"
            subMetrics={[
              {
                label: "向上归整国标截面",
                value: result.recommendedSectionMm2
                  ? `${result.recommendedSectionMm2} mm²`
                  : "—",
              },
              {
                label: "采用热稳定系数 C",
                value: result.effectiveC !== null ? String(result.effectiveC) : "—",
              },
              {
                label: "归整档允许时间",
                value:
                  result.maxAllowableTimeAtRecommendedS !== null
                    ? `${formatEngineeringNumber(result.maxAllowableTimeAtRecommendedS, 3)} s`
                    : "—",
              },
            ]}
            value={
              result.minSectionMm2 !== null
                ? `${formatEngineeringNumber(result.minSectionMm2, 2)} mm²`
                : "已阻断"
            }
          />

          {result.sectionRows.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>国标标称截面</th>
                    <th>热稳定校核</th>
                    <th>绝热允许最长 t_max</th>
                  </tr>
                </thead>
                <tbody>
                  {result.sectionRows.map((row) => (
                    <tr className={row.recommended ? styles.dataRowActive : ""} key={row.sectionMm2}>
                      <td>
                        {row.sectionMm2} mm²{row.recommended ? "（推荐起步）" : ""}
                      </td>
                      <td>{row.passes ? "满足 S ≥ S_min" : "不满足"}</td>
                      <td>{formatEngineeringNumber(row.maxAllowableTimeS, 3)} s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>绝缘类型（GB 50054 表 A.0.7）</th>
                  <th>适用条件</th>
                  <th>θi → θf (°C)</th>
                  <th>铜 C</th>
                  <th>铝 C</th>
                </tr>
              </thead>
              <tbody>
                {THERMAL_C_TABLE.map((row) => (
                  <tr key={`${row.insulation}-${row.condition}`}>
                    <td>{row.label}</td>
                    <td>{row.condition}</td>
                    <td>
                      {row.initialTempC} → {row.finalTempC}
                    </td>
                    <td>{row.copperC}</td>
                    <td>{row.aluminumC ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/short-circuit-current", label: "10kV/0.4kV 短路电流" },
                { href: "/tools/cable-ampacity", label: "电缆参考载流量" },
                { href: "/tools/voltage-drop", label: "线路电压降计算" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "绝热温升最小热稳定截面（t ≤ 5 s）：S_min = √(I² · t) / C = I · √t / C",
          "PVC > 300 mm² 时按 θf = 140°C 自动由 C=115/76 切换至 C=103/68；非满载真实起始温度 θp 可由 GB 50217-2018 附录 E 对数式计算后用自定义 C 覆写",
        ]}
        references={[
          {
            code: "GB 50054-2011",
            clause: "第 6.2.4 条及表 A.0.7",
            note: "规定短路持续时间 ≤5 s 时的导体热稳定系数 k（C），t > 5 s 不得直接套用绝热公式。",
          },
          {
            code: "GB 50217-2018",
            clause: "第 3.6.7 条及附录 E",
            note: "采用限流熔断器或 ≤60 A 熔断器保护的低压回路（或 IN ≤ 2.5 Iz 且 Ik,min > 5 IN）可免予校验热稳定最小截面。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}
