"use client";

import { useMemo, useState } from "react";
import {
  BATTERY_BACKUP_PRESETS,
  DIESEL_GENERATOR_PRESETS,
  MOTOR_STARTING_METHOD_TABLE,
  STANDARD_DIESEL_GENERATOR_CAPACITIES_KVA,
  UPS_EPS_PRESETS,
  solveBatteryBackupSizing,
  solveDieselGeneratorSizing,
  solveUpsEpsSizing,
  type BatteryBackupSizingInput,
  type BatteryCellVoltage,
  type BatteryDischargeRate,
  type DieselGeneratorInput,
  type EmergencySystemType,
  type GeneratorCapacityMode,
  type GeneratorDeratingMode,
  type MotorStartingMethod,
  type UpsEpsSizingInput,
  type UpsEpsTopology,
} from "@/lib/electrical/emergency-power";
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
// 1. UPS/EPS 容量选型与冗余校核（ups-eps-sizing）
// ============================================================================

export function UpsEpsSizingTool() {
  const initial = UPS_EPS_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(UPS_EPS_PRESETS[0].id);
  const [systemType, setSystemType] = useState<EmergencySystemType>(initial.systemType);
  const [topology, setTopology] = useState<UpsEpsTopology>(initial.topology);
  const [activeLoadRaw, setActiveLoadRaw] = useState(String(initial.activeLoadKw));
  const [outputPfRaw, setOutputPfRaw] = useState(String(initial.outputPowerFactor));
  const [loadMarginRaw, setLoadMarginRaw] = useState(String(initial.loadMarginRatePct));
  const [nUnitsRaw, setNUnitsRaw] = useState(String(initial.nActiveUnits));
  const [invEffRaw, setInvEffRaw] = useState(String(initial.inverterEfficiency));
  const [epsMotorKwRaw, setEpsMotorKwRaw] = useState(String(initial.epsMaxMotorKw));
  const [epsMultRaw, setEpsMultRaw] = useState(String(initial.epsMotorStartingMultiplier));
  const [epsOverloadRaw, setEpsOverloadRaw] = useState(String(initial.epsInverterOverloadRatio));

  const parsedInput = useMemo<UpsEpsSizingInput>(
    () => ({
      systemType,
      activeLoadKw: parseField(activeLoadRaw),
      outputPowerFactor: parseField(outputPfRaw),
      loadMarginRatePct: parseField(loadMarginRaw),
      topology,
      nActiveUnits: parseField(nUnitsRaw),
      inverterEfficiency: parseField(invEffRaw),
      epsMaxMotorKw: parseField(epsMotorKwRaw),
      epsMotorStartingMultiplier: parseField(epsMultRaw),
      epsInverterOverloadRatio: parseField(epsOverloadRaw),
    }),
    [
      systemType,
      activeLoadRaw,
      outputPfRaw,
      loadMarginRaw,
      topology,
      nUnitsRaw,
      invEffRaw,
      epsMotorKwRaw,
      epsMultRaw,
      epsOverloadRaw,
    ],
  );

  const result = useMemo(() => solveUpsEpsSizing(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<UpsEpsSizingInput>) => {
    setActivePresetId(preset.id);
    setSystemType(preset.data.systemType);
    setTopology(preset.data.topology);
    setActiveLoadRaw(String(preset.data.activeLoadKw));
    setOutputPfRaw(String(preset.data.outputPowerFactor));
    setLoadMarginRaw(String(preset.data.loadMarginRatePct));
    setNUnitsRaw(String(preset.data.nActiveUnits));
    setInvEffRaw(String(preset.data.inverterEfficiency));
    setEpsMotorKwRaw(String(preset.data.epsMaxMotorKw));
    setEpsMultRaw(String(preset.data.epsMotorStartingMultiplier));
    setEpsOverloadRaw(String(preset.data.epsInverterOverloadRatio));
  };

  const meterRatioPct =
    systemType === "eps" && result.epsSurgeRatio !== null
      ? Math.min(100, Math.max(0, (result.epsSurgeRatio / (parseField(epsOverloadRaw) || 1.2)) * 100))
      : Math.min(100, Math.max(0, result.faultLoadRatePct ?? 0));
  const meterToneClass =
    systemType === "eps"
      ? result.epsOverloadCompliant === false
        ? styles.meterBarDanger
        : (result.epsSurgeRatio ?? 0) > 1
          ? styles.meterBarWarn
          : ""
      : (result.faultLoadRatePct ?? 0) > 85
        ? styles.meterBarWarn
        : "";

  const copyText = useMemo(() => {
    if (!result.valid) return "";
    return [
      `${systemType.toUpperCase()} 容量选型与冗余校核（${topology === "single" ? "单机" : topology === "n-plus-1" ? `${result.activeUnits}+1 并联` : "2N 双总线"}）`,
      `负载有功：${activeLoadRaw} kW · 输出 cosφ=${outputPfRaw} · 裕度上限=${loadMarginRaw}%`,
      `所需总视在功率：${formatEngineeringNumber(result.requiredTotalKva ?? Number.NaN, 1)} kVA · 建议配置：${result.totalUnits} × ${result.recommendedUnitKva ?? "超单机上限"} kVA`,
      `蓄电池直流侧功率基准 P_bat：${formatEngineeringNumber(result.dcBusPowerKw ?? Number.NaN, 1)} kW（满载额定 ${formatEngineeringNumber(result.ratedDcBusPowerKw ?? Number.NaN, 1)} kW）`,
      systemType === "eps"
        ? `EPS 电机启动冲击峰值：${formatEngineeringNumber(result.epsStartingPeakKw ?? Number.NaN, 1)} kW（${result.epsOverloadCompliant ? "在允许过载裕度内" : "超出过载限值"}）`
        : `N-1/单母线故障负载率：${formatEngineeringNumber(result.faultLoadRatePct ?? Number.NaN, 1)}%`,
      "工程估算提示：本结果仅为工程估算参考，不替代正式设计计算书及审图结论。",
    ].join("\n");
  }, [result, systemType, topology, activeLoadRaw, outputPfRaw, loadMarginRaw]);

  return (
    <EngineeringWorkspace domain="electrical">
      <PresetBar
        activeId={activePresetId}
        label="典型 UPS/EPS 供电架构工况预设（点击一键填入）"
        onSelect={handlePreset}
        presets={UPS_EPS_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>电源类型、架构与负载边界</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>应急电源类型</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${systemType === "ups" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setSystemType("ups");
                  }}
                  type="button"
                >
                  UPS 不间断电源
                </button>
                <button
                  className={`${styles.segButton} ${systemType === "eps" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setSystemType("eps");
                  }}
                  type="button"
                >
                  EPS 应急电源
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>冗余拓扑架构</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "single", label: "单机 (1N)" },
                    { id: "n-plus-1", label: "N+1 并联" },
                    { id: "dual-bus", label: "2N 双总线" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${topology === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setTopology(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="ups-pl">计算有功负载 PL (kW)</ToolLabel>
              <input
                className="tool-input"
                id="ups-pl"
                inputMode="decimal"
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setActiveLoadRaw(e.target.value);
                }}
                step="5"
                type="number"
                value={activeLoadRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="ups-pf">输出功率因数 cosφ（高频机 0.9–1.0 / 工频及 EPS 0.8）</ToolLabel>
              <input
                className="tool-input"
                id="ups-pf"
                inputMode="decimal"
                max={1}
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setOutputPfRaw(e.target.value);
                }}
                step="0.05"
                type="number"
                value={outputPfRaw}
              />
              <div className={styles.quickChipsRow}>
                {[0.8, 0.9, 1.0].map((pf) => (
                  <button
                    className={`${styles.quickChip} ${Number(outputPfRaw) === pf ? styles.quickChipActive : ""}`}
                    key={pf}
                    onClick={() => {
                      setActivePresetId(null);
                      setOutputPfRaw(pf.toFixed(1));
                    }}
                    type="button"
                  >
                    {pf.toFixed(1)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="ups-margin">允许负载率裕度上限 K_load (%)</ToolLabel>
              <input
                className="tool-input"
                id="ups-margin"
                inputMode="decimal"
                max={100}
                min={20}
                onChange={(e) => {
                  setActivePresetId(null);
                  setLoadMarginRaw(e.target.value);
                }}
                step="5"
                type="number"
                value={loadMarginRaw}
              />
              <div className={styles.quickChipsRow}>
                {[70, 75, 80].map((m) => (
                  <button
                    className={`${styles.quickChip} ${Number(loadMarginRaw) === m ? styles.quickChipActive : ""}`}
                    key={m}
                    onClick={() => {
                      setActivePresetId(null);
                      setLoadMarginRaw(String(m));
                    }}
                    type="button"
                  >
                    {m}%
                  </button>
                ))}
              </div>
            </div>

            {topology === "n-plus-1" && (
              <div>
                <ToolLabel htmlFor="ups-n">主用台数 N（总台数 N+1）</ToolLabel>
                <input
                  className="tool-input"
                  id="ups-n"
                  inputMode="numeric"
                  max={16}
                  min={1}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setNUnitsRaw(e.target.value);
                  }}
                  step="1"
                  type="number"
                  value={nUnitsRaw}
                />
              </div>
            )}

            <div>
              <ToolLabel htmlFor="ups-eff">逆变器效率 η_inv（0.50–1.00）</ToolLabel>
              <input
                className="tool-input"
                id="ups-eff"
                inputMode="decimal"
                max={1}
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setInvEffRaw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={invEffRaw}
              />
            </div>

            {systemType === "eps" && (
              <>
                <div>
                  <ToolLabel htmlFor="eps-motor-pn">EPS 最大单台电机功率 Pn (kW)</ToolLabel>
                  <input
                    className="tool-input"
                    id="eps-motor-pn"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setEpsMotorKwRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={epsMotorKwRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="eps-mult">电机启动冲击倍率（全压 / 降压 / 变频）</ToolLabel>
                  <input
                    className="tool-input"
                    id="eps-mult"
                    inputMode="decimal"
                    max={12}
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setEpsMultRaw(e.target.value);
                    }}
                    step="0.1"
                    type="number"
                    value={epsMultRaw}
                  />
                  <div className={styles.quickChipsRow}>
                    {[
                      { label: "变频 1.2×", value: "1.2" },
                      { label: "软起 1.8×", value: "1.8" },
                      { label: "Y-Δ 2.5×", value: "2.5" },
                      { label: "全压 6.0×", value: "6" },
                    ].map((chip) => (
                      <button
                        className={`${styles.quickChip} ${Number(epsMultRaw) === Number(chip.value) ? styles.quickChipActive : ""}`}
                        key={chip.label}
                        onClick={() => {
                          setActivePresetId(null);
                          setEpsMultRaw(chip.value);
                        }}
                        type="button"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <ToolLabel htmlFor="eps-overload">EPS 逆变器允许过载倍数</ToolLabel>
                  <input
                    className="tool-input"
                    id="eps-overload"
                    inputMode="decimal"
                    max={3}
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setEpsOverloadRaw(e.target.value);
                    }}
                    step="0.1"
                    type="number"
                    value={epsOverloadRaw}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <div className="tool-panel">
          <h3>选型容量、直流侧功率与冗余对比</h3>
          <ResultMetricCard
            badge={
              result.totalInstalledKva !== null
                ? `${result.totalUnits} × ${result.recommendedUnitKva} kVA`
                : "超单机常规档位"
            }
            label={`${systemType.toUpperCase()} 单机标称推荐容量`}
            subMetrics={[
              {
                label: "总装机容量",
                value:
                  result.totalInstalledKva !== null
                    ? `${formatEngineeringNumber(result.totalInstalledKva, 0)} kVA`
                    : "—",
              },
              {
                label: topology === "single" ? "常态负载率" : "单套失效负载率",
                value: `${formatEngineeringNumber(result.faultLoadRatePct ?? Number.NaN, 1)}%`,
              },
              {
                label: "直流侧功率 P_bat",
                value: `${formatEngineeringNumber(result.dcBusPowerKw ?? Number.NaN, 1)} kW`,
              },
            ]}
            value={
              result.recommendedUnitKva !== null
                ? `${result.recommendedUnitKva} kVA`
                : `${formatEngineeringNumber(result.perUnitMinKva ?? Number.NaN, 1)} kVA`
            }
          />

          <div className={styles.meterWrap}>
            <div className={styles.meterHeader}>
              <span>
                {systemType === "eps"
                  ? `EPS 电机启动冲击相对过载上限（允许 ${epsOverloadRaw}×）`
                  : "故障/单机运行负载率（建议 ≤ 80%）"}
              </span>
              <strong>
                {systemType === "eps" && result.epsSurgeRatio !== null
                  ? `${formatEngineeringNumber(result.epsSurgeRatio, 2)}× 额定有功`
                  : `${formatEngineeringNumber(result.faultLoadRatePct ?? Number.NaN, 1)}%`}
              </strong>
            </div>
            <div className={styles.meterTrack}>
              <div
                className={`${styles.meterBar} ${meterToneClass}`}
                style={{ width: `${meterRatioPct}%` }}
              />
            </div>
            <div className={styles.meterLegend}>
              <span>{systemType === "eps" ? "0×" : "0%"}</span>
              <span>{systemType === "eps" ? "1.0× 额定" : "50%"}</span>
              <span>{systemType === "eps" ? `${epsOverloadRaw}× 上限` : "100%"}</span>
            </div>
          </div>

          {result.topologyComparison.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>拓扑架构</th>
                    <th>配置</th>
                    <th>单机 kVA</th>
                    <th>总装机 kVA</th>
                    <th>常态负载率</th>
                    <th>故障负载率</th>
                  </tr>
                </thead>
                <tbody>
                  {result.topologyComparison.map((row) => (
                    <tr
                      className={row.topology === topology ? styles.dataRowActive : ""}
                      key={row.topology}
                    >
                      <td>{row.label}</td>
                      <td>{row.unitConfig}</td>
                      <td>{row.perUnitKva ?? "超限"}</td>
                      <td>{row.totalInstalledKva ?? "—"}</td>
                      <td>{formatEngineeringNumber(row.normalLoadRatePct ?? Number.NaN, 1)}%</td>
                      <td>{formatEngineeringNumber(row.singleFaultLoadRatePct ?? Number.NaN, 1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/battery-backup-sizing", label: "蓄电池组容量与后备时间" },
                { href: "/tools/power-load-classification", label: "负荷分级与电源配置" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "UPS/EPS 最低总视在容量：S_req = PL / (cosφ · K_load)；N+1 架构按 N 台承担全部负荷校核，2N 双总线每路按 100% 负荷校核",
          "蓄电池直流侧功率基准：P_bat = PL / η_inv（满载校核按 S_active · cosφ / η_inv）；EPS 冲击峰值 P_peak = (PL - Pn) + Pn · K_start",
        ]}
        references={[
          {
            code: "DL/T 5044-2014 / GB 51348-2019",
            clause: "应急电源与 UPS/EPS 配置",
            note: "N+1 并联冗余按 N 台承载全载校核；消防水泵/风机接入 EPS 时须校核启动冲击电流是否落在逆变器短时过载曲线内，防止过流切旁路。",
          },
          {
            code: "GB 50052-2009",
            clause: "第 3.0.4 条",
            note: "特级负荷及需要毫秒级不间断供电的工艺负荷应设置 UPS/EPS 等应急电源，并与正常/备用电源保持电气隔离。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}

// ============================================================================
// 2. 蓄电池组容量与后备时间估算（battery-backup-sizing）
// ============================================================================

export function BatteryBackupSizingTool() {
  const initial = BATTERY_BACKUP_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(
    BATTERY_BACKUP_PRESETS[0].id,
  );
  const [loadPowerRaw, setLoadPowerRaw] = useState(String(initial.loadPowerKw));
  const [dcVoltageRaw, setDcVoltageRaw] = useState(String(initial.dcVoltageV));
  const [invEffRaw, setInvEffRaw] = useState(String(initial.inverterEfficiency));
  const [backupHoursRaw, setBackupHoursRaw] = useState(String(initial.backupHours));
  const [cellVoltage, setCellVoltage] = useState<BatteryCellVoltage>(initial.cellNominalVoltage);
  const [dischargeRate, setDischargeRate] = useState<BatteryDischargeRate>(initial.dischargeRate);
  const [ambientTempRaw, setAmbientTempRaw] = useState(String(initial.ambientTempC));
  const [agingFactorRaw, setAgingFactorRaw] = useState(String(initial.agingFactor));
  const [dischargeFactorRaw, setDischargeFactorRaw] = useState(
    String(initial.dischargeCapacityFactor),
  );
  const [parallelRaw, setParallelRaw] = useState(String(initial.parallelStrings));

  const parsedInput = useMemo<BatteryBackupSizingInput>(
    () => ({
      loadPowerKw: parseField(loadPowerRaw),
      dcVoltageV: parseField(dcVoltageRaw),
      inverterEfficiency: parseField(invEffRaw),
      backupHours: parseField(backupHoursRaw),
      cellNominalVoltage: cellVoltage,
      dischargeRate,
      ambientTempC: parseField(ambientTempRaw),
      agingFactor: parseField(agingFactorRaw),
      dischargeCapacityFactor: parseField(dischargeFactorRaw),
      parallelStrings: parseField(parallelRaw),
    }),
    [
      loadPowerRaw,
      dcVoltageRaw,
      invEffRaw,
      backupHoursRaw,
      cellVoltage,
      dischargeRate,
      ambientTempRaw,
      agingFactorRaw,
      dischargeFactorRaw,
      parallelRaw,
    ],
  );

  const result = useMemo(() => solveBatteryBackupSizing(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<BatteryBackupSizingInput>) => {
    setActivePresetId(preset.id);
    setLoadPowerRaw(String(preset.data.loadPowerKw));
    setDcVoltageRaw(String(preset.data.dcVoltageV));
    setInvEffRaw(String(preset.data.inverterEfficiency));
    setBackupHoursRaw(String(preset.data.backupHours));
    setCellVoltage(preset.data.cellNominalVoltage);
    setDischargeRate(preset.data.dischargeRate);
    setAmbientTempRaw(String(preset.data.ambientTempC));
    setAgingFactorRaw(String(preset.data.agingFactor));
    setDischargeFactorRaw(String(preset.data.dischargeCapacityFactor));
    setParallelRaw(String(preset.data.parallelStrings));
  };

  const copyText = useMemo(() => {
    if (!result.valid) return "";
    return [
      `蓄电池组容量与后备时间估算（${loadPowerRaw} kW · ${dcVoltageRaw} V DC · 后备 ${backupHoursRaw} h）`,
      `直流放电电流 Idc：${formatEngineeringNumber(result.dcCurrentA ?? Number.NaN, 1)} A · 温度修正 Kt：${formatEngineeringNumber(result.effectiveTempFactorKt ?? Number.NaN, 3)}（${dischargeRate} @ ${ambientTempRaw}°C）· 老化系数：${agingFactorRaw}`,
      `所需总标称容量：${formatEngineeringNumber(result.requiredAh ?? Number.NaN, 1)} Ah`,
      `建议串并联：${result.parallelStrings} 组 × ${result.seriesCount} 节(${cellVoltage}V) × ${result.recommendedPerStringAh ?? "需增组/改2V"} Ah（共 ${result.totalBatteryCount} 只）`,
      `单节参考恒功率：${formatEngineeringNumber(result.estimatedPowerPerCellW ?? Number.NaN, 1)} W/节`,
      result.curveProhibitionNotice,
    ].join("\n");
  }, [
    result,
    loadPowerRaw,
    dcVoltageRaw,
    backupHoursRaw,
    dischargeRate,
    ambientTempRaw,
    agingFactorRaw,
    cellVoltage,
  ]);

  return (
    <EngineeringWorkspace domain="electrical">
      <PresetBar
        activeId={activePresetId}
        label="典型 UPS/EPS 蓄电池后备工况预设（点击一键填入）"
        onSelect={handlePreset}
        presets={BATTERY_BACKUP_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>直流负荷、放电制式与环境/老化系数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel htmlFor="bat-pl">逆变器负载有功功率 PL (kW)</ToolLabel>
              <input
                className="tool-input"
                id="bat-pl"
                inputMode="decimal"
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setLoadPowerRaw(e.target.value);
                }}
                step="5"
                type="number"
                value={loadPowerRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="bat-vdc">直流母线标称电压 V_bat (V)</ToolLabel>
              <input
                className="tool-input"
                id="bat-vdc"
                inputMode="numeric"
                min={24}
                onChange={(e) => {
                  setActivePresetId(null);
                  setDcVoltageRaw(e.target.value);
                }}
                step="12"
                type="number"
                value={dcVoltageRaw}
              />
              <div className={styles.quickChipsRow}>
                {[192, 240, 384, 480].map((v) => (
                  <button
                    className={`${styles.quickChip} ${Number(dcVoltageRaw) === v ? styles.quickChipActive : ""}`}
                    key={v}
                    onClick={() => {
                      setActivePresetId(null);
                      setDcVoltageRaw(String(v));
                    }}
                    type="button"
                  >
                    {v} V
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="bat-time">要求后备时间 T (h)</ToolLabel>
              <input
                className="tool-input"
                id="bat-time"
                inputMode="decimal"
                max={24}
                min={0.05}
                onChange={(e) => {
                  setActivePresetId(null);
                  setBackupHoursRaw(e.target.value);
                }}
                step="0.25"
                type="number"
                value={backupHoursRaw}
              />
              <div className={styles.quickChipsRow}>
                {[
                  { label: "15 min", h: "0.25", kdis: "0.5" },
                  { label: "30 min", h: "0.5", kdis: "0.6" },
                  { label: "1 h", h: "1", kdis: "0.75" },
                  { label: "1.5 h", h: "1.5", kdis: "0.8" },
                  { label: "3 h", h: "3", kdis: "0.9" },
                ].map((chip) => (
                  <button
                    className={`${styles.quickChip} ${Number(backupHoursRaw) === Number(chip.h) ? styles.quickChipActive : ""}`}
                    key={chip.label}
                    onClick={() => {
                      setActivePresetId(null);
                      setBackupHoursRaw(chip.h);
                      setDischargeFactorRaw(chip.kdis);
                    }}
                    type="button"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>蓄电池单体标称电压</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${cellVoltage === 12 ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setCellVoltage(12);
                  }}
                  type="button"
                >
                  12 V 整块
                </button>
                <button
                  className={`${styles.segButton} ${cellVoltage === 2 ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setCellVoltage(2);
                  }}
                  type="button"
                >
                  2 V 单体
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>温度修正放电率（25°C 基准）</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "C10", label: "C10 (0.006/°C)" },
                    { id: "C3", label: "C3 (0.008/°C)" },
                    { id: "C1", label: "C1 (0.01/°C)" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${dischargeRate === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setDischargeRate(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="bat-temp">电池室最低环境温度 (°C)</ToolLabel>
              <input
                className="tool-input"
                id="bat-temp"
                inputMode="decimal"
                max={50}
                min={-20}
                onChange={(e) => {
                  setActivePresetId(null);
                  setAmbientTempRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={ambientTempRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="bat-kage">老化/可靠储备系数 K_age（1.10–1.25）</ToolLabel>
              <input
                className="tool-input"
                id="bat-kage"
                inputMode="decimal"
                max={1.25}
                min={1.1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setAgingFactorRaw(e.target.value);
                }}
                step="0.05"
                type="number"
                value={agingFactorRaw}
              />
              <div className={styles.quickChipsRow}>
                {[1.1, 1.15, 1.2, 1.25].map((k) => (
                  <button
                    className={`${styles.quickChip} ${Number(agingFactorRaw) === k ? styles.quickChipActive : ""}`}
                    key={k}
                    onClick={() => {
                      setActivePresetId(null);
                      setAgingFactorRaw(k.toFixed(2));
                    }}
                    type="button"
                  >
                    {k.toFixed(2)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="bat-kdis">放电容量利用系数 K_dis（0–1.0）</ToolLabel>
              <input
                className="tool-input"
                id="bat-kdis"
                inputMode="decimal"
                max={1}
                min={0.1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setDischargeFactorRaw(e.target.value);
                }}
                step="0.05"
                type="number"
                value={dischargeFactorRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="bat-eff">逆变效率 η_inv（0.50–1.00）</ToolLabel>
              <input
                className="tool-input"
                id="bat-eff"
                inputMode="decimal"
                max={1}
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setInvEffRaw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={invEffRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="bat-strings">并联电池组数（1–8 组）</ToolLabel>
              <input
                className="tool-input"
                id="bat-strings"
                inputMode="numeric"
                max={8}
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setParallelRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={parallelRaw}
              />
            </div>
          </div>
        </div>

        <div className="tool-panel">
          <h3>经验安时法估算结果与串并联配置</h3>
          <ResultMetricCard
            badge={
              result.recommendedPerStringAh !== null
                ? `${result.parallelStrings} 组 × ${result.seriesCount} 只 × ${result.recommendedPerStringAh} Ah`
                : "超单支常规上限"
            }
            label="双修正后所需总标称容量 C"
            subMetrics={[
              {
                label: "直流放电电流 Idc",
                value: `${formatEngineeringNumber(result.dcCurrentA ?? Number.NaN, 1)} A`,
              },
              {
                label: "有效温度修正 Kt",
                value: formatEngineeringNumber(result.effectiveTempFactorKt ?? Number.NaN, 3),
              },
              {
                label: "单只参考功率 W_cell",
                value: `${formatEngineeringNumber(result.estimatedPowerPerCellW ?? Number.NaN, 1)} W`,
              },
            ]}
            value={`${formatEngineeringNumber(result.requiredAh ?? Number.NaN, 1)} Ah`}
          />

          <div className={styles.noteBanner}>
            <div>
              <strong>厂家放电表边界（严禁曲线插值）：</strong>
              {result.curveProhibitionNotice}
            </div>
            <div>
              <strong>DL/T 5044-2014 适用边界：</strong>
              {result.dlt5044BoundaryNote}
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>参数项</th>
                  <th>计算值 / 口径</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>每组串联只数 × 并联组数</td>
                  <td>
                    {result.seriesCount ?? "—"} 只({cellVoltage}V) × {result.parallelStrings} 组 = 共{" "}
                    {result.totalBatteryCount ?? "—"} 只
                  </td>
                </tr>
                <tr>
                  <td>推荐标称配置总容量</td>
                  <td>
                    {result.totalRecommendedAh !== null
                      ? `${result.totalRecommendedAh} Ah（单组 ${result.recommendedPerStringAh} Ah）`
                      : "需增加并联组数或改选 2V 单体"}
                  </td>
                </tr>
                <tr>
                  <td>温度修正系数 Kt（25°C 基准）</td>
                  <td>
                    {formatEngineeringNumber(result.effectiveTempFactorKt ?? Number.NaN, 3)}（K=
                    {result.tempCoeffPerC}/°C，理论{" "}
                    {formatEngineeringNumber(result.rawTempFactorKt ?? Number.NaN, 3)}）
                  </td>
                </tr>
                <tr>
                  <td>建议终止电压 V_end 参考</td>
                  <td>{result.recommendedEndVoltageNote}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer
            domain="electrical"
            extraNote="严禁对品牌蓄电池恒功率曲线作通用插值；最终块数与型号须以厂家对应 V_end 恒功率放电表为准。"
          />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/ups-eps-sizing", label: "UPS/EPS 容量选型与冗余" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "经验安时法与温度/老化双修正：C = [(PL × 1000 × T) / (V_bat × η_inv × K_dis × Kt)] × K_age",
          "25°C 温度修正系数：Kt = 1 + K × (t - 25)（10h 率 C10 取 0.006/°C，3h 率 C3 取 0.008/°C，1h 率 C1 取 0.01/°C；t > 25°C 时工程按 1.000 封顶不减容），老化系数 K_age 取 1.10–1.25",
          "恒功率查表参考基准：W_cell = (PL × 1000) / (η_inv × N_cell)，最终块数与型号须以厂家对应 V_end 恒功率放电表为准",
        ]}
        references={[
          {
            code: "DL/T 5044-2014",
            clause: "电力工程直流电源系统设计技术规程（适用边界说明）",
            note: "变电站/配电所直流屏多阶梯事故冲击负荷须采用 DL/T 5044-2014 阶梯容量换算系数法核算；本工具仅用于 UPS/EPS 单时段后备时间估算。",
          },
          {
            code: "UPS/EPS 工程选型准则",
            clause: "恒功率放电与寿命终止判据",
            note: "按容量衰减至额定 80% 报废计取 1.10–1.25 老化储备；严禁虚构或跨品牌插值恒功率放电曲线。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}

// ============================================================================
// 3. 柴油发电机容量与启动压降校核（diesel-generator-sizing）
// ============================================================================

export function DieselGeneratorSizingTool() {
  const initial = DIESEL_GENERATOR_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(
    DIESEL_GENERATOR_PRESETS[0].id,
  );
  const [steadyKwRaw, setSteadyKwRaw] = useState(String(initial.steadyActiveKw));
  const [steadyPfRaw, setSteadyPfRaw] = useState(String(initial.steadyPowerFactor));
  const [steadyLimitRaw, setSteadyLimitRaw] = useState(String(initial.steadyLoadLimitPct));
  const [deratingMode, setDeratingMode] = useState<GeneratorDeratingMode>(initial.deratingMode);
  const [altitudeRaw, setAltitudeRaw] = useState(String(initial.altitudeM));
  const [tempRaw, setTempRaw] = useState(String(initial.ambientTempC));
  const [customDeratingRaw, setCustomDeratingRaw] = useState(String(initial.customDeratingFactor));
  const [capacityMode, setCapacityMode] = useState<GeneratorCapacityMode>(
    initial.generatorCapacityMode,
  );
  const [selectedKvaRaw, setSelectedKvaRaw] = useState(String(initial.selectedGeneratorKva));
  const [maxMotorKwRaw, setMaxMotorKwRaw] = useState(String(initial.maxMotorKw));
  const [startMultRaw, setStartMultRaw] = useState(String(initial.startingMultiplierK));
  const [startingMethod, setStartingMethod] = useState<MotorStartingMethod>(initial.startingMethod);
  const [hasElevator, setHasElevator] = useState<boolean>(initial.hasElevator);
  const [xdPrimeRaw, setXdPrimeRaw] = useState(String(initial.transientReactanceXdPrime));

  const parsedInput = useMemo<DieselGeneratorInput>(
    () => ({
      steadyActiveKw: parseField(steadyKwRaw),
      steadyPowerFactor: parseField(steadyPfRaw),
      steadyLoadLimitPct: parseField(steadyLimitRaw),
      deratingMode,
      altitudeM: parseField(altitudeRaw),
      ambientTempC: parseField(tempRaw),
      customDeratingFactor: parseField(customDeratingRaw),
      generatorCapacityMode: capacityMode,
      selectedGeneratorKva: parseField(selectedKvaRaw),
      maxMotorKw: parseField(maxMotorKwRaw),
      startingMultiplierK: parseField(startMultRaw),
      startingMethod,
      hasElevator,
      transientReactanceXdPrime: parseField(xdPrimeRaw),
    }),
    [
      steadyKwRaw,
      steadyPfRaw,
      steadyLimitRaw,
      deratingMode,
      altitudeRaw,
      tempRaw,
      customDeratingRaw,
      capacityMode,
      selectedKvaRaw,
      maxMotorKwRaw,
      startMultRaw,
      startingMethod,
      hasElevator,
      xdPrimeRaw,
    ],
  );

  const result = useMemo(() => solveDieselGeneratorSizing(parsedInput), [parsedInput]);

  const handlePreset = (preset: PresetItem<DieselGeneratorInput>) => {
    setActivePresetId(preset.id);
    setSteadyKwRaw(String(preset.data.steadyActiveKw));
    setSteadyPfRaw(String(preset.data.steadyPowerFactor));
    setSteadyLimitRaw(String(preset.data.steadyLoadLimitPct));
    setDeratingMode(preset.data.deratingMode);
    setAltitudeRaw(String(preset.data.altitudeM));
    setTempRaw(String(preset.data.ambientTempC));
    setCustomDeratingRaw(String(preset.data.customDeratingFactor));
    setCapacityMode(preset.data.generatorCapacityMode);
    setSelectedKvaRaw(String(preset.data.selectedGeneratorKva));
    setMaxMotorKwRaw(String(preset.data.maxMotorKw));
    setStartMultRaw(String(preset.data.startingMultiplierK));
    setStartingMethod(preset.data.startingMethod);
    setHasElevator(preset.data.hasElevator);
    setXdPrimeRaw(String(preset.data.transientReactanceXdPrime));
  };

  const dropMeterWidthPct = Math.min(100, Math.max(0, ((result.transientDropPct ?? 0) / 35) * 100));
  const dropMeterToneClass =
    result.voltageDropCompliant === false
      ? styles.meterBarDanger
      : (result.transientDropPct ?? 0) > result.allowedDropLimitPct - 2
        ? styles.meterBarWarn
        : "";

  const copyText = useMemo(() => {
    if (!result.valid) return "";
    return [
      `柴油发电机容量与启动压降校核（${hasElevator ? "含电梯负荷 ≤20%" : "无电梯负荷 ≤25%"}）`,
      `稳态计算负荷：${steadyKwRaw} kW（cosφ=${steadyPfRaw}）→ 降容系数 ${formatEngineeringNumber(result.envDeratingFactor ?? Number.NaN, 3)}，稳态所需 ≥ ${formatEngineeringNumber(result.steadyRequiredKva ?? Number.NaN, 1)} kVA`,
      `校核机组容量：${result.evaluatedGeneratorKva} kVA（降容后有效 ${formatEngineeringNumber(result.deratedGeneratorKva ?? Number.NaN, 1)} kVA，稳态负载率 ${formatEngineeringNumber(result.steadyLoadRatePct ?? Number.NaN, 1)}%）`,
      `最大电机 ${maxMotorKwRaw} kW（K=${startMultRaw}，C=${result.startingMethodFactorC}，Xd'=${xdPrimeRaw}）：SC3 = ${formatEngineeringNumber(result.sc3RequiredKva ?? Number.NaN, 1)} kVA，母线瞬态压降 Δu = ${formatEngineeringNumber(result.transientDropPct ?? Number.NaN, 1)}%（${result.voltageDropCompliant ? "满足规范限值" : "超红线"}）`,
      result.recommendedReducedStartingNote,
      "工程估算提示：依据 GB 51348-2019 第 6.1.3 条估算，不替代正式设计计算书及审图结论。",
    ].join("\n");
  }, [result, hasElevator, steadyKwRaw, steadyPfRaw, maxMotorKwRaw, startMultRaw, xdPrimeRaw]);

  return (
    <EngineeringWorkspace domain="electrical">
      <TierBComplianceBanner domain="electrical">
        依据 <code>GB 51348-2019</code> 第 6.1.3 条与 <code>GB 55024-2022</code>：全电压启动最大笼型电机时，含电梯负荷母线瞬态压降{" "}
        <code>Δu ≤ 20%</code>（电压 ≥ 80%），无电梯负荷 <code>Δu ≤ 25%</code>（电压 ≥ 75%）；消防与非消防共用柴发须分设消防专用回路且火灾时切除非消防负荷。
      </TierBComplianceBanner>

      <PresetBar
        activeId={activePresetId}
        label="典型柴油发电机稳态降容与启动压降工况预设（点击一键填入）"
        onSelect={handlePreset}
        presets={DIESEL_GENERATOR_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>稳态负荷、环境降容与电机启动参数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel htmlFor="dg-steady-kw">稳态计算有功负荷 P_steady (kW)</ToolLabel>
              <input
                className="tool-input"
                id="dg-steady-kw"
                inputMode="decimal"
                min={5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setSteadyKwRaw(e.target.value);
                }}
                step="10"
                type="number"
                value={steadyKwRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="dg-pf">综合负荷功率因数 cosφ</ToolLabel>
              <input
                className="tool-input"
                id="dg-pf"
                inputMode="decimal"
                max={1}
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setSteadyPfRaw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={steadyPfRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="dg-limit">稳态负载率控制上限 (%)</ToolLabel>
              <input
                className="tool-input"
                id="dg-limit"
                inputMode="decimal"
                max={100}
                min={40}
                onChange={(e) => {
                  setActivePresetId(null);
                  setSteadyLimitRaw(e.target.value);
                }}
                step="5"
                type="number"
                value={steadyLimitRaw}
              />
            </div>

            <div>
              <ToolLabel>环境功率降容口径</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${deratingMode === "standard-env" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setDeratingMode("standard-env");
                  }}
                  type="button"
                >
                  按海拔/进气温度估算
                </button>
                <button
                  className={`${styles.segButton} ${deratingMode === "custom" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setDeratingMode("custom");
                  }}
                  type="button"
                >
                  自定义降容系数
                </button>
              </div>
            </div>

            {deratingMode === "standard-env" ? (
              <>
                <div>
                  <ToolLabel htmlFor="dg-alt">安装海拔高度 (m)</ToolLabel>
                  <input
                    className="tool-input"
                    id="dg-alt"
                    inputMode="numeric"
                    max={5000}
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setAltitudeRaw(e.target.value);
                    }}
                    step="100"
                    type="number"
                    value={altitudeRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="dg-temp">机房环境温度 (°C)</ToolLabel>
                  <input
                    className="tool-input"
                    id="dg-temp"
                    inputMode="decimal"
                    max={60}
                    min={-20}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setTempRaw(e.target.value);
                    }}
                    step="1"
                    type="number"
                    value={tempRaw}
                  />
                </div>
              </>
            ) : (
              <div>
                <ToolLabel htmlFor="dg-custom-derate">自定义环境降容系数（0.30–1.00）</ToolLabel>
                <input
                  className="tool-input"
                  id="dg-custom-derate"
                  inputMode="decimal"
                  max={1}
                  min={0.3}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setCustomDeratingRaw(e.target.value);
                  }}
                  step="0.02"
                  type="number"
                  value={customDeratingRaw}
                />
              </div>
            )}

            <div>
              <ToolLabel>机组容量校核方式</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${capacityMode === "auto-steady" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setCapacityMode("auto-steady");
                  }}
                  type="button"
                >
                  按稳态自动推荐
                </button>
                <button
                  className={`${styles.segButton} ${capacityMode === "custom" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setCapacityMode("custom");
                  }}
                  type="button"
                >
                  指定候选容量
                </button>
              </div>
            </div>

            {capacityMode === "custom" && (
              <div>
                <ToolLabel htmlFor="dg-cap">候选柴油发电机额定容量 (kVA)</ToolLabel>
                <input
                  className="tool-input"
                  id="dg-cap"
                  inputMode="numeric"
                  min={50}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setSelectedKvaRaw(e.target.value);
                  }}
                  step="25"
                  type="number"
                  value={selectedKvaRaw}
                />
                <div className={styles.quickChipsRow}>
                  {STANDARD_DIESEL_GENERATOR_CAPACITIES_KVA.filter(
                    (c) => c >= 200 && c <= 1250,
                  ).map((cap) => (
                    <button
                      className={`${styles.quickChip} ${Number(selectedKvaRaw) === cap ? styles.quickChipActive : ""}`}
                      key={cap}
                      onClick={() => {
                        setActivePresetId(null);
                        setSelectedKvaRaw(String(cap));
                      }}
                      type="button"
                    >
                      {cap}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <ToolLabel htmlFor="dg-pn">最大单台启动电机功率 Pn (kW)</ToolLabel>
              <input
                className="tool-input"
                id="dg-pn"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setMaxMotorKwRaw(e.target.value);
                }}
                step="5"
                type="number"
                value={maxMotorKwRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="dg-k">电动机全压启动电流倍数 K（常规 5–7）</ToolLabel>
              <input
                className="tool-input"
                id="dg-k"
                inputMode="decimal"
                max={12}
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setStartMultRaw(e.target.value);
                }}
                step="0.5"
                type="number"
                value={startMultRaw}
              />
            </div>

            <div>
              <ToolLabel>电动机启动方式与系数 C（GB 51348）</ToolLabel>
              <div className={styles.segmentedRow}>
                {MOTOR_STARTING_METHOD_TABLE.map((item) => (
                  <button
                    className={`${styles.segButton} ${startingMethod === item.method ? styles.segButtonActive : ""}`}
                    key={item.method}
                    onClick={() => {
                      setActivePresetId(null);
                      setStartingMethod(item.method);
                    }}
                    type="button"
                  >
                    {item.method === "dol"
                      ? "全压 (1.0)"
                      : item.method === "y-delta"
                        ? "Y-Δ (0.33)"
                        : item.method === "autotransformer-50"
                          ? "自耦 50% (0.25)"
                          : item.method === "autotransformer-65"
                            ? "自耦 65% (0.42)"
                            : "自耦 80% (0.64)"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>母线压降限值场景（GB 51348 §6.1.3）</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${hasElevator ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setHasElevator(true);
                  }}
                  type="button"
                >
                  含电梯负荷（Δu ≤ 20%）
                </button>
                <button
                  className={`${styles.segButton} ${!hasElevator ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setHasElevator(false);
                  }}
                  type="button"
                >
                  无电梯负荷（Δu ≤ 25%）
                </button>
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="dg-xd">发电机暂态电抗 Xd&apos;（默认 0.25）</ToolLabel>
              <input
                className="tool-input"
                id="dg-xd"
                inputMode="decimal"
                max={0.6}
                min={0.05}
                onChange={(e) => {
                  setActivePresetId(null);
                  setXdPrimeRaw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={xdPrimeRaw}
              />
            </div>
          </div>
        </div>

        <div className="tool-panel">
          <h3>柴发容量匹配与瞬态启动压降校核</h3>
          <ResultMetricCard
            badge={
              result.voltageDropCompliant === null
                ? "参数待完善"
                : result.voltageDropCompliant
                  ? `合规 ≤ ${result.allowedDropLimitPct}%`
                  : `超 ${result.allowedDropLimitPct}% 红线`
            }
            label={`母线瞬态启动压降 Δu%（${hasElevator ? "有电梯限值 20%" : "无电梯限值 25%"}）`}
            subMetrics={[
              {
                label: "校核机组容量",
                value: `${formatEngineeringNumber(result.evaluatedGeneratorKva ?? Number.NaN, 0)} kVA`,
              },
              {
                label: "压降反算 SC3",
                value: `${formatEngineeringNumber(result.sc3RequiredKva ?? Number.NaN, 1)} kVA`,
              },
              {
                label: "降容稳态负载率",
                value: `${formatEngineeringNumber(result.steadyLoadRatePct ?? Number.NaN, 1)}%`,
              },
            ]}
            value={`${formatEngineeringNumber(result.transientDropPct ?? Number.NaN, 1)}%`}
          />

          <div className={styles.meterWrap}>
            <div className={styles.meterHeader}>
              <span>
                瞬态母线压降位置（强条红线 {result.allowedDropLimitPct}%）
              </span>
              <strong>{formatEngineeringNumber(result.transientDropPct ?? Number.NaN, 1)}%</strong>
            </div>
            <div className={styles.meterTrack}>
              <div
                className={`${styles.meterBar} ${dropMeterToneClass}`}
                style={{ width: `${dropMeterWidthPct}%` }}
              />
            </div>
            <div className={styles.meterLegend}>
              <span>0%</span>
              <span>{hasElevator ? "20% 电梯红线" : "25% 常规红线"}</span>
              <span>35%+</span>
            </div>
          </div>

          <div className={styles.noteBanner}>{result.recommendedReducedStartingNote}</div>

          {result.startingMethodComparison.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>启动方式</th>
                    <th>系数 C</th>
                    <th>反算 SC3 (kVA)</th>
                    <th>瞬态压降 Δu%</th>
                    <th>红线判定</th>
                  </tr>
                </thead>
                <tbody>
                  {result.startingMethodComparison.map((row) => (
                    <tr
                      className={row.method === startingMethod ? styles.dataRowActive : ""}
                      key={row.method}
                    >
                      <td>{row.label}</td>
                      <td>{row.factorC.toFixed(2)}</td>
                      <td>{formatEngineeringNumber(row.sc3RequiredKva, 1)}</td>
                      <td>{formatEngineeringNumber(row.transientDropPct, 1)}%</td>
                      <td>{row.compliant ? `≤ ${result.allowedDropLimitPct}% 通过` : "超限"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/power-load-classification", label: "负荷分级与电源配置" },
                { href: "/tools/motor-star-delta", label: "星三角启动选型（低压）" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "按启动压降校验发电机容量：SC3 = (K · C · Pn · Xd') / E（E=0.20 含电梯 / 0.25 无电梯）",
          "已知机组容量 SG 反算母线瞬态压降：Δu% = [(K · C · Pn · Xd') / SG] × 100%；稳态降容需求 SG,min = S_steady / (K_env · β_limit)",
        ]}
        references={[
          {
            code: "GB 51348-2019",
            clause: "第 6.1.3 条及条文说明",
            note: "含电梯负荷时母线瞬态压降不得超过 20%（电压 ≥80%），无电梯负荷不超过 25%（电压 ≥75%）；Xd' 缺省取 0.25，超限时优先采取降压/软起/变频启动。",
          },
          {
            code: "GB 55024-2022",
            clause: "第 4.1.4 / 4.1.5 条",
            note: "消防与非消防负荷共用应急柴油发电机时须分设消防专用回路并在火灾时自动切除非消防负荷。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}
