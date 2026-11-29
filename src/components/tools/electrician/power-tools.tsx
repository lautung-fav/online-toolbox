"use client";

import { Plus, Trash } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import {
  formatElectricianNumber,
  parseField,
  type PhaseMode,
  type PresetItem,
} from "@/lib/electrician/common";
import {
  AC_POWER_PRESETS,
  LOAD_DEMAND_PRESETS,
  POWER_FACTOR_PRESETS,
  TARGET_PF_PRESETS,
  solveAcPowerCurrent,
  solveLoadDemandSummary,
  solvePowerFactorCompensation,
  type AcPowerDirection,
  type AcPowerInput,
  type LoadDemandInput,
  type PowerFactorInput,
} from "@/lib/electrician/power";
import { CopyButton, ToolLabel } from "../shared";
import styles from "./electrician.module.css";
import {
  AlertStack,
  PresetBar,
  RelatedToolLinks,
  ResultMetricCard,
  TierADisclaimer,
  TierCStandardDetails,
} from "./shared";

// ============================================================================
// 1. 交流功率与电流计算（ac-power-current）
// ============================================================================

type VoltageMode = "220" | "380" | "custom";

export function AcPowerCurrentTool() {
  const initial = AC_POWER_PRESETS[2].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(AC_POWER_PRESETS[2].id);
  const [direction, setDirection] = useState<AcPowerDirection>(initial.direction);
  const [phase, setPhase] = useState<PhaseMode>(initial.phase);
  const [voltageMode, setVoltageMode] = useState<VoltageMode>("380");
  const [voltageRaw, setVoltageRaw] = useState(String(initial.voltageV));
  const [powerRaw, setPowerRaw] = useState(String(initial.activePowerKw));
  const [currentRaw, setCurrentRaw] = useState(String(initial.currentA));
  const [pfRaw, setPfRaw] = useState(String(initial.powerFactor));

  const result = useMemo(
    () =>
      solveAcPowerCurrent({
        direction,
        phase,
        voltageV: parseField(voltageRaw),
        activePowerKw: parseField(powerRaw),
        currentA: parseField(currentRaw),
        powerFactor: parseField(pfRaw),
      }),
    [direction, phase, voltageRaw, powerRaw, currentRaw, pfRaw],
  );

  const handlePreset = (preset: PresetItem<AcPowerInput>) => {
    setActivePresetId(preset.id);
    setDirection(preset.data.direction);
    setPhase(preset.data.phase);
    if (preset.data.voltageV === 220 && preset.data.phase === "single") {
      setVoltageMode("220");
    } else if (preset.data.voltageV === 380 && preset.data.phase === "three") {
      setVoltageMode("380");
    } else {
      setVoltageMode("custom");
    }
    setVoltageRaw(String(preset.data.voltageV));
    setPowerRaw(String(preset.data.activePowerKw));
    setCurrentRaw(String(preset.data.currentA));
    setPfRaw(String(preset.data.powerFactor));
  };

  const switchVoltageMode = (mode: VoltageMode) => {
    setActivePresetId(null);
    setVoltageMode(mode);
    if (mode === "220") {
      setPhase("single");
      setVoltageRaw("220");
    } else if (mode === "380") {
      setPhase("three");
      setVoltageRaw("380");
    }
  };

  const switchDirection = (nextDir: AcPowerDirection) => {
    setActivePresetId(null);
    if (nextDir === "current-to-power" && result.valid && result.currentA !== null) {
      setCurrentRaw(formatElectricianNumber(result.currentA, 2));
    } else if (nextDir === "power-to-current" && result.valid && result.activePowerKw !== null) {
      setPowerRaw(formatElectricianNumber(result.activePowerKw, 2));
    }
    setDirection(nextDir);
  };

  const copyText = useMemo(() => {
    if (!result.valid || result.currentA === null || result.activePowerKw === null) return "";
    return [
      `交流功率与电流计算（${phase === "three" ? "三相" : "单相"} ${voltageRaw} V，cosφ = ${pfRaw}）`,
      `有功功率 P：${formatElectricianNumber(result.activePowerKw, 2)} kW`,
      `计算电流 Ib：${formatElectricianNumber(result.currentA, 2)} A`,
      `视在功率 S：${formatElectricianNumber(result.apparentPowerKva ?? Number.NaN, 2)} kVA`,
      `无功功率 Q：${formatElectricianNumber(result.reactivePowerKvar ?? Number.NaN, 2)} kvar`,
      "施工估算提示：依据现行国标公开公式估算，不替代设计院施工图或持证电工实测。",
    ].join("\n");
  }, [result, phase, voltageRaw, pfRaw]);

  return (
    <div>
      <PresetBar activeId={activePresetId} onSelect={handlePreset} presets={AC_POWER_PRESETS} />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>工况参数设置</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>换算方向</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${direction === "power-to-current" ? styles.segButtonActive : ""}`}
                  onClick={() => switchDirection("power-to-current")}
                  type="button"
                >
                  功率 P → 电流 Ib
                </button>
                <button
                  className={`${styles.segButton} ${direction === "current-to-power" ? styles.segButtonActive : ""}`}
                  onClick={() => switchDirection("current-to-power")}
                  type="button"
                >
                  电流 Ib → 功率 P
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>制式与电压</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${voltageMode === "220" ? styles.segButtonActive : ""}`}
                  onClick={() => switchVoltageMode("220")}
                  type="button"
                >
                  单相 220V
                </button>
                <button
                  className={`${styles.segButton} ${voltageMode === "380" ? styles.segButtonActive : ""}`}
                  onClick={() => switchVoltageMode("380")}
                  type="button"
                >
                  三相 380V
                </button>
                <button
                  className={`${styles.segButton} ${voltageMode === "custom" ? styles.segButtonActive : ""}`}
                  onClick={() => switchVoltageMode("custom")}
                  type="button"
                >
                  自定义
                </button>
              </div>
            </div>

            {voltageMode === "custom" && (
              <>
                <div>
                  <ToolLabel>自定义相制</ToolLabel>
                  <div className={styles.segmentedRow}>
                    <button
                      className={`${styles.segButton} ${phase === "single" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setPhase("single");
                      }}
                      type="button"
                    >
                      单相
                    </button>
                    <button
                      className={`${styles.segButton} ${phase === "three" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setPhase("three");
                      }}
                      type="button"
                    >
                      三相
                    </button>
                  </div>
                </div>
                <div>
                  <ToolLabel htmlFor="ac-custom-voltage">系统电压 U (V)</ToolLabel>
                  <input
                    className="tool-input"
                    id="ac-custom-voltage"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setVoltageRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={voltageRaw}
                  />
                </div>
              </>
            )}

            {direction === "power-to-current" ? (
              <div>
                <ToolLabel htmlFor="ac-power-kw">有功功率 P (kW)</ToolLabel>
                <input
                  className="tool-input"
                  id="ac-power-kw"
                  inputMode="decimal"
                  min={0}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setPowerRaw(e.target.value);
                  }}
                  step="0.1"
                  type="number"
                  value={powerRaw}
                />
              </div>
            ) : (
              <div>
                <ToolLabel htmlFor="ac-current-a">计算电流 Ib (A)</ToolLabel>
                <input
                  className="tool-input"
                  id="ac-current-a"
                  inputMode="decimal"
                  min={0}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setCurrentRaw(e.target.value);
                  }}
                  step="0.5"
                  type="number"
                  value={currentRaw}
                />
              </div>
            )}

            <div>
              <ToolLabel htmlFor="ac-pf">功率因数 cosφ</ToolLabel>
              <input
                className="tool-input"
                id="ac-pf"
                inputMode="decimal"
                max={1}
                min={0.05}
                onChange={(e) => {
                  setActivePresetId(null);
                  setPfRaw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={pfRaw}
              />
              <div className={styles.quickChipsRow}>
                {[0.8, 0.85, 0.9, 1].map((presetPf) => (
                  <button
                    className={`${styles.quickChip} ${Number(pfRaw) === presetPf ? styles.quickChipActive : ""}`}
                    key={presetPf}
                    onClick={() => {
                      setActivePresetId(null);
                      setPfRaw(String(presetPf));
                    }}
                    type="button"
                  >
                    {presetPf === 1 ? "1.0 阻性" : String(presetPf)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="tool-panel">
          <h3>计算结论与分级告警</h3>
          <ResultMetricCard
            badge={`${phase === "three" ? "三相" : "单相"} ${voltageRaw || "—"} V`}
            label={direction === "power-to-current" ? "计算电流 Ib" : "折算有功功率 P"}
            subMetrics={[
              {
                label: direction === "power-to-current" ? "有功功率 P" : "输入电流 Ib",
                value:
                  direction === "power-to-current"
                    ? `${formatElectricianNumber(result.activePowerKw ?? Number.NaN, 2)} kW`
                    : `${formatElectricianNumber(result.currentA ?? Number.NaN, 2)} A`,
              },
              {
                label: "视在功率 S",
                value: `${formatElectricianNumber(result.apparentPowerKva ?? Number.NaN, 2)} kVA`,
              },
              {
                label: "无功功率 Q",
                value: `${formatElectricianNumber(result.reactivePowerKvar ?? Number.NaN, 2)} kvar`,
              },
            ]}
            value={
              direction === "power-to-current"
                ? `${formatElectricianNumber(result.currentA ?? Number.NaN, 2)} A`
                : `${formatElectricianNumber(result.activePowerKw ?? Number.NaN, 2)} kW`
            }
          />

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/breaker-rcd-selector", label: "断路器与漏保选型" },
                { href: "/tools/ohms-law", label: "欧姆定律（直流/基础）" },
                { href: "/tools/cable-ampacity", label: "线缆参考载流量与截面选择" },
                { href: "/tools/power-factor-compensation", label: "无功补偿计算" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "单相交流：Ib = (P × 1000) / (U × cosφ)，S = P / cosφ，Q = √(S² − P²)",
          "三相交流：Ib = (P × 1000) / (√3 × U × cosφ)，S = √3 × U × Ib / 1000",
        ]}
        references={[
          {
            code: "GB 50052-2009",
            clause: "第 3 / 5 章",
            note: "标称电压采用单相 220 V / 三相 380 V 50Hz 低压配电基准，功率因数低于 0.70 时建议考核无功补偿。",
          },
          {
            code: "GB 50054-2011",
            clause: "第 6.3.3 条",
            note: "本工具求得的计算电流 Ib 为后续导线参考载流量与断路器整定 Ib ≤ In ≤ Iz 校核的输入起点。",
          },
        ]}
      />
    </div>
  );
}

// ============================================================================
// 2. 配电箱负荷汇总（load-demand-summary）
// ============================================================================

interface CircuitDraft {
  readonly id: string;
  readonly name: string;
  readonly powerRaw: string;
  readonly demandRaw: string;
  readonly pfRaw: string;
}

function toCircuitDrafts(input: LoadDemandInput): CircuitDraft[] {
  return input.circuits.map((c) => ({
    id: c.id,
    name: c.name,
    powerRaw: String(c.powerKw),
    demandRaw: String(c.demandFactor),
    pfRaw: String(c.powerFactor),
  }));
}

export function LoadDemandSummaryTool() {
  const initial = LOAD_DEMAND_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(LOAD_DEMAND_PRESETS[0].id);
  const [phase, setPhase] = useState<PhaseMode>(initial.phase);
  const [voltageRaw, setVoltageRaw] = useState(String(initial.voltageV));
  const [kSigmaRaw, setKSigmaRaw] = useState(String(initial.simultaneityFactor));
  const [circuits, setCircuits] = useState<CircuitDraft[]>(() => toCircuitDrafts(initial));
  const [nextSeq, setNextSeq] = useState(1);

  const result = useMemo(
    () =>
      solveLoadDemandSummary({
        phase,
        voltageV: parseField(voltageRaw),
        simultaneityFactor: parseField(kSigmaRaw),
        circuits: circuits.map((c) => ({
          id: c.id,
          name: c.name,
          powerKw: parseField(c.powerRaw),
          demandFactor: parseField(c.demandRaw),
          powerFactor: parseField(c.pfRaw),
        })),
      }),
    [phase, voltageRaw, kSigmaRaw, circuits],
  );

  const handlePreset = (preset: PresetItem<LoadDemandInput>) => {
    setActivePresetId(preset.id);
    setPhase(preset.data.phase);
    setVoltageRaw(String(preset.data.voltageV));
    setKSigmaRaw(String(preset.data.simultaneityFactor));
    setCircuits(toCircuitDrafts(preset.data));
  };

  const switchPhase = (nextPhase: PhaseMode) => {
    setActivePresetId(null);
    setPhase(nextPhase);
    setVoltageRaw(nextPhase === "single" ? "220" : "380");
  };

  const updateCircuit = (id: string, patch: Partial<CircuitDraft>) => {
    setActivePresetId(null);
    setCircuits((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addCircuit = () => {
    setActivePresetId(null);
    const id = `custom-${nextSeq}`;
    setNextSeq((n) => n + 1);
    setCircuits((prev) => [
      ...prev,
      {
        id,
        name: `新增支路 ${prev.length + 1}`,
        powerRaw: "2",
        demandRaw: "0.75",
        pfRaw: "0.9",
      },
    ]);
  };

  const removeCircuit = (id: string) => {
    setActivePresetId(null);
    setCircuits((prev) => prev.filter((row) => row.id !== id));
  };

  const copyText = useMemo(() => {
    if (!result.valid || result.totalCurrentA === null) return "";
    const lines = [
      `配电箱负荷汇总（${phase === "three" ? "三相" : "单相"} ${voltageRaw} V，同时系数 KΣ = ${kSigmaRaw}）`,
      `设备总容量 Pe：${formatElectricianNumber(result.installedPowerKw ?? Number.NaN, 2)} kW`,
      `计算有功 Pc：${formatElectricianNumber(result.calculatedActiveKw ?? Number.NaN, 2)} kW`,
      `计算无功 Qc：${formatElectricianNumber(result.calculatedReactiveKvar ?? Number.NaN, 2)} kvar`,
      `计算视在 Sc：${formatElectricianNumber(result.calculatedApparentKva ?? Number.NaN, 2)} kVA（等效 cosφ = ${formatElectricianNumber(result.equivalentPowerFactor ?? Number.NaN, 2)}）`,
      `总进线计算电流 Ib：${formatElectricianNumber(result.totalCurrentA, 2)} A`,
      ...result.circuits.map(
        (c) => `  - ${c.name}：Pe=${c.installedKw} kW, Kx=${c.demandFactor}, cosφ=${c.powerFactor} → Pc=${formatElectricianNumber(c.calculatedKw, 2)} kW`,
      ),
      `说明：${result.unbalanceScopeNote}`,
    ];
    return lines.join("\n");
  }, [result, phase, voltageRaw, kSigmaRaw]);

  return (
    <div>
      <PresetBar
        activeId={activePresetId}
        label="典型工程配电箱模板（点击一键加载支路）"
        onSelect={handlePreset}
        presets={LOAD_DEMAND_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>配电箱参数与支路明细</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>进线制式</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${phase === "single" ? styles.segButtonActive : ""}`}
                  onClick={() => switchPhase("single")}
                  type="button"
                >
                  单相 220V
                </button>
                <button
                  className={`${styles.segButton} ${phase === "three" ? styles.segButtonActive : ""}`}
                  onClick={() => switchPhase("three")}
                  type="button"
                >
                  三相 380V
                </button>
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="ld-ksigma">同时系数 KΣ (0~1)</ToolLabel>
              <input
                className="tool-input"
                id="ld-ksigma"
                inputMode="decimal"
                max={1}
                min={0.1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setKSigmaRaw(e.target.value);
                }}
                step="0.05"
                type="number"
                value={kSigmaRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ld-voltage">进线电压 U (V)</ToolLabel>
              <input
                className="tool-input"
                id="ld-voltage"
                inputMode="decimal"
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setVoltageRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={voltageRaw}
              />
            </div>
          </div>

          <div className={styles.circuitHeaderRow}>
            <ToolLabel>支路明细（共 {circuits.length} 路）</ToolLabel>
            <button className={styles.addCircuitBtn} onClick={addCircuit} type="button">
              <Plus aria-hidden="true" size={14} />
              <span>添加支路</span>
            </button>
          </div>

          <div className={styles.circuitList}>
            {circuits.map((row, idx) => {
              const solvedRow = result.circuits.find((item) => item.id === row.id);
              return (
                <div className={styles.circuitCard} key={row.id}>
                  <div className={styles.circuitCardTop}>
                    <input
                      aria-label={`支路 ${idx + 1} 名称`}
                      className={styles.circuitNameInput}
                      onChange={(e) => updateCircuit(row.id, { name: e.target.value })}
                      placeholder={`支路 ${idx + 1}`}
                      type="text"
                      value={row.name}
                    />
                    <button
                      aria-label={`删除支路 ${row.name || idx + 1}`}
                      className={styles.circuitRemoveBtn}
                      onClick={() => removeCircuit(row.id)}
                      title="删除支路"
                      type="button"
                    >
                      <Trash aria-hidden="true" size={15} />
                    </button>
                  </div>
                  <div className={styles.circuitGrid}>
                    <div className={styles.compactField}>
                      <label htmlFor={`ld-p-${row.id}`}>功率 Pe (kW)</label>
                      <input
                        className={styles.compactInput}
                        id={`ld-p-${row.id}`}
                        inputMode="decimal"
                        min={0}
                        onChange={(e) => updateCircuit(row.id, { powerRaw: e.target.value })}
                        step="0.1"
                        type="number"
                        value={row.powerRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`ld-kx-${row.id}`}>需要系数 Kx</label>
                      <input
                        className={styles.compactInput}
                        id={`ld-kx-${row.id}`}
                        inputMode="decimal"
                        max={1}
                        min={0.05}
                        onChange={(e) => updateCircuit(row.id, { demandRaw: e.target.value })}
                        step="0.05"
                        type="number"
                        value={row.demandRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`ld-pf-${row.id}`}>功率因数 cosφ</label>
                      <input
                        className={styles.compactInput}
                        id={`ld-pf-${row.id}`}
                        inputMode="decimal"
                        max={1}
                        min={0.1}
                        onChange={(e) => updateCircuit(row.id, { pfRaw: e.target.value })}
                        step="0.01"
                        type="number"
                        value={row.pfRaw}
                      />
                    </div>
                  </div>
                  {solvedRow && (
                    <div className={styles.circuitMetaLine}>
                      支路计算有功 Pc = {formatElectricianNumber(solvedRow.calculatedKw, 2)} kW · 无功 Qc ={" "}
                      {formatElectricianNumber(solvedRow.calculatedKvar, 2)} kvar
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="tool-panel">
          <h3>汇总结果与分级告警</h3>
          <ResultMetricCard
            badge={`等效 cosφ ${formatElectricianNumber(result.equivalentPowerFactor ?? Number.NaN, 2)}`}
            label="总进线计算电流 Ib"
            subMetrics={[
              {
                label: "总装机 / 计算有功",
                value: `${formatElectricianNumber(result.installedPowerKw ?? Number.NaN, 1)} / ${formatElectricianNumber(result.calculatedActiveKw ?? Number.NaN, 2)} kW`,
              },
              {
                label: "计算视在 Sc",
                value: `${formatElectricianNumber(result.calculatedApparentKva ?? Number.NaN, 2)} kVA`,
              },
              {
                label: "计算无功 Qc",
                value: `${formatElectricianNumber(result.calculatedReactiveKvar ?? Number.NaN, 2)} kvar`,
              },
            ]}
            value={`${formatElectricianNumber(result.totalCurrentA ?? Number.NaN, 2)} A`}
          />

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/ac-power-current", label: "单回路功率电流" },
                { href: "/tools/power-factor-compensation", label: "无功补偿计算" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "支路计算负荷：Pc,i = Pe,i × Kx,i，Qc,i = Pc,i × tanφi",
          "总箱汇总：Pc = KΣ × ΣPc,i，Qc = KΣ × ΣQc,i，Sc = √(Pc² + Qc²)",
          "进线电流：单相 Ib = (Sc × 1000) / U；三相 Ib = (Sc × 1000) / (√3 × U)",
        ]}
        references={[
          {
            code: "GB 51348-2019",
            clause: "负荷计算与住宅配电",
            note: "住宅与小型商铺采用需要系数法；单相进线电流大于 63 A 时通常建议改用三相五线均衡进线。",
          },
          {
            code: "适用边界说明",
            note: result.unbalanceScopeNote,
          },
        ]}
      />
    </div>
  );
}

// ============================================================================
// 3. 功率因数与无功补偿（power-factor-compensation）
// ============================================================================

export function PowerFactorCompensationTool() {
  const initial = POWER_FACTOR_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(POWER_FACTOR_PRESETS[0].id);
  const [phase, setPhase] = useState<PhaseMode>(initial.phase);
  const [voltageRaw, setVoltageRaw] = useState(String(initial.voltageV));
  const [powerRaw, setPowerRaw] = useState(String(initial.activePowerKw));
  const [pf1Raw, setPf1Raw] = useState(String(initial.currentCosPhi));
  const [pf2Raw, setPf2Raw] = useState(String(initial.targetCosPhi));
  const [hasHarmonicSource, setHasHarmonicSource] = useState(initial.hasHarmonicSource);

  const result = useMemo(
    () =>
      solvePowerFactorCompensation({
        activePowerKw: parseField(powerRaw),
        currentCosPhi: parseField(pf1Raw),
        targetCosPhi: parseField(pf2Raw),
        phase,
        voltageV: parseField(voltageRaw),
        hasHarmonicSource,
      }),
    [powerRaw, pf1Raw, pf2Raw, phase, voltageRaw, hasHarmonicSource],
  );

  const handlePreset = (preset: PresetItem<PowerFactorInput>) => {
    setActivePresetId(preset.id);
    setPhase(preset.data.phase);
    setVoltageRaw(String(preset.data.voltageV));
    setPowerRaw(String(preset.data.activePowerKw));
    setPf1Raw(String(preset.data.currentCosPhi));
    setPf2Raw(String(preset.data.targetCosPhi));
    setHasHarmonicSource(preset.data.hasHarmonicSource);
  };

  const switchPhase = (nextPhase: PhaseMode) => {
    setActivePresetId(null);
    setPhase(nextPhase);
    setVoltageRaw(nextPhase === "three" ? "380" : "220");
  };

  const copyText = useMemo(() => {
    if (!result.valid || result.requiredQcKvar === null) return "";
    return [
      `功率因数与无功补偿计算（${phase === "three" ? "三相" : "单相"} ${voltageRaw} V）`,
      `计算有功 P：${powerRaw} kW，cosφ1 = ${pf1Raw} → 目标 cosφ2 = ${pf2Raw}`,
      `所需净补偿容量 Qc：${formatElectricianNumber(result.requiredQcKvar, 2)} kvar（参考整定 ${result.suggestedStepKvar ?? 0} kvar）`,
      `电流变化：${formatElectricianNumber(result.beforeCurrentA ?? Number.NaN, 2)} A → ${formatElectricianNumber(result.afterCurrentA ?? Number.NaN, 2)} A（降幅 ${formatElectricianNumber(result.currentReductionPct ?? 0, 1)}%）`,
      `理论线损降幅：${formatElectricianNumber(result.lineLossReductionPct ?? 0, 1)}%`,
      `谐波源配置：${hasHarmonicSource ? "含变频器/整流谐波源，须串接调谐电抗器" : "常规线性感性负荷"}`,
    ].join("\n");
  }, [result, phase, voltageRaw, powerRaw, pf1Raw, pf2Raw, hasHarmonicSource]);

  return (
    <div>
      <PresetBar activeId={activePresetId} onSelect={handlePreset} presets={POWER_FACTOR_PRESETS} />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>负荷与目标功率因数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>系统制式</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${phase === "three" ? styles.segButtonActive : ""}`}
                  onClick={() => switchPhase("three")}
                  type="button"
                >
                  三相 380V
                </button>
                <button
                  className={`${styles.segButton} ${phase === "single" ? styles.segButtonActive : ""}`}
                  onClick={() => switchPhase("single")}
                  type="button"
                >
                  单相 220V
                </button>
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="pf-voltage">系统电压 U (V)</ToolLabel>
              <input
                className="tool-input"
                id="pf-voltage"
                inputMode="decimal"
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setVoltageRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={voltageRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="pf-power">有功功率 P (kW)</ToolLabel>
              <input
                className="tool-input"
                id="pf-power"
                inputMode="decimal"
                min={0}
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
              <ToolLabel htmlFor="pf-before">补偿前 cosφ1</ToolLabel>
              <input
                className="tool-input"
                id="pf-before"
                inputMode="decimal"
                max={1}
                min={0.1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setPf1Raw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={pf1Raw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="pf-target">目标 cosφ2</ToolLabel>
              <input
                className="tool-input"
                id="pf-target"
                inputMode="decimal"
                max={1}
                min={0.1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setPf2Raw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={pf2Raw}
              />
              <div className={styles.quickChipsRow}>
                {TARGET_PF_PRESETS.map((target) => (
                  <button
                    className={`${styles.quickChip} ${Number(pf2Raw) === target ? styles.quickChipActive : ""}`}
                    key={target}
                    onClick={() => {
                      setActivePresetId(null);
                      setPf2Raw(target.toFixed(2));
                    }}
                    type="button"
                  >
                    目标 {target.toFixed(2)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className={styles.checkRow}>
            <input
              checked={hasHarmonicSource}
              onChange={(e) => {
                setActivePresetId(null);
                setHasHarmonicSource(e.target.checked);
              }}
              type="checkbox"
            />
            <span>现场含变频器 / 整流器 / 焊机 / UPS 等谐波源（提示串接调谐电抗器）</span>
          </label>
        </div>

        <div className="tool-panel">
          <h3>补偿容量与降损估算</h3>
          <ResultMetricCard
            badge={`参考整定 ${result.suggestedStepKvar ?? 0} kvar`}
            label="所需净电容补偿容量 Qc"
            subMetrics={[
              {
                label: "补偿前 → 后电流",
                value: `${formatElectricianNumber(result.beforeCurrentA ?? Number.NaN, 1)} → ${formatElectricianNumber(result.afterCurrentA ?? Number.NaN, 1)} A`,
              },
              {
                label: "线路电流降幅",
                value: `${formatElectricianNumber(result.currentReductionPct ?? Number.NaN, 1)} %`,
              },
              {
                label: "理论线损降幅",
                value: `${formatElectricianNumber(result.lineLossReductionPct ?? Number.NaN, 1)} %`,
              },
            ]}
            value={`${formatElectricianNumber(result.requiredQcKvar ?? Number.NaN, 2)} kvar`}
          />

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/ac-power-current", label: "交流功率电流" },
                { href: "/tools/load-demand-summary", label: "配电箱负荷汇总" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "净补偿容量：Qc = P × (tanφ1 − tanφ2)，其中 tanφ = √(1 − cos²φ) / cosφ",
          "电流降幅：ΔI% = (1 − cosφ1 / cosφ2) × 100%",
          "线损降幅（同功率同电压下 ΔP ∝ I²R）：ΔP% = (1 − (cosφ1 / cosφ2)²) × 100%",
        ]}
        references={[
          {
            code: "GB 50052-2009",
            clause: "第 6 章",
            note: "高压侧功率因数通常考核不低于 0.90；目标 cosφ2 > 0.98 容易在轻载时发生过补偿与母线电压抬升。",
          },
          {
            code: "GB 50227-2017",
            clause: "串联电抗器选配",
            note: "存在 5 次、7 次等谐波源时，禁止纯电容器直接并网，须按谐波谱匹配 7% 或 14% 串联调谐电抗器。",
          },
        ]}
      />
    </div>
  );
}
