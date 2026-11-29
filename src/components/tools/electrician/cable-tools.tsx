"use client";

import { Plus, Trash } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import {
  AMBIENT_TEMP_OPTIONS,
  CABLE_AMPACITY_PRESETS,
  CABLE_OD_CATALOG,
  CIRCUIT_GROUPING_OPTIONS,
  CONDUIT_SPECS,
  CONDUIT_TRAY_PRESETS,
  STANDARD_CABLE_SIZES,
  TRAY_SPECS,
  VOLTAGE_DROP_PRESETS,
  solveCableAmpacity,
  solveConduitTrayFill,
  solveVoltageDrop,
  type CableAmpacityInput,
  type ConduitMaterial,
  type ConduitTrayFillInput,
  type RacewayKind,
  type ResistivityTempMode,
  type TrayService,
  type VoltageDropInput,
  type VoltageDropLoadMode,
  type VoltageDropMode,
} from "@/lib/electrician/cable";
import {
  formatElectricianNumber,
  parseField,
  type CalcMode,
  type ConductorMaterial,
  type InstallMethod,
  type InsulationType,
  type PhaseMode,
  type PresetItem,
} from "@/lib/electrician/common";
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
// 1. 线缆参考载流量与截面选择（cable-ampacity）
// ============================================================================

export function CableAmpacityTool() {
  const initial = CABLE_AMPACITY_PRESETS[1].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(CABLE_AMPACITY_PRESETS[1].id);
  const [mode, setMode] = useState<CalcMode>(initial.mode);
  const [phase, setPhase] = useState<PhaseMode>(initial.phase);
  const [currentRaw, setCurrentRaw] = useState(String(initial.currentA));
  const [sizeMm2, setSizeMm2] = useState<number>(initial.sizeMm2);
  const [material, setMaterial] = useState<ConductorMaterial>(initial.material);
  const [insulation, setInsulation] = useState<InsulationType>(initial.insulation);
  const [method, setMethod] = useState<InstallMethod>(initial.method);
  const [ambientC, setAmbientC] = useState<number>(initial.ambientC);
  const [circuits, setCircuits] = useState<number>(initial.circuits);
  const [showLegacy25C, setShowLegacy25C] = useState<boolean>(initial.showLegacy25C);

  const result = useMemo(
    () =>
      solveCableAmpacity({
        mode,
        phase,
        currentA: parseField(currentRaw),
        sizeMm2,
        material,
        insulation,
        method,
        ambientC,
        circuits,
        showLegacy25C,
      }),
    [mode, phase, currentRaw, sizeMm2, material, insulation, method, ambientC, circuits, showLegacy25C],
  );

  const handlePreset = (preset: PresetItem<CableAmpacityInput>) => {
    setActivePresetId(preset.id);
    setMode(preset.data.mode);
    setPhase(preset.data.phase);
    setCurrentRaw(String(preset.data.currentA));
    setSizeMm2(preset.data.sizeMm2);
    setMaterial(preset.data.material);
    setInsulation(preset.data.insulation);
    setMethod(preset.data.method);
    setAmbientC(preset.data.ambientC);
    setCircuits(preset.data.circuits);
    setShowLegacy25C(preset.data.showLegacy25C);
  };

  const copySummary = useMemo(() => {
    if (!result.valid || !result.activeRow) return "";
    const row = result.activeRow;
    const lines = [
      `线缆参考载流量与截面选择（GB/T 16895.6-2014 30°C 空气基准）`,
      `工况：${phase === "three" ? "三相 380V (3 载流)" : "单相 220V (2 载流)"} / ${material === "copper" ? "铜芯" : "铝芯"} ${insulation.toUpperCase()} / 敷设方式 ${method} / 环境 ${ambientC}°C / ${circuits} 回路`,
      `标称截面：${row.sizeMm2} mm²（${row.awgApprox}）`,
      `30°C 基准载流量 Itab：${row.iTab !== null ? `${row.iTab} A` : "规范未列示"}`,
      `修正后参考载流量 Iz：${row.iZ !== null ? `${row.iZ} A` : "规范未列示"}（k1=${result.k1} × k2=${result.k2}）`,
    ];
    if (showLegacy25C && row.legacy25C !== null) {
      lines.push(`传统 25°C 手册对照 (B1 铜芯 PVC)：${row.legacy25C} A（仅作温差对比参考）`);
    }
    lines.push("施工估算提示：依据现行国标公开表格计算，不替代设计院施工图或持证电工现场实测。");
    return lines.join("\n");
  }, [result, phase, material, insulation, method, ambientC, circuits, showLegacy25C]);

  const activeRow = result.activeRow;

  return (
    <div>
      <PresetBar activeId={activePresetId} onSelect={handlePreset} presets={CABLE_AMPACITY_PRESETS} />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>敷设工况与参数设置</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>选型模式</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${mode === "by-current" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMode("by-current");
                  }}
                  type="button"
                >
                  按电流选截面
                </button>
                <button
                  className={`${styles.segButton} ${mode === "by-size" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMode("by-size");
                  }}
                  type="button"
                >
                  按截面查载流
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>相制与载流导体数</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${phase === "single" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setPhase("single");
                  }}
                  type="button"
                >
                  单相 220V (2芯)
                </button>
                <button
                  className={`${styles.segButton} ${phase === "three" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setPhase("three");
                  }}
                  type="button"
                >
                  三相 380V (3芯)
                </button>
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="ca-current">
                {mode === "by-current" ? "计算电流 Ib (A)" : "校核电流 Ib (A · 可选)"}
              </ToolLabel>
              <input
                className="tool-input"
                id="ca-current"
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

            {mode === "by-size" ? (
              <div>
                <ToolLabel htmlFor="ca-size">指定标称截面 (mm²)</ToolLabel>
                <select
                  className="tool-select"
                  id="ca-size"
                  onChange={(e) => {
                    setActivePresetId(null);
                    setSizeMm2(Number(e.target.value));
                  }}
                  value={sizeMm2}
                >
                  {STANDARD_CABLE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size} mm²
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <ToolLabel htmlFor="ca-method">敷设方式 (GB/T 16895.6)</ToolLabel>
                <select
                  className="tool-select"
                  id="ca-method"
                  onChange={(e) => {
                    setActivePresetId(null);
                    setMethod(e.target.value as InstallMethod);
                  }}
                  value={method}
                >
                  <option value="B1">B1 穿导管 / 封闭线槽</option>
                  <option value="C">C 沿墙明敷 / 无孔托盘</option>
                  <option value="E">E 有孔桥架 / 空气自由敷设</option>
                </select>
              </div>
            )}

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
                  铜芯 (Cu)
                </button>
                <button
                  className={`${styles.segButton} ${material === "aluminum" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMaterial("aluminum");
                  }}
                  type="button"
                >
                  铝芯 (Al)
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>绝缘耐温等级</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${insulation === "pvc" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setInsulation("pvc");
                  }}
                  type="button"
                >
                  PVC 70°C
                </button>
                <button
                  className={`${styles.segButton} ${insulation === "xlpe" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setInsulation("xlpe");
                  }}
                  type="button"
                >
                  XLPE 90°C
                </button>
              </div>
            </div>

            {mode === "by-size" && (
              <div>
                <ToolLabel htmlFor="ca-method-size">敷设方式 (GB/T 16895.6)</ToolLabel>
                <select
                  className="tool-select"
                  id="ca-method-size"
                  onChange={(e) => {
                    setActivePresetId(null);
                    setMethod(e.target.value as InstallMethod);
                  }}
                  value={method}
                >
                  <option value="B1">B1 穿导管 / 封闭线槽</option>
                  <option value="C">C 沿墙明敷 / 无孔托盘</option>
                  <option value="E">E 有孔桥架 / 空气自由敷设</option>
                </select>
              </div>
            )}

            <div>
              <ToolLabel htmlFor="ca-ambient">环境空气温度 (°C)</ToolLabel>
              <select
                className="tool-select"
                id="ca-ambient"
                onChange={(e) => {
                  setActivePresetId(null);
                  setAmbientC(Number(e.target.value));
                }}
                value={ambientC}
              >
                {AMBIENT_TEMP_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t} °C{t === 30 ? "（国标基准）" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <ToolLabel htmlFor="ca-circuits">并列/成束回路数</ToolLabel>
              <select
                className="tool-select"
                id="ca-circuits"
                onChange={(e) => {
                  setActivePresetId(null);
                  setCircuits(Number(e.target.value));
                }}
                value={circuits}
              >
                {CIRCUIT_GROUPING_OPTIONS.map((count) => (
                  <option key={count} value={count}>
                    {count} 回路
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className={styles.checkRow}>
            <input
              checked={showLegacy25C}
              onChange={(e) => {
                setActivePresetId(null);
                setShowLegacy25C(e.target.checked);
              }}
              type="checkbox"
            />
            <span>显示传统 25°C 手册对照（1.5–35 mm² 铜芯 PVC B1）</span>
          </label>
        </div>

        <div className="tool-panel">
          <h3>选型结论与分级告警</h3>
          <ResultMetricCard
            badge={activeRow ? activeRow.awgApprox : "超出单拼 240 mm²"}
            label={mode === "by-current" ? "推荐最小合规标称截面" : "当前指定标称截面"}
            subMetrics={[
              {
                label: "30°C 基准载流量 Itab",
                value: activeRow?.iTab !== null && activeRow?.iTab !== undefined ? `${activeRow.iTab} A` : "规范未列示",
              },
              {
                label: "修正参考载流量 Iz",
                value: activeRow?.iZ !== null && activeRow?.iZ !== undefined ? `${activeRow.iZ} A` : "规范未列示",
              },
              {
                label: "综合校正系数 (k1×k2)",
                value:
                  result.k1 !== null && result.k2 !== null
                    ? `${result.combinedFactor} (${result.k1}×${result.k2})`
                    : "—",
              },
            ]}
            value={activeRow ? `${activeRow.sizeMm2} mm²` : "需多拼 / 母线槽"}
          />

          {showLegacy25C && (
            <div className={styles.noteBanner}>
              <strong>传统 25°C vs 现行 30°C 基准温差说明：</strong>
              {activeRow?.legacy25C !== null && activeRow?.legacy25C !== undefined
                ? `传统 25°C 手册（铜芯 PVC 穿管 B1）对应 ${activeRow.sizeMm2} mm² 参考值为 ${activeRow.legacy25C} A，比现行 GB/T 16895.6-2014（30°C 基准 ${activeRow.iTab} A）高约 ${Math.round(((activeRow.legacy25C - (activeRow.iTab ?? 0)) / (activeRow.iTab ?? 1)) * 100)}%，源于基准环境温度低 5°C，选型应以现行 30°C 国标校核为准。`
                : "传统 25°C 对照仅适用于 1.5–35 mm² 铜芯 PVC B1 穿管工况；当前规格以 GB/T 16895.6-2014（30°C 基准）为准。"}
            </div>
          )}

          {result.comparisonRows.length > 0 && (
            <div className={styles.compareTableWrap}>
              <table className={styles.compareTable}>
                <thead>
                  <tr>
                    <th>标称截面</th>
                    <th>30°C 基准</th>
                    <th>修正 Iz</th>
                    {showLegacy25C && <th>25°C 旧表</th>}
                    <th>近似 AWG</th>
                    <th>判定</th>
                  </tr>
                </thead>
                <tbody>
                  {result.comparisonRows.map((row) => {
                    const isHighlighted = activeRow?.sizeMm2 === row.sizeMm2;
                    return (
                      <tr className={isHighlighted ? styles.compareRowActive : ""} key={row.sizeMm2}>
                        <td>{row.sizeMm2} mm²</td>
                        <td>{row.iTab !== null ? `${row.iTab} A` : "未列示"}</td>
                        <td>{row.iZ !== null ? `${row.iZ} A` : "未列示"}</td>
                        {showLegacy25C && <td>{row.legacy25C !== null ? `${row.legacy25C} A` : "—"}</td>}
                        <td>{row.awgApprox}</td>
                        <td>{row.statusLabel}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copySummary} />
            <RelatedToolLinks
              links={[
                { href: "/tools/breaker-rcd-selector", label: "断路器与漏保选型" },
                { href: "/tools/awg-wire-gauge", label: "AWG 线规对照" },
                { href: "/tools/voltage-drop", label: "线路电压降计算" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "修正参考载流量：Iz = Itab(30°C) × k1(温度) × k2(并列成束)",
          "非列表温度换算边界：f = √[(θm − θ2) / (θm − 30)]（PVC 取 θm = 70°C，XLPE 取 θm = 90°C）",
          "规范未列示单元格严格返回「未列示」，严禁线性插值或外推",
        ]}
        references={[
          {
            code: "GB/T 16895.6-2014",
            clause: "附录 B 表 B.52.2–B.52.20",
            note: "30°C 空气基准主表、环境温度校正系数 k1 与多回路成束校正系数 k2。",
          },
          {
            code: "GB 50054-2011",
            clause: "第 3.2.2 条",
            note: "固定敷设绝缘铝导体最小标称截面为 10 mm²，铜导体为 1.5 mm²。",
          },
        ]}
      />
    </div>
  );
}

// ============================================================================
// 2. 线路电压降计算（voltage-drop）
// ============================================================================

export function VoltageDropTool() {
  const initial = VOLTAGE_DROP_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(VOLTAGE_DROP_PRESETS[0].id);
  const [mode, setMode] = useState<VoltageDropMode>(initial.mode);
  const [phase, setPhase] = useState<PhaseMode>(initial.phase);
  const [voltageRaw, setVoltageRaw] = useState(String(initial.voltageV));
  const [material, setMaterial] = useState<ConductorMaterial>(initial.material);
  const [tempMode, setTempMode] = useState<ResistivityTempMode>(initial.tempMode);
  const [loadMode, setLoadMode] = useState<VoltageDropLoadMode>(initial.loadMode);
  const [currentRaw, setCurrentRaw] = useState(String(initial.currentA));
  const [powerRaw, setPowerRaw] = useState(String(initial.powerKw));
  const [pfRaw, setPfRaw] = useState(String(initial.powerFactor));
  const [lengthRaw, setLengthRaw] = useState(String(initial.lengthM));
  const [sizeMm2, setSizeMm2] = useState<number>(initial.sizeMm2);
  const [maxDropRaw, setMaxDropRaw] = useState(String(initial.maxDropPct));

  const result = useMemo(
    () =>
      solveVoltageDrop({
        mode,
        phase,
        voltageV: parseField(voltageRaw),
        material,
        tempMode,
        loadMode,
        currentA: parseField(currentRaw),
        powerKw: parseField(powerRaw),
        powerFactor: parseField(pfRaw),
        lengthM: parseField(lengthRaw),
        sizeMm2,
        maxDropPct: parseField(maxDropRaw),
      }),
    [
      mode,
      phase,
      voltageRaw,
      material,
      tempMode,
      loadMode,
      currentRaw,
      powerRaw,
      pfRaw,
      lengthRaw,
      sizeMm2,
      maxDropRaw,
    ],
  );

  const handlePreset = (preset: PresetItem<VoltageDropInput>) => {
    setActivePresetId(preset.id);
    setMode(preset.data.mode);
    setPhase(preset.data.phase);
    setVoltageRaw(String(preset.data.voltageV));
    setMaterial(preset.data.material);
    setTempMode(preset.data.tempMode);
    setLoadMode(preset.data.loadMode);
    setCurrentRaw(String(preset.data.currentA));
    setPowerRaw(String(preset.data.powerKw));
    setPfRaw(String(preset.data.powerFactor));
    setLengthRaw(String(preset.data.lengthM));
    setSizeMm2(preset.data.sizeMm2);
    setMaxDropRaw(String(preset.data.maxDropPct));
  };

  const switchPhase = (nextPhase: PhaseMode) => {
    setActivePresetId(null);
    setPhase(nextPhase);
    setVoltageRaw(nextPhase === "three" ? "380" : "220");
  };

  const copySummary = useMemo(() => {
    if (!result.valid || result.dropPct === null || result.selectedSizeMm2 === null) return "";
    return [
      `线路电压降计算（${phase === "three" ? "三相" : "单相"} ${voltageRaw} V · ${material === "copper" ? "铜芯" : "铝芯"} · ${tempMode === "70C" ? "70°C 热态" : "20°C 常温"}）`,
      `标称截面：${result.selectedSizeMm2} mm²，单程长度：${lengthRaw} m，电流：${formatElectricianNumber(result.currentA ?? Number.NaN, 2)} A，cosφ：${pfRaw}`,
      `电压降：${formatElectricianNumber(result.dropVolts ?? Number.NaN, 2)} V（${formatElectricianNumber(result.dropPct, 2)}%），末端电压：${formatElectricianNumber(result.terminalVoltageV ?? Number.NaN, 1)} V`,
      `负荷矩简算对照 (C=${result.loadMomentConstantC})：${formatElectricianNumber(result.loadMomentDropPct ?? Number.NaN, 2)}%（${result.reactanceEnabled ? "含感抗 X0=0.08 Ω/km" : "S<35 mm² 忽略感抗"}）`,
      "施工估算提示：依据现行国标公开公式估算，不替代设计院施工图或持证电工现场实测。",
    ].join("\n");
  }, [result, phase, voltageRaw, material, tempMode, lengthRaw, pfRaw]);

  return (
    <div>
      <PresetBar activeId={activePresetId} onSelect={handlePreset} presets={VOLTAGE_DROP_PRESETS} />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>线路与负荷参数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>计算方向</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${mode === "forward" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMode("forward");
                  }}
                  type="button"
                >
                  正算压降 ΔU%
                </button>
                <button
                  className={`${styles.segButton} ${mode === "reverse" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMode("reverse");
                  }}
                  type="button"
                >
                  反算最小截面
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>系统制式</ToolLabel>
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
                  铜芯 (Cu)
                </button>
                <button
                  className={`${styles.segButton} ${material === "aluminum" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setMaterial("aluminum");
                  }}
                  type="button"
                >
                  铝芯 (Al)
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>计算电阻率基准温度</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${tempMode === "70C" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setTempMode("70C");
                  }}
                  type="button"
                >
                  70°C 热态 (默认)
                </button>
                <button
                  className={`${styles.segButton} ${tempMode === "20C" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setTempMode("20C");
                  }}
                  type="button"
                >
                  20°C 常温
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>负荷录入方式</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${loadMode === "by-current" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    if (result.valid && result.currentA !== null) {
                      setCurrentRaw(formatElectricianNumber(result.currentA, 2));
                    }
                    setLoadMode("by-current");
                  }}
                  type="button"
                >
                  按电流 Ib (A)
                </button>
                <button
                  className={`${styles.segButton} ${loadMode === "by-power" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    if (result.valid && result.powerKw !== null) {
                      setPowerRaw(formatElectricianNumber(result.powerKw, 2));
                    }
                    setLoadMode("by-power");
                  }}
                  type="button"
                >
                  按功率 P (kW)
                </button>
              </div>
            </div>

            {loadMode === "by-current" ? (
              <div>
                <ToolLabel htmlFor="vd-current">计算电流 Ib (A)</ToolLabel>
                <input
                  className="tool-input"
                  id="vd-current"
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
            ) : (
              <div>
                <ToolLabel htmlFor="vd-power">有功功率 P (kW)</ToolLabel>
                <input
                  className="tool-input"
                  id="vd-power"
                  inputMode="decimal"
                  min={0}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setPowerRaw(e.target.value);
                  }}
                  step="0.5"
                  type="number"
                  value={powerRaw}
                />
              </div>
            )}

            <div>
              <ToolLabel htmlFor="vd-length">单程供电距离 L (m)</ToolLabel>
              <input
                className="tool-input"
                id="vd-length"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setLengthRaw(e.target.value);
                }}
                step="5"
                type="number"
                value={lengthRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="vd-pf">功率因数 cosφ</ToolLabel>
              <input
                className="tool-input"
                id="vd-pf"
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
            </div>

            {mode === "forward" ? (
              <div>
                <ToolLabel htmlFor="vd-size">标称截面 S (mm²)</ToolLabel>
                <select
                  className="tool-select"
                  id="vd-size"
                  onChange={(e) => {
                    setActivePresetId(null);
                    setSizeMm2(Number(e.target.value));
                  }}
                  value={sizeMm2}
                >
                  {STANDARD_CABLE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size} mm²{size >= 35 ? "（计感抗）" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <ToolLabel htmlFor="vd-max-drop">目标允许压降 ΔUmax (%)</ToolLabel>
                <input
                  className="tool-input"
                  id="vd-max-drop"
                  inputMode="decimal"
                  max={15}
                  min={0.5}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setMaxDropRaw(e.target.value);
                  }}
                  step="0.5"
                  type="number"
                  value={maxDropRaw}
                />
                <div className={styles.quickChipsRow}>
                  {[3, 5].map((pct) => (
                    <button
                      className={`${styles.quickChip} ${Number(maxDropRaw) === pct ? styles.quickChipActive : ""}`}
                      key={pct}
                      onClick={() => {
                        setActivePresetId(null);
                        setMaxDropRaw(String(pct));
                      }}
                      type="button"
                    >
                      {pct === 3 ? "3% 支线推荐" : "5% 国标上限"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <ToolLabel htmlFor="vd-voltage">系统标称电压 U (V)</ToolLabel>
              <input
                className="tool-input"
                id="vd-voltage"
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
        </div>

        <div className="tool-panel">
          <h3>压降结论与分级告警</h3>
          <ResultMetricCard
            badge={result.reactanceEnabled ? "S ≥ 35 mm² 含感抗 X0=0.08" : "S < 35 mm² 纯阻简算"}
            label={mode === "forward" ? "计算电压降比例 ΔU%" : "满足压降要求的最小标称截面"}
            subMetrics={[
              {
                label: mode === "forward" ? "压降电压 / 末端电压" : "实算压降 / 末端电压",
                value:
                  result.dropVolts !== null && result.terminalVoltageV !== null
                    ? `${formatElectricianNumber(result.dropVolts, 2)} V / ${formatElectricianNumber(result.terminalVoltageV, 1)} V`
                    : "—",
              },
              {
                label: `负荷矩 C=${result.loadMomentConstantC ?? "—"} 简算`,
                value:
                  result.loadMomentDropPct !== null
                    ? `${formatElectricianNumber(result.loadMomentDropPct, 2)}%`
                    : "—",
              },
              {
                label: `电阻率 ρ (${tempMode === "70C" ? "70°C" : "20°C"})`,
                value:
                  result.resistivity !== null
                    ? `${result.resistivity} Ω·mm²/m`
                    : "—",
              },
            ]}
            value={
              mode === "forward"
                ? `${formatElectricianNumber(result.dropPct ?? Number.NaN, 2)}%`
                : result.selectedSizeMm2 !== null
                  ? `${result.selectedSizeMm2} mm²（${formatElectricianNumber(result.dropPct ?? Number.NaN, 2)}%）`
                  : "需多拼 / 升压"
            }
          />

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copySummary} />
            <RelatedToolLinks
              links={[
                { href: "/tools/cable-ampacity", label: "线缆参考载流量" },
                { href: "/tools/ac-power-current", label: "交流功率与电流计算" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "单相两线：ΔU = 2 × I × L × [(ρ/S)·cosφ + (X0/1000)·sinφ]，ΔU% = (ΔU / U) × 100%",
          "三相四线/五线：ΔU = √3 × I × L × [(ρ/S)·cosφ + (X0/1000)·sinφ]，S ≥ 35 mm² 自动取 X0 = 0.08 Ω/km",
          "负荷矩对照：ΔU_C% = (P × L) / (C × S)（380V 铜 77 / 铝 46，220V 铜 12.8 / 铝 7.75）",
        ]}
        references={[
          {
            code: "GB 50052-2009 / GB 51348-2019",
            clause: "第 5.0.4 / 3.4.3 条",
            note: "正常运行下一般照明与动力设备端子电压偏差允许值为 ±5%；末端支线推荐控制压降 ≤ 3% 以预留干线及变压器裕度。",
          },
          {
            code: "《工业与民用供配电设计手册》",
            clause: "电阻率与感抗口径",
            note: "工作热态 70°C 取 ρ 铜=0.0225、铝=0.036；常温 20°C 取 ρ 铜=0.0175、铝=0.0282。",
          },
        ]}
      />
    </div>
  );
}

// ============================================================================
// 3. 穿管与桥架填充率（conduit-tray-fill）
// ============================================================================

interface FillRowDraft {
  readonly id: string;
  readonly specId: string;
  readonly quantityRaw: string;
  readonly customOdRaw: string;
  readonly isPeOnly: boolean;
  readonly isSingleCore: boolean;
}

function toFillRowDrafts(input: ConduitTrayFillInput): FillRowDraft[] {
  return input.rows.map((row) => {
    const spec = CABLE_OD_CATALOG.find((item) => item.id === row.specId);
    return {
      id: row.id,
      specId: row.specId,
      quantityRaw: String(row.quantity),
      customOdRaw: row.customOdMm !== null ? String(row.customOdMm) : "",
      isPeOnly: Boolean(row.isPeOnly),
      isSingleCore: row.isSingleCoreOverride ?? spec?.isSingleCore ?? true,
    };
  });
}

export function ConduitTrayFillTool() {
  const initial = CONDUIT_TRAY_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(CONDUIT_TRAY_PRESETS[0].id);
  const [racewayKind, setRacewayKind] = useState<RacewayKind>(initial.racewayKind);
  const [conduitMaterial, setConduitMaterial] = useState<ConduitMaterial>(initial.conduitMaterial);
  const [conduitId, setConduitId] = useState<string>(initial.conduitId);
  const [trayService, setTrayService] = useState<TrayService>(initial.trayService);
  const [trayId, setTrayId] = useState<string>(initial.trayId);
  const [isAcCircuit, setIsAcCircuit] = useState<boolean>(initial.isAcCircuit);
  const [rows, setRows] = useState<FillRowDraft[]>(() => toFillRowDrafts(initial));
  const [nextSeq, setNextSeq] = useState(1);

  const result = useMemo(
    () =>
      solveConduitTrayFill({
        racewayKind,
        conduitMaterial,
        conduitId,
        trayService,
        trayId,
        isAcCircuit,
        rows: rows.map((row) => ({
          id: row.id,
          specId: row.specId,
          quantity: parseField(row.quantityRaw),
          customOdMm: row.customOdRaw.trim() === "" ? null : parseField(row.customOdRaw),
          isPeOnly: row.isPeOnly,
          isSingleCoreOverride: row.isSingleCore,
        })),
      }),
    [racewayKind, conduitMaterial, conduitId, trayService, trayId, isAcCircuit, rows],
  );

  const handlePreset = (preset: PresetItem<ConduitTrayFillInput>) => {
    setActivePresetId(preset.id);
    setRacewayKind(preset.data.racewayKind);
    setConduitMaterial(preset.data.conduitMaterial);
    setConduitId(preset.data.conduitId);
    setTrayService(preset.data.trayService);
    setTrayId(preset.data.trayId);
    setIsAcCircuit(preset.data.isAcCircuit);
    setRows(toFillRowDrafts(preset.data));
  };

  const updateRow = (id: string, patch: Partial<FillRowDraft>) => {
    setActivePresetId(null);
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    setActivePresetId(null);
    const id = `cable-${nextSeq}`;
    setNextSeq((n) => n + 1);
    const defaultSpec = racewayKind === "conduit" ? CABLE_OD_CATALOG[1] : CABLE_OD_CATALOG[9];
    setRows((prev) => [
      ...prev,
      {
        id,
        specId: defaultSpec.id,
        quantityRaw: "1",
        customOdRaw: "",
        isPeOnly: false,
        isSingleCore: defaultSpec.isSingleCore,
      },
    ]);
  };

  const removeRow = (id: string) => {
    setActivePresetId(null);
    setRows((prev) => prev.filter((row) => row.id !== id));
  };

  const fillBarWidth = Math.min(100, Math.max(0, result.fillPct ?? 0));
  const fillBarClass =
    result.fillPct === null
      ? styles.fillBarOk
      : result.fillPct > result.maxFillPct
        ? styles.fillBarDanger
        : result.fillPct > result.maxFillPct * 0.85
          ? styles.fillBarWarn
          : styles.fillBarOk;

  const copySummary = useMemo(() => {
    if (!result.valid || result.fillPct === null) return "";
    const racewayDesc =
      racewayKind === "conduit"
        ? `导管（${conduitMaterial === "steel" ? "金属钢管" : "PVC 管"} · ${CONDUIT_SPECS.find((c) => c.id === conduitId)?.label ?? conduitId}）`
        : `电缆桥架（${trayService === "control" ? "控制电缆 50%" : "电力电缆 40%"} · ${TRAY_SPECS.find((t) => t.id === trayId)?.label ?? trayId}）`;
    return [
      `穿管与桥架填充率估算：${racewayDesc}`,
      `实际填充率：${formatElectricianNumber(result.fillPct, 1)}%（规范上限 ${result.maxFillPct}%）`,
      `线缆总截面积：${formatElectricianNumber(result.totalCableAreaMm2 ?? Number.NaN, 1)} mm² / 管槽截面积：${formatElectricianNumber(result.racewayAreaMm2 ?? Number.NaN, 1)} mm²`,
      `推荐最小规格：${result.recommendedRacewayLabel ?? "超出当前最大规格"}`,
      ...result.resolvedRows.map(
        (r) =>
          `  - ${r.label} × ${r.quantity}（外径 ${r.effectiveOdMm} mm${r.isOverridden ? " 实测覆写" : ""}，面积 ${formatElectricianNumber(r.subtotalAreaMm2, 1)} mm²）`,
      ),
    ].join("\n");
  }, [result, racewayKind, conduitMaterial, conduitId, trayService, trayId]);

  return (
    <div>
      <PresetBar
        activeId={activePresetId}
        label="典型穿管与桥架敷设预设（点击一键填入）"
        onSelect={handlePreset}
        presets={CONDUIT_TRAY_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>管槽规格与混装线缆明细</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>敷设载体模式</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${racewayKind === "conduit" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setRacewayKind("conduit");
                  }}
                  type="button"
                >
                  电线导管 (≤40%)
                </button>
                <button
                  className={`${styles.segButton} ${racewayKind === "tray" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setRacewayKind("tray");
                  }}
                  type="button"
                >
                  电缆桥架 (40/50%)
                </button>
              </div>
            </div>

            {racewayKind === "conduit" ? (
              <>
                <div>
                  <ToolLabel>导管材质</ToolLabel>
                  <div className={styles.segmentedRow}>
                    <button
                      className={`${styles.segButton} ${conduitMaterial === "pvc" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setConduitMaterial("pvc");
                      }}
                      type="button"
                    >
                      PVC 阻燃管
                    </button>
                    <button
                      className={`${styles.segButton} ${conduitMaterial === "steel" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setConduitMaterial("steel");
                      }}
                      type="button"
                    >
                      金属钢管 (SC/JDG)
                    </button>
                  </div>
                </div>

                <div>
                  <ToolLabel htmlFor="ct-conduit">导管公称直径</ToolLabel>
                  <select
                    className="tool-select"
                    id="ct-conduit"
                    onChange={(e) => {
                      setActivePresetId(null);
                      setConduitId(e.target.value);
                    }}
                    value={conduitId}
                  >
                    {CONDUIT_SPECS.map((spec) => (
                      <option key={spec.id} value={spec.id}>
                        {spec.label}
                      </option>
                    ))}
                  </select>
                </div>

                {conduitMaterial === "steel" && (
                  <div style={{ display: "flex", alignItems: "flex-end" }}>
                    <label className={styles.checkRow} style={{ marginTop: 0 }}>
                      <input
                        checked={isAcCircuit}
                        onChange={(e) => {
                          setActivePresetId(null);
                          setIsAcCircuit(e.target.checked);
                        }}
                        type="checkbox"
                      />
                      <span>交流 50Hz 回路（校核钢管单芯涡流禁忌）</span>
                    </label>
                  </div>
                )}
              </>
            ) : (
              <>
                <div>
                  <ToolLabel>桥架线缆类别（填充上限）</ToolLabel>
                  <div className={styles.segmentedRow}>
                    <button
                      className={`${styles.segButton} ${trayService === "power" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setTrayService("power");
                      }}
                      type="button"
                    >
                      电力电缆 (≤40%)
                    </button>
                    <button
                      className={`${styles.segButton} ${trayService === "control" ? styles.segButtonActive : ""}`}
                      onClick={() => {
                        setActivePresetId(null);
                        setTrayService("control");
                      }}
                      type="button"
                    >
                      控制电缆 (≤50%)
                    </button>
                  </div>
                </div>

                <div>
                  <ToolLabel htmlFor="ct-tray">桥架规格（宽 × 高）</ToolLabel>
                  <select
                    className="tool-select"
                    id="ct-tray"
                    onChange={(e) => {
                      setActivePresetId(null);
                      setTrayId(e.target.value);
                    }}
                    value={trayId}
                  >
                    {TRAY_SPECS.map((spec) => (
                      <option key={spec.id} value={spec.id}>
                        {spec.label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          <div className={styles.circuitHeaderRow}>
            <ToolLabel>穿放线缆明细（共 {rows.length} 组）</ToolLabel>
            <button className={styles.addCircuitBtn} onClick={addRow} type="button">
              <Plus aria-hidden="true" size={14} />
              <span>添加线缆</span>
            </button>
          </div>

          <div className={styles.circuitList}>
            {rows.map((row, idx) => {
              const catalogItem = CABLE_OD_CATALOG.find((item) => item.id === row.specId);
              const resolved = result.resolvedRows.find((r) => r.id === row.id);
              return (
                <div className={styles.circuitCard} key={row.id}>
                  <div className={styles.circuitCardTop}>
                    <select
                      aria-label={`线缆组 ${idx + 1} 规格`}
                      className={styles.circuitNameInput}
                      onChange={(e) => {
                        const nextSpecId = e.target.value;
                        const nextSpec = CABLE_OD_CATALOG.find((item) => item.id === nextSpecId);
                        updateRow(row.id, {
                          specId: nextSpecId,
                          isSingleCore: nextSpec?.isSingleCore ?? true,
                        });
                      }}
                      value={row.specId}
                    >
                      {CABLE_OD_CATALOG.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}（参考外径 {item.outerDiameterMm} mm）
                        </option>
                      ))}
                      <option value="custom">自定义规格（手动填厂家实测外径）</option>
                    </select>
                    <button
                      aria-label={`删除线缆组 ${idx + 1}`}
                      className={styles.circuitRemoveBtn}
                      onClick={() => removeRow(row.id)}
                      title="删除线缆"
                      type="button"
                    >
                      <Trash aria-hidden="true" size={15} />
                    </button>
                  </div>

                  <div className={styles.circuitGrid}>
                    <div className={styles.compactField}>
                      <label htmlFor={`ct-qty-${row.id}`}>根数</label>
                      <input
                        className={styles.compactInput}
                        id={`ct-qty-${row.id}`}
                        inputMode="numeric"
                        min={1}
                        onChange={(e) => updateRow(row.id, { quantityRaw: e.target.value })}
                        step="1"
                        type="number"
                        value={row.quantityRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`ct-od-${row.id}`}>
                        实测外径覆写 (mm)
                      </label>
                      <input
                        className={styles.compactInput}
                        id={`ct-od-${row.id}`}
                        inputMode="decimal"
                        min={0.5}
                        onChange={(e) => updateRow(row.id, { customOdRaw: e.target.value })}
                        placeholder={catalogItem ? `默认 ${catalogItem.outerDiameterMm}` : "必填外径"}
                        step="0.1"
                        type="number"
                        value={row.customOdRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label>导体属性</label>
                      <label className={styles.checkRow} style={{ marginTop: 6 }}>
                        <input
                          checked={row.isPeOnly}
                          onChange={(e) => updateRow(row.id, { isPeOnly: e.target.checked })}
                          type="checkbox"
                        />
                        <span>纯 PE 保护线</span>
                      </label>
                    </div>
                  </div>

                  {resolved && (
                    <div className={styles.circuitMetaLine}>
                      有效外径 {resolved.effectiveOdMm} mm{resolved.isOverridden ? "（已手动覆写）" : ""} ·
                      小计截面积 {formatElectricianNumber(resolved.subtotalAreaMm2, 1)} mm²
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="tool-panel">
          <h3>填充率判定与推荐规格</h3>
          <ResultMetricCard
            badge={`规范上限 ≤ ${result.maxFillPct}%`}
            label="当前截面积填充率"
            subMetrics={[
              {
                label: "线缆总截面积",
                value:
                  result.totalCableAreaMm2 !== null
                    ? `${formatElectricianNumber(result.totalCableAreaMm2, 1)} mm²`
                    : "—",
              },
              {
                label: "管槽可用截面积",
                value:
                  result.racewayAreaMm2 !== null
                    ? `${formatElectricianNumber(result.racewayAreaMm2, 1)} mm²`
                    : "—",
              },
              {
                label: "推荐最小规格",
                value: result.recommendedRacewayLabel ?? "超出列表最大规格",
              },
            ]}
            value={
              result.fillPct !== null
                ? `${formatElectricianNumber(result.fillPct, 1)}%`
                : "—"
            }
          />

          <div className={styles.fillMeterWrap}>
            <div className={styles.fillMeterHeader}>
              <span>填充率进度条（共 {result.totalCableCount} 根 / {result.totalLiveConductors} 根载流）</span>
              <strong>
                {result.fillPct !== null ? `${formatElectricianNumber(result.fillPct, 1)}%` : "—"} / {result.maxFillPct}%
              </strong>
            </div>
            <div className={styles.fillTrack}>
              <div className={`${styles.fillBar} ${fillBarClass}`} style={{ width: `${fillBarWidth}%` }} />
              <div
                className={styles.fillLimitMarker}
                style={{ left: `${result.maxFillPct}%` }}
                title={`规范上限 ${result.maxFillPct}%`}
              />
            </div>
            <div className={styles.fillLegend}>
              <span>0%</span>
              <span>上限竖线：{result.maxFillPct}%</span>
              <span>100%</span>
            </div>
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copySummary} />
            <RelatedToolLinks
              links={[
                { href: "/tools/cable-ampacity", label: "线缆参考载流量（成束折减）" },
                { href: "/tools/voltage-drop", label: "线路电压降计算" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "线缆截面积：Σ [n_i × π × (d_i / 2)²]（不同厂家绝缘厚度差异可通过「实测外径覆写」修正）",
          "导管内径截面积：π × (D_内 / 2)²，填充率上限 ≤ 40%；桥架截面积：W × H，电力 ≤ 40% / 控制 ≤ 50%",
        ]}
        references={[
          {
            code: "GB 50303-2015 / GB 51348-2019",
            clause: "导管穿线与桥架填充",
            note: "电线导管内穿线总截面积不应超过管内截面积的 40%；电力电缆桥架填充率不宜大于 40%，控制电缆不宜大于 50%。",
          },
          {
            code: "GB 50054-2011",
            clause: "交流单芯穿管与成束折减",
            note: "严禁单根交流相线/零线单独穿入闭合钢管以防涡流发热；导管内载流线 ≥ 4 根须按 GB/T 16895.6-2014 表 B.52.17 折减。",
          },
        ]}
      />
    </div>
  );
}
