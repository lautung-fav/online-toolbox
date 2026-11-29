"use client";

import { useMemo, useState } from "react";
import {
  formatElectricianNumber,
  parseField,
  type LoadCurve,
  type PhaseMode,
  type PresetItem,
} from "@/lib/electrician/common";
import {
  ALL_PREFERRED_BREAKER_RATINGS,
  BREAKER_PRESETS,
  BREAKER_SCENARIOS,
  CONDUCTOR_IZ_B1_30C,
  MOTOR_STAR_DELTA_PRESETS,
  SWITCH_TOPOLOGIES,
  evaluateSwitchWiring,
  solveBreakerRcdSelection,
  solveMotorStarDelta,
  type BreakerLoadScenario,
  type BreakerRcdInput,
  type IzSourceMode,
  type MotorLoadType,
  type MotorStarDeltaInput,
  type SwitchTopologyId,
  type ThermalRelayPlacement,
} from "@/lib/electrician/protection-motor";
import { CopyButton, ToolLabel } from "../shared";
import styles from "./electrician.module.css";
import {
  StarDeltaSchematicSvg,
  SwitchWiringInteractiveSvg,
} from "./motor-switch-diagrams";
import {
  AlertStack,
  PresetBar,
  RelatedToolLinks,
  ResultMetricCard,
  TierADisclaimer,
  TierBHighVoltageBanner,
  TierCStandardDetails,
} from "./shared";

// ============================================================================
// 1. 断路器与漏保选型（breaker-rcd-selector）
// ============================================================================

export function BreakerRcdSelectorTool() {
  const initial = BREAKER_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(BREAKER_PRESETS[0].id);
  const [phase, setPhase] = useState<PhaseMode>(initial.phase);
  const [loadScenario, setLoadScenario] = useState<BreakerLoadScenario>(initial.loadScenario);
  const [curveOverride, setCurveOverride] = useState<LoadCurve | null>(initial.curveOverride);
  const [ibRaw, setIbRaw] = useState(String(initial.designCurrentA));
  const [izSource, setIzSource] = useState<IzSourceMode>(initial.izSource);
  const [quickSizeMm2, setQuickSizeMm2] = useState<number>(initial.quickSizeMm2);
  const [manualIzRaw, setManualIzRaw] = useState(String(initial.manualIzA));
  const [manualInA, setManualInA] = useState<number | null>(initial.manualInA);
  const [requireRcd30mA, setRequireRcd30mA] = useState(initial.requireRcd30mA);

  const result = useMemo(
    () =>
      solveBreakerRcdSelection({
        phase,
        loadScenario,
        curveOverride,
        designCurrentA: parseField(ibRaw),
        izSource,
        quickSizeMm2,
        manualIzA: parseField(manualIzRaw),
        manualInA,
        requireRcd30mA,
      }),
    [phase, loadScenario, curveOverride, ibRaw, izSource, quickSizeMm2, manualIzRaw, manualInA, requireRcd30mA],
  );

  const handlePreset = (preset: PresetItem<BreakerRcdInput>) => {
    setActivePresetId(preset.id);
    setPhase(preset.data.phase);
    setLoadScenario(preset.data.loadScenario);
    setCurveOverride(preset.data.curveOverride);
    setIbRaw(String(preset.data.designCurrentA));
    setIzSource(preset.data.izSource);
    setQuickSizeMm2(preset.data.quickSizeMm2);
    setManualIzRaw(String(preset.data.manualIzA));
    setManualInA(preset.data.manualInA);
    setRequireRcd30mA(preset.data.requireRcd30mA);
  };

  const handleScenarioChange = (next: BreakerLoadScenario) => {
    setActivePresetId(null);
    setLoadScenario(next);
    const meta = BREAKER_SCENARIOS.find((item) => item.scenario === next);
    if (meta) {
      setRequireRcd30mA(meta.defaultRcd30mA);
    }
  };

  const mainValueLabel = !result.valid
    ? "参数待完善"
    : result.breakerType === "ACB" && result.selectedInA === null
      ? "需 ACB (>630 A)"
      : result.breakerType === "MCB"
        ? `${result.recommendedCurve}${result.selectedInA} (${result.breakerType})`
        : `${result.selectedInA} A (${result.breakerType})`;

  const copyText = useMemo(() => {
    if (!result.valid) return "";
    return [
      `断路器与漏保选型（${phase === "three" ? "三相 380V" : "单相 220V"}）`,
      `计算电流 Ib：${ibRaw} A，导线参考载流量 Iz：${result.resolvedIzA ?? "—"} A`,
      `推荐开关：${mainValueLabel}（${result.magneticRangeLabel}）`,
      `过负荷配合：${result.coexistsIbInIz ? "满足 Ib ≤ In ≤ Iz" : "未满足 Ib ≤ In ≤ Iz，请核对"}`,
      `漏保配置：${result.rcdLabel}`,
      "施工估算提示：依据现行国家标准选型估算，不替代设计院施工图或现场短路分断校验。",
    ].join("\n");
  }, [result, phase, ibRaw, mainValueLabel]);

  return (
    <div>
      <PresetBar activeId={activePresetId} onSelect={handlePreset} presets={BREAKER_PRESETS} />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>回路与保护参数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>配电相制</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${phase === "single" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setPhase("single");
                  }}
                  type="button"
                >
                  单相 220V
                </button>
                <button
                  className={`${styles.segButton} ${phase === "three" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setPhase("three");
                  }}
                  type="button"
                >
                  三相 380V
                </button>
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="br-ib">回路计算电流 Ib (A)</ToolLabel>
              <input
                className="tool-input"
                id="br-ib"
                inputMode="decimal"
                min={0.1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setIbRaw(e.target.value);
                }}
                step="0.5"
                type="number"
                value={ibRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="br-scenario">负载场景（决定 B/C/D 曲线）</ToolLabel>
              <select
                className="tool-select"
                id="br-scenario"
                onChange={(e) => handleScenarioChange(e.target.value as BreakerLoadScenario)}
                value={loadScenario}
              >
                {BREAKER_SCENARIOS.map((item) => (
                  <option key={item.scenario} value={item.scenario}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <ToolLabel>脱扣曲线（MCB ≤ 125 A）</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${curveOverride === null ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setCurveOverride(null);
                  }}
                  type="button"
                >
                  自动 ({result.recommendedCurve})
                </button>
                {(["B", "C", "D"] as const).map((c) => (
                  <button
                    className={`${styles.segButton} ${curveOverride === c ? styles.segButtonActive : ""}`}
                    key={c}
                    onClick={() => {
                      setActivePresetId(null);
                      setCurveOverride(c);
                    }}
                    type="button"
                  >
                    {c} 型
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>导线参考载流量 Iz 来源</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${izSource === "quick" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setIzSource("quick");
                  }}
                  type="button"
                >
                  B1 30°C 快选
                </button>
                <button
                  className={`${styles.segButton} ${izSource === "manual" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setIzSource("manual");
                  }}
                  type="button"
                >
                  手动输入 Iz
                </button>
              </div>
            </div>

            {izSource === "quick" ? (
              <div>
                <ToolLabel htmlFor="br-size">铜芯 PVC B1 30°C 标称截面</ToolLabel>
                <select
                  className="tool-select"
                  id="br-size"
                  onChange={(e) => {
                    setActivePresetId(null);
                    setQuickSizeMm2(Number(e.target.value));
                  }}
                  value={quickSizeMm2}
                >
                  {CONDUCTOR_IZ_B1_30C.map((row) => {
                    const izVal = phase === "single" ? row.singleIzA : row.threeIzA;
                    return (
                      <option key={row.sizeMm2} value={row.sizeMm2}>
                        {row.sizeMm2} mm²（Iz = {izVal} A）
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <div>
                <ToolLabel htmlFor="br-iz">导线允许载流量 Iz (A)</ToolLabel>
                <input
                  className="tool-input"
                  id="br-iz"
                  inputMode="decimal"
                  min={1}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setManualIzRaw(e.target.value);
                  }}
                  step="1"
                  type="number"
                  value={manualIzRaw}
                />
              </div>
            )}

            <div>
              <ToolLabel htmlFor="br-in">断路器额定电流 In 档位</ToolLabel>
              <select
                className="tool-select"
                id="br-in"
                onChange={(e) => {
                  setActivePresetId(null);
                  const val = e.target.value;
                  setManualInA(val === "auto" ? null : Number(val));
                }}
                value={manualInA === null ? "auto" : String(manualInA)}
              >
                <option value="auto">自动匹配最小合规档位 (≥ Ib)</option>
                {ALL_PREFERRED_BREAKER_RATINGS.map((rating) => (
                  <option key={rating} value={rating}>
                    {rating} A（{rating <= 125 ? "MCB" : "MCCB"}）
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className={styles.checkRow}>
            <input
              checked={requireRcd30mA}
              onChange={(e) => {
                setActivePresetId(null);
                setRequireRcd30mA(e.target.checked);
              }}
              type="checkbox"
            />
            <span>配置 ≤ 30 mA 剩余电流保护（插座 / 家电 / 潮湿及手持设备）</span>
          </label>
        </div>

        <div className="tool-panel">
          <h3>选型结论与分级告警</h3>
          <ResultMetricCard
            badge={result.coexistsIbInIz ? "Ib ≤ In ≤ Iz 达标" : "配合待核查"}
            label="推荐断路器与额定电流"
            subMetrics={[
              {
                label: "脱扣曲线范围",
                value: result.magneticRangeLabel,
              },
              {
                label: "导线载流量 Iz",
                value: result.resolvedIzA !== null ? `${result.resolvedIzA} A` : "—",
              },
              {
                label: "RCD 漏保配置",
                value: result.rcdLabel,
              },
            ]}
            value={mainValueLabel}
          />

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                ...(result.suggestMotorStarDelta
                  ? [{ href: "/tools/motor-star-delta", label: "三相电机与星三角起动（热继整定）" }]
                  : [{ href: "/tools/motor-star-delta", label: "三相电机与星三角起动" }]),
                { href: "/tools/ac-power-current", label: "反算回路电流 Ib" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "过负荷配合（GB 50054-2011 第 6.3.3 条）：Ib ≤ In ≤ Iz，且 I2 ≤ 1.45 Iz（MCB 约定动作电流 I2 = 1.45 In）",
          "MCB 优先电流序列（GB/T 10963.1-2020）：6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125 A（B: 3–5 In / C: 5–10 In / D: 10–20 In）",
          "MCCB 衔接序列（GB/T 14048.2-2020）：160, 200, 250, 315, 400, 500, 630 A；> 630 A 需选用框架断路器（ACB）",
        ]}
        references={[
          {
            code: "GB/T 10963.1-2020",
            clause: "家用及类似场所 MCB",
            note: "规定 ≤ 125 A 微型断路器 B/C/D 瞬时脱扣范围与优先电流系列。",
          },
          {
            code: "GB/T 14048.2-2020",
            clause: "工业塑壳/框架断路器",
            note: "涵盖 160–630 A MCCB 及 > 630 A ACB，需校核额定极限/运行短路分断能力（Icu/Ics）。",
          },
          {
            code: "GB 51348-2019 & GB/T 13955-2017",
            clause: "第 7.5.5 条 / 分级配合",
            note: "末端插座及潮湿回路强制装设 ≤ 30 mA 瞬时 RCD；> 125 A 干线严禁装设 30 mA 瞬时漏保，应选用 100–300 mA 延时选择型。",
          },
        ]}
      />
    </div>
  );
}

// ============================================================================
// 2. 三相电机与星三角起动（motor-star-delta）
// ============================================================================

export function MotorStarDeltaTool() {
  const initial = MOTOR_STAR_DELTA_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(MOTOR_STAR_DELTA_PRESETS[0].id);
  const [powerRaw, setPowerRaw] = useState(String(initial.ratedPowerKw));
  const [voltageRaw, setVoltageRaw] = useState(String(initial.voltageV));
  const [etaRaw, setEtaRaw] = useState(String(initial.efficiency));
  const [pfRaw, setPfRaw] = useState(String(initial.powerFactor));
  const [dolRaw, setDolRaw] = useState(String(initial.dolMultiplier));
  const [loadType, setLoadType] = useState<MotorLoadType>(initial.loadType);
  const [relayPlacement, setRelayPlacement] = useState<ThermalRelayPlacement>(initial.relayPlacement);
  const [svgStage, setSvgStage] = useState<"star" | "delta">("star");

  const result = useMemo(
    () =>
      solveMotorStarDelta({
        ratedPowerKw: parseField(powerRaw),
        voltageV: parseField(voltageRaw),
        efficiency: parseField(etaRaw),
        powerFactor: parseField(pfRaw),
        dolMultiplier: parseField(dolRaw),
        loadType,
        relayPlacement,
      }),
    [powerRaw, voltageRaw, etaRaw, pfRaw, dolRaw, loadType, relayPlacement],
  );

  const handlePreset = (preset: PresetItem<MotorStarDeltaInput>) => {
    setActivePresetId(preset.id);
    setPowerRaw(String(preset.data.ratedPowerKw));
    setVoltageRaw(String(preset.data.voltageV));
    setEtaRaw(String(preset.data.efficiency));
    setPfRaw(String(preset.data.powerFactor));
    setDolRaw(String(preset.data.dolMultiplier));
    setLoadType(preset.data.loadType);
    setRelayPlacement(preset.data.relayPlacement);
  };

  const exactInStr = result.valid && result.exactRatedCurrentA !== null
    ? `${formatElectricianNumber(result.exactRatedCurrentA, 2)} A`
    : "—";
  const lineRelayStr = result.valid && result.thermalRelayLineMinA !== null && result.thermalRelayLineMaxA !== null
    ? `${formatElectricianNumber(result.thermalRelayLineMinA, 1)}–${formatElectricianNumber(result.thermalRelayLineMaxA, 1)} A`
    : "—";
  const windingRelayStr = result.valid && result.thermalRelayWindingA !== null
    ? `${formatElectricianNumber(result.thermalRelayWindingA, 1)} A`
    : "—";

  const copyText = useMemo(() => {
    if (!result.valid || result.exactRatedCurrentA === null) return "";
    return [
      `三相电机与星三角起动估算（${powerRaw} kW · ${voltageRaw} V · η=${etaRaw} · cosφ=${pfRaw}）`,
      `铭牌精算额定电流 IN：${exactInStr}（对比 2 A/kW 经验速算：${result.ruleOfThumbCurrentA} A）`,
      `全压 DOL 起动电流（${dolRaw}×）：${formatElectricianNumber(result.dolStartingCurrentA ?? Number.NaN, 1)} A → Y-Δ 起动电流（1/3）：${formatElectricianNumber(result.starDeltaStartingCurrentA ?? Number.NaN, 1)} A`,
      `起动转矩：Y-Δ 降至全压的 1/3（33.3%），仅适用空载/轻载 Δ 接法电机`,
      `接触器参考：KM1 主 ${result.contactorKm1CurrentA} A (建议 ${result.contactorKm1FrameA ?? "定制"} A 框) / KM2 星 ${result.contactorKm2CurrentA} A (建议 ${result.contactorKm2FrameA ?? "定制"} A 框) / KM3 角 ${result.contactorKm3CurrentA} A`,
      `热继电器整定边界：主线进线侧 1.0–1.05 IN = ${lineRelayStr}；绕组相内（KM1 支路）0.58 IN = ${windingRelayStr}`,
    ].join("\n");
  }, [result, powerRaw, voltageRaw, etaRaw, pfRaw, dolRaw, exactInStr, lineRelayStr, windingRelayStr]);

  return (
    <div>
      <PresetBar activeId={activePresetId} onSelect={handlePreset} presets={MOTOR_STAR_DELTA_PRESETS} />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>电机铭牌与起动工况</h3>
          <div className="field-grid">
            <div>
              <ToolLabel htmlFor="ms-power">电机额定功率 PN (kW)</ToolLabel>
              <input
                className="tool-input"
                id="ms-power"
                inputMode="decimal"
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setPowerRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={powerRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ms-voltage">三相额定电压 UN (V)</ToolLabel>
              <input
                className="tool-input"
                id="ms-voltage"
                inputMode="decimal"
                min={100}
                onChange={(e) => {
                  setActivePresetId(null);
                  setVoltageRaw(e.target.value);
                }}
                step="10"
                type="number"
                value={voltageRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ms-eta">额定效率 η (0~1)</ToolLabel>
              <input
                className="tool-input"
                id="ms-eta"
                inputMode="decimal"
                max={1}
                min={0.4}
                onChange={(e) => {
                  setActivePresetId(null);
                  setEtaRaw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={etaRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ms-pf">额定功率因数 cosφ (0~1)</ToolLabel>
              <input
                className="tool-input"
                id="ms-pf"
                inputMode="decimal"
                max={1}
                min={0.4}
                onChange={(e) => {
                  setActivePresetId(null);
                  setPfRaw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={pfRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ms-dol">全压直接起动电流倍数 (IN)</ToolLabel>
              <input
                className="tool-input"
                id="ms-dol"
                inputMode="decimal"
                max={10}
                min={3}
                onChange={(e) => {
                  setActivePresetId(null);
                  setDolRaw(e.target.value);
                }}
                step="0.5"
                type="number"
                value={dolRaw}
              />
              <div className={styles.quickChipsRow}>
                {[5, 6, 7].map((mult) => (
                  <button
                    className={`${styles.quickChip} ${Number(dolRaw) === mult ? styles.quickChipActive : ""}`}
                    key={mult}
                    onClick={() => {
                      setActivePresetId(null);
                      setDolRaw(String(mult));
                    }}
                    type="button"
                  >
                    {mult}× IN
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>起动负载性质（关键限制）</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${loadType === "light-no-load" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setLoadType("light-no-load");
                  }}
                  type="button"
                >
                  空载 / 轻载起动
                </button>
                <button
                  className={`${styles.segButton} ${loadType === "heavy-load" ? styles.dangerSegButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setLoadType("heavy-load");
                  }}
                  type="button"
                >
                  重载起动
                </button>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <ToolLabel>热继电器安装位置（决定整定电流边界）</ToolLabel>
            <div className={styles.segmentedRow}>
              <button
                className={`${styles.segButton} ${relayPlacement === "line-side" ? styles.segButtonActive : ""}`}
                onClick={() => {
                  setActivePresetId(null);
                  setRelayPlacement("line-side");
                }}
                type="button"
              >
                主线进线侧 (1.0–1.05 IN)
              </button>
              <button
                className={`${styles.segButton} ${relayPlacement === "phase-winding" ? styles.segButtonActive : ""}`}
                onClick={() => {
                  setActivePresetId(null);
                  setRelayPlacement("phase-winding");
                }}
                type="button"
              >
                绕组相内 / KM1 支路 (0.58 IN)
              </button>
            </div>
          </div>

          <div className="resource-table-wrap">
            <table className="resource-table">
              <thead>
                <tr>
                  <th>接触器</th>
                  <th>电流倍数</th>
                  <th>计算电流</th>
                  <th>建议 AC-3 规格</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>KM1 主接触器</td>
                  <td>0.58 IN</td>
                  <td>{result.contactorKm1CurrentA ?? "—"} A</td>
                  <td>{result.contactorKm1FrameA ? `≥ ${result.contactorKm1FrameA} A` : "—"}</td>
                </tr>
                <tr>
                  <td>KM2 星接触器 (Y)</td>
                  <td>0.33 IN</td>
                  <td>{result.contactorKm2CurrentA ?? "—"} A</td>
                  <td>{result.contactorKm2FrameA ? `≥ ${result.contactorKm2FrameA} A` : "—"}</td>
                </tr>
                <tr>
                  <td>KM3 角接触器 (Δ)</td>
                  <td>0.58 IN</td>
                  <td>{result.contactorKm3CurrentA ?? "—"} A</td>
                  <td>{result.contactorKm3FrameA ? `≥ ${result.contactorKm3FrameA} A` : "—"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="tool-panel">
          <h3>电流对比、热继整定与告警</h3>
          <ResultMetricCard
            badge={`经验速算 2 A/kW = ${result.ruleOfThumbCurrentA ?? "—"} A`}
            label="铭牌精算额定电流 IN"
            subMetrics={[
              {
                label: "DOL 全压起动 (5–7 IN)",
                value: `${formatElectricianNumber(result.dolStartingCurrentA ?? Number.NaN, 1)} A`,
              },
              {
                label: "Y-Δ 降压起动 (1/3 DOL)",
                value: `${formatElectricianNumber(result.starDeltaStartingCurrentA ?? Number.NaN, 1)} A`,
              },
              {
                label: "Y-Δ 起动转矩",
                value: "1/3 Tst（仅 33.3%）",
              },
            ]}
            value={exactInStr}
          />

          <div className={styles.twoColStats}>
            <div className={styles.miniMetric}>
              <span>热继电器 · 主线进线侧 (1.0–1.05 IN)</span>
              <strong>{lineRelayStr}</strong>
            </div>
            <div className={styles.miniMetric}>
              <span>热继电器 · 绕组相内 (0.58 IN)</span>
              <strong>{windingRelayStr}</strong>
            </div>
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/breaker-rcd-selector", label: "断路器 D 型曲线选型" },
                { href: "/tools/ac-power-current", label: "交流功率与电流计算" },
              ]}
            />
          </div>
        </div>
      </div>

      <div className={`tool-panel ${styles.diagramPanel}`}>
        <div className={styles.diagramHeader}>
          <h3 style={{ margin: 0 }}>星三角（Y-Δ）起动与热继电器位置切换示意</h3>
          <div className={styles.segmentedRow} style={{ minWidth: 260 }}>
            <button
              className={`${styles.segButton} ${svgStage === "star" ? styles.segButtonActive : ""}`}
              onClick={() => setSvgStage("star")}
              type="button"
            >
              ① Y 星形起动 (1/3 电流)
            </button>
            <button
              className={`${styles.segButton} ${svgStage === "delta" ? styles.segButtonActive : ""}`}
              onClick={() => setSvgStage("delta")}
              type="button"
            >
              ② Δ 三角形运行 (全压)
            </button>
          </div>
        </div>

        <StarDeltaSchematicSvg
          exactInLabel={exactInStr}
          lineRelayRangeLabel={lineRelayStr}
          loadType={loadType}
          onToggleStage={setSvgStage}
          relayPlacement={relayPlacement}
          stage={svgStage}
          windingRelayLabel={windingRelayStr}
        />
        <p className={styles.diagramHint}>
          提示：点击上方切换按钮或直接点击图右侧 KM2 / KM3 接触器卡片，即可查看 Y 起动与 Δ 运行接触器互锁状态。
        </p>
      </div>

      <TierCStandardDetails
        formulas={[
          "铭牌精算额定电流：IN = (PN × 1000) / (√3 × UN × η × cosφ)；经验速算 IN ≈ 2 × PN(kW)",
          "Y-Δ 起动折算：Ist,Y = (1/3) × Ist,Δ；Tst,Y = (1/√3)² × Tst,Δ = (1/3) × Tst,Δ",
          "接触器与热继整定：KM1/KM3 ≈ 0.58 IN、KM2 ≈ 0.33 IN；热继主线 1.0–1.05 IN vs 绕组相内 0.58 IN",
        ]}
        references={[
          {
            code: "GB 50055-2011",
            clause: "通用用电设备配电设计规范",
            note: "笼型异步电动机降压起动应校验静阻转矩与起动时间，Y-Δ 仅适用于正常 Δ 接法且空载/轻载起动场合。",
          },
          {
            code: "GB 50052-2009",
            clause: "第 5.0.4 条",
            note: "电动机起动瞬间母线压降须满足配电与拖动稳定要求；重载机械宜改用软起动器或变频器。",
          },
        ]}
      />
    </div>
  );
}

// ============================================================================
// 3. 双控与多控开关接线仿真（two-way-switch-wiring）
// ============================================================================

export function TwoWaySwitchWiringTool() {
  const [topology, setTopology] = useState<SwitchTopologyId>("two-way-1gang");
  const [s1Top, setS1Top] = useState(true);
  const [s2Top, setS2Top] = useState(true);
  const [midCross, setMidCross] = useState(false);
  const [s1BTop, setS1BTop] = useState(true);
  const [s2BTop, setS2BTop] = useState(false);
  const [faultNeutralSwitched, setFaultNeutralSwitched] = useState(false);

  const evaluation = useMemo(
    () =>
      evaluateSwitchWiring({
        topology,
        s1Top,
        s2Top,
        midCross,
        s1BTop,
        s2BTop,
        faultNeutralSwitched,
      }),
    [topology, s1Top, s2Top, midCross, s1BTop, s2BTop, faultNeutralSwitched],
  );

  const topologyMeta =
    SWITCH_TOPOLOGIES.find((item) => item.id === topology) ?? SWITCH_TOPOLOGIES[1];

  const lampSummaryValue =
    topology === "two-way-2gang"
      ? `A ${evaluation.lampALit ? "亮" : "灭"} · B ${evaluation.lampBLit ? "亮" : "灭"}`
      : evaluation.lampALit
        ? "灯具亮（得电）"
        : "灯具灭（断开）";

  const copyText = useMemo(() => {
    const lines = [
      `双控与多控开关接线核对（拓扑：${topologyMeta.label}）`,
      `回路结构：${topologyMeta.switchSummary}`,
      `灯具状态：${lampSummaryValue}（${faultNeutralSwitched ? "错误示例：零线误入开关，关灯灯座仍带 220V" : "极性正确：L 进开关、N 直通灯座"}）`,
      "各段穿管根数核对：",
      ...evaluation.conduitSegments.map(
        (seg) => `  - ${seg.segment}：${seg.wireCount} 根（${seg.conductors}｜${seg.colorNote}）`,
      ),
    ];
    return lines.join("\n");
  }, [topologyMeta, lampSummaryValue, faultNeutralSwitched, evaluation.conduitSegments]);

  return (
    <div>
      <TierBHighVoltageBanner />

      <div className={styles.presetSection}>
        <ToolLabel>选择开关控制拓扑（4 种典型工况）</ToolLabel>
        <div className={styles.presetStrip}>
          {SWITCH_TOPOLOGIES.map((item) => (
            <button
              className={`${styles.presetChip} ${topology === item.id ? styles.presetChipActive : ""}`}
              key={item.id}
              onClick={() => setTopology(item.id)}
              type="button"
            >
              <strong>{item.label}</strong>
              <span>{item.shortDesc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="tool-workspace-grid">
        <div className="tool-panel" style={{ minWidth: 0 }}>
          <h3>交互接线图（点击面板或下方按钮拨动触点）</h3>
          <div className="tool-actions" style={{ marginTop: 0, marginBottom: 12 }}>
            <button
              className={styles.segButton}
              onClick={() => setS1Top((v) => !v)}
              type="button"
            >
              拨动 S1{topology === "two-way-2gang" ? "-A" : ""} ({s1Top ? "上触点" : "下触点"})
            </button>

            {topology === "multi-way-3loc" ? (
              <button
                className={styles.segButton}
                onClick={() => setMidCross((v) => !v)}
                type="button"
              >
                切换中途开关 ({midCross ? "交叉" : "直通"})
              </button>
            ) : null}

            {topology !== "single-1gang" ? (
              <button
                className={styles.segButton}
                onClick={() => setS2Top((v) => !v)}
                type="button"
              >
                拨动 S2{topology === "two-way-2gang" ? "-A" : ""} ({s2Top ? "上触点" : "下触点"})
              </button>
            ) : null}

            {topology === "two-way-2gang" ? (
              <>
                <button
                  className={styles.segButton}
                  onClick={() => setS1BTop((v) => !v)}
                  type="button"
                >
                  拨动 S1-B ({s1BTop ? "上触点" : "下触点"})
                </button>
                <button
                  className={styles.segButton}
                  onClick={() => setS2BTop((v) => !v)}
                  type="button"
                >
                  拨动 S2-B ({s2BTop ? "上触点" : "下触点"})
                </button>
              </>
            ) : null}

            <button
              className={`${styles.segButton} ${faultNeutralSwitched ? styles.dangerSegButtonActive : ""}`}
              onClick={() => setFaultNeutralSwitched((v) => !v)}
              type="button"
            >
              {faultNeutralSwitched ? "关闭错误演示" : "演示：零线误入开关"}
            </button>
          </div>

          <SwitchWiringInteractiveSvg
            evaluation={evaluation}
            faultNeutralSwitched={faultNeutralSwitched}
            midCross={midCross}
            onToggleMid={() => setMidCross((v) => !v)}
            onToggleS1={() => setS1Top((v) => !v)}
            onToggleS1B={() => setS1BTop((v) => !v)}
            onToggleS2={() => setS2Top((v) => !v)}
            onToggleS2B={() => setS2BTop((v) => !v)}
            s1BTop={s1BTop}
            s1Top={s1Top}
            s2BTop={s2BTop}
            s2Top={s2Top}
            topology={topology}
          />
          <p className={styles.diagramHint}>{topologyMeta.switchSummary}</p>
        </div>

        <div className="tool-panel" style={{ minWidth: 0 }}>
          <h3>通断判定与穿管导线根数</h3>
          <ResultMetricCard
            badge={faultNeutralSwitched ? "错误接线演示" : "L 进控 / N 直通"}
            label="灯具通断与电位安全状态"
            subMetrics={[
              {
                label: "灯座 A 对地电位",
                value: evaluation.lampAHasLivePotential ? "带 220V 电位" : "安全失电 (0V)",
              },
              {
                label: topology === "two-way-2gang" ? "灯座 B 状态" : "保护导体（PE）",
                value:
                  topology === "two-way-2gang"
                    ? evaluation.lampBHasLivePotential
                      ? "带 220V 电位"
                      : "安全失电 (0V)"
                    : "黄绿接金属外壳",
              },
              {
                label: "当前拓扑",
                value: topologyMeta.label,
              },
            ]}
            value={lampSummaryValue}
          />

          <AlertStack alerts={evaluation.alerts} />

          <div className="resource-table-wrap">
            <table className="resource-table">
              <thead>
                <tr>
                  <th>管段</th>
                  <th>根数</th>
                  <th>导线组成</th>
                  <th>线色标识要求</th>
                </tr>
              </thead>
              <tbody>
                {evaluation.conduitSegments.map((seg) => (
                  <tr key={seg.segment}>
                    <td>{seg.segment}</td>
                    <td>{seg.wireCount} 根</td>
                    <td>{seg.conductors}</td>
                    <td>{seg.colorNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/breaker-rcd-selector", label: "照明回路断路器选型" },
                { href: "/tools/ac-power-current", label: "照明功率与电流计算" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "双控导通逻辑：灯具通电当且仅当 S1 与 S2 拨向同侧跳线（含中途开关交叉时翻转奇偶性）",
          "单相开关安全红线：相线（L）必须经开关控制端后再入灯座，中性线（N）直接进灯座，禁止开关切断 N 线",
        ]}
        references={[
          {
            code: "GB 50303-2015",
            clause: "建筑电气工程施工质量验收规范",
            note: "同一交流回路的相线与中性线应穿于同一金属导管内；相线进开关、螺口灯头相线接中心触点、N 接螺纹口。",
          },
          {
            code: "GB/T 6995.2-2008",
            clause: "电线电缆识别标志",
            note: "单相多以红色或棕色标识相线（L）、淡蓝色标识中性线（N）、黄绿双色专用于保护导体（PE），控制跳线宜用橙/黄色区分。",
          },
        ]}
      />
    </div>
  );
}
