"use client";

import { Plus, Trash } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import {
  BINOMIAL_DEMAND_PRESETS,
  POWER_LOAD_PRESETS,
  STANDARD_TRANSFORMER_CAPACITIES,
  TRANSFORMER_SIZING_PRESETS,
  solveBinomialDemandLoad,
  solvePowerLoadClassification,
  solveTransformerSizingLoss,
  type BinomialDemandLoadInput,
  type EmergencyStandbyIsolation,
  type LoadGrade,
  type LoadMethodBasis,
  type PowerCircuitConfig,
  type PowerLoadClassificationInput,
  type PowerSwitchingMode,
  type SharedFireDieselMode,
  type TransformerSeries,
  type TransformerSizingInput,
} from "@/lib/electrical/load-transformer";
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
// 1. 供配电负荷分级与电源配置校核（power-load-classification）
// ============================================================================

export function PowerLoadClassificationTool() {
  const initial = POWER_LOAD_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(POWER_LOAD_PRESETS[0].id);
  const [loadGrade, setLoadGrade] = useState<LoadGrade>(initial.loadGrade);
  const [circuitConfig, setCircuitConfig] = useState<PowerCircuitConfig>(initial.circuitConfig);
  const [switchingMode, setSwitchingMode] = useState<PowerSwitchingMode>(initial.switchingMode);
  const [emergencyStandbyIsolation, setEmergencyStandbyIsolation] =
    useState<EmergencyStandbyIsolation>(initial.emergencyStandbyIsolation);
  const [sharedFireDieselMode, setSharedFireDieselMode] =
    useState<SharedFireDieselMode>(initial.sharedFireDieselMode);
  const [overloadTrip, setOverloadTrip] = useState<boolean>(
    initial.overloadProtectionTripsDirectly,
  );

  const result = useMemo(
    () =>
      solvePowerLoadClassification({
        loadGrade,
        circuitConfig,
        switchingMode,
        emergencyStandbyIsolation,
        sharedFireDieselMode,
        overloadProtectionTripsDirectly: overloadTrip,
      }),
    [
      loadGrade,
      circuitConfig,
      switchingMode,
      emergencyStandbyIsolation,
      sharedFireDieselMode,
      overloadTrip,
    ],
  );

  const handlePreset = (preset: PresetItem<PowerLoadClassificationInput>) => {
    setActivePresetId(preset.id);
    setLoadGrade(preset.data.loadGrade);
    setCircuitConfig(preset.data.circuitConfig);
    setSwitchingMode(preset.data.switchingMode);
    setEmergencyStandbyIsolation(preset.data.emergencyStandbyIsolation);
    setSharedFireDieselMode(preset.data.sharedFireDieselMode);
    setOverloadTrip(preset.data.overloadProtectionTripsDirectly);
  };

  const copyText = useMemo(
    () =>
      [
        `供配电负荷分级与电源配置校核（${result.gradeLabel}）`,
        `配置结论：${result.complianceSummary} · 最少要求 ${result.minimumCircuitCount} 路电源`,
        `电源配置要求：${result.requiredPowerDescription}`,
        `切换与时限：${result.atsRequirement}`,
        `应急/备用隔离状态：${result.isolationStatus}`,
        "工程估算提示：依据 GB 55024-2022 与 GB 50052-2009 校核，不替代正式设计计算书及审图结论。",
      ].join("\n"),
    [result],
  );

  return (
    <EngineeringWorkspace domain="electrical">
      <TierBComplianceBanner domain="electrical">
        依据 <code>GB 55024-2022</code>（全文强制）：严禁应急电源与备用/正常电源并列运行；备用负荷严禁接入应急电源回路；消防与非消防共用柴发须分设消防专用回路且火灾时自动切除非消防负荷。
      </TierBComplianceBanner>

      <PresetBar
        activeId={activePresetId}
        label="典型工程设施与强条校核预设（点击一键填入）"
        onSelect={handlePreset}
        presets={POWER_LOAD_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>负荷分级与电源边界条件</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>负荷分级（GB 55024-2022）</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "special", label: "特级负荷" },
                    { id: "grade-1", label: "一级负荷" },
                    { id: "grade-2", label: "二级负荷" },
                    { id: "grade-3", label: "三级负荷" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${loadGrade === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setLoadGrade(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>拟定电源路数与独立性</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "single-circuit", label: "单回电源" },
                    { id: "dual-same-substation", label: "同站双回" },
                    { id: "dual-independent", label: "两路独立" },
                    { id: "dual-plus-emergency", label: "2+1 应急" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${circuitConfig === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setCircuitConfig(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>电源切换与应急投入方式</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "manual", label: "手动倒闸" },
                    { id: "ats-auto", label: "ATS 自动" },
                    { id: "diesel-15s", label: "柴发 ≤15s" },
                    { id: "ups-eps-zero-ms", label: "UPS/EPS 毫秒级" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${switchingMode === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setSwitchingMode(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel>应急电源与备用电源隔离（强条红线）</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${emergencyStandbyIsolation === "isolated" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setEmergencyStandbyIsolation("isolated");
                  }}
                  type="button"
                >
                  完全隔离独立回路
                </button>
                <button
                  className={`${styles.segButton} ${emergencyStandbyIsolation === "shared-bus-non-emergency" ? styles.dangerSegButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setEmergencyStandbyIsolation("shared-bus-non-emergency");
                  }}
                  type="button"
                >
                  混接 / 并列运行
                </button>
              </div>
            </div>

            <div>
              <ToolLabel>消防与非消防共用柴油发电机方式</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${sharedFireDieselMode === "none" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setSharedFireDieselMode("none");
                  }}
                  type="button"
                >
                  无共用柴发
                </button>
                <button
                  className={`${styles.segButton} ${sharedFireDieselMode === "dedicated-fire-bus-auto-shed" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setSharedFireDieselMode("dedicated-fire-bus-auto-shed");
                  }}
                  type="button"
                >
                  消防专路 + 切非
                </button>
                <button
                  className={`${styles.segButton} ${sharedFireDieselMode === "mixed-without-shedding" ? styles.dangerSegButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setSharedFireDieselMode("mixed-without-shedding");
                  }}
                  type="button"
                >
                  未分路 / 未切非
                </button>
              </div>
            </div>
          </div>

          <label className={styles.checkRow}>
            <input
              checked={overloadTrip}
              onChange={(e) => {
                setActivePresetId(null);
                setOverloadTrip(e.target.checked);
              }}
              type="checkbox"
            />
            <span>重要不停电回路过负荷保护设定为直接跳闸（用于校核 GB 55024-2022 报警原则）</span>
          </label>
        </div>

        <div className="tool-panel">
          <h3>校核结论与合规边界</h3>
          <ResultMetricCard
            badge={result.isolationStatus}
            label={`${result.gradeLabel} · 合规校核`}
            subMetrics={[
              {
                label: "最低电源路数要求",
                value: `${result.minimumCircuitCount} 路${result.minimumCircuitCount === 3 ? "（2+1）" : ""}`,
              },
              {
                label: "供电隔离判定",
                value: result.isolationStatus,
              },
              {
                label: "切换时限原则",
                value:
                  loadGrade === "special"
                    ? "毫秒级 / ≤15 s"
                    : loadGrade === "grade-1"
                      ? "ATS / ≤15–30 s"
                      : "按工艺需求",
              },
            ]}
            value={result.complianceSummary}
          />

          <div className={styles.noteBanner}>
            <div>
              <strong>电源配置基准：</strong>
              {result.requiredPowerDescription}
            </div>
            <div>
              <strong>ATS / 柴发说明：</strong>
              {result.atsRequirement}；{result.dieselStartLimitNote}。
            </div>
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/binomial-demand-load", label: "二项式与变电所总负荷" },
                { href: "/tools/transformer-sizing-loss", label: "配电变压器选型与损耗" },
                { href: "/tools/diesel-generator-sizing", label: "柴油发电机容量与压降" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "特级负荷：双重电源（不同电源点）+ 独立应急电源（与正常/备用电源完全隔离）",
          "一级负荷：双重电源；二级负荷：两回线路供电；三级负荷：单回供电",
          "消防与非消防共用柴发：专用消防母线段 + 火灾确认后自动切除非消防负荷",
        ]}
        references={[
          {
            code: "GB 55024-2022",
            clause: "第 3.1 节 / 第 4.1.1 / 4.1.4 / 4.1.5 / 4.3.6 条",
            note: "全文强制规定特/一/二/三级负荷分级、严禁应急与备用电源并列或混接、共用柴发分路切非，以及重要不停电回路过负荷保护仅作用于报警。",
          },
          {
            code: "GB 50052-2009",
            clause: "第 3 章",
            note: "明确双重电源定义、应急电源切换时间要求及二级负荷两回线路供电条件。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}

// ============================================================================
// 2. 二项式法与变电所总负荷估算（binomial-demand-load）
// ============================================================================

interface GroupDraft {
  readonly id: string;
  readonly name: string;
  readonly countRaw: string;
  readonly peRaw: string;
  readonly bRaw: string;
  readonly cRaw: string;
  readonly pxRaw: string;
  readonly kxRaw: string;
  readonly pfRaw: string;
}

function toGroupDrafts(input: BinomialDemandLoadInput): GroupDraft[] {
  return input.groups.map((g) => ({
    id: g.id,
    name: g.name,
    countRaw: String(g.unitCount),
    peRaw: String(g.installedPowerKw),
    bRaw: String(g.bFactor),
    cRaw: String(g.cFactor),
    pxRaw: String(g.peakGroupKw),
    kxRaw: String(g.demandFactor),
    pfRaw: String(g.powerFactor),
  }));
}

export function BinomialDemandLoadTool() {
  const initial = BINOMIAL_DEMAND_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(
    BINOMIAL_DEMAND_PRESETS[0].id,
  );
  const [kSigmaRaw, setKSigmaRaw] = useState(String(initial.simultaneityFactor));
  const [targetPfRaw, setTargetPfRaw] = useState(String(initial.targetPowerFactor));
  const [primaryMethod, setPrimaryMethod] = useState<LoadMethodBasis>(initial.primaryMethod);
  const [groups, setGroups] = useState<GroupDraft[]>(() => toGroupDrafts(initial));
  const [nextSeq, setNextSeq] = useState(1);

  const result = useMemo(
    () =>
      solveBinomialDemandLoad({
        simultaneityFactor: parseField(kSigmaRaw),
        targetPowerFactor: parseField(targetPfRaw),
        primaryMethod,
        groups: groups.map((g) => ({
          id: g.id,
          name: g.name,
          unitCount: parseField(g.countRaw),
          installedPowerKw: parseField(g.peRaw),
          bFactor: parseField(g.bRaw),
          cFactor: parseField(g.cRaw),
          peakGroupKw: parseField(g.pxRaw),
          demandFactor: parseField(g.kxRaw),
          powerFactor: parseField(g.pfRaw),
        })),
      }),
    [kSigmaRaw, targetPfRaw, primaryMethod, groups],
  );

  const handlePreset = (preset: PresetItem<BinomialDemandLoadInput>) => {
    setActivePresetId(preset.id);
    setKSigmaRaw(String(preset.data.simultaneityFactor));
    setTargetPfRaw(String(preset.data.targetPowerFactor));
    setPrimaryMethod(preset.data.primaryMethod);
    setGroups(toGroupDrafts(preset.data));
  };

  const updateGroup = (id: string, patch: Partial<GroupDraft>) => {
    setActivePresetId(null);
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  };

  const addGroup = () => {
    setActivePresetId(null);
    const id = `grp-${nextSeq}`;
    setNextSeq((n) => n + 1);
    setGroups((prev) => [
      ...prev,
      {
        id,
        name: `新增设备组 ${prev.length + 1}`,
        countRaw: "4",
        peRaw: "60",
        bRaw: "0.3",
        cRaw: "0.4",
        pxRaw: "30",
        kxRaw: "0.6",
        pfRaw: "0.85",
      },
    ]);
  };

  const removeGroup = (id: string) => {
    setActivePresetId(null);
    setGroups((prev) => prev.filter((g) => g.id !== id));
  };

  const primaryMetrics =
    primaryMethod === "binomial" ? result.binomial : result.demandFactor;

  const copyText = useMemo(() => {
    if (!result.valid || !result.binomial || !result.demandFactor || !primaryMetrics) return "";
    return [
      `二项式法与变电所总负荷估算（设备总装机 ${formatEngineeringNumber(result.totalInstalledKw ?? Number.NaN, 1)} kW，KΣ = ${kSigmaRaw}，目标 cosφ = ${targetPfRaw}）`,
      `主选用口径：${primaryMethod === "binomial" ? "二项式法" : "需要系数法"} → 补偿后计算视在功率 ${formatEngineeringNumber(primaryMetrics.compensatedApparentKva, 1)} kVA`,
      `二项式法：Pc = ${formatEngineeringNumber(result.binomial.activePowerKw, 1)} kW，Qc = ${formatEngineeringNumber(result.binomial.reactivePowerKvar, 1)} kvar，Sc = ${formatEngineeringNumber(result.binomial.apparentPowerKva, 1)} kVA（需补偿 ${formatEngineeringNumber(result.binomial.compensationRequiredKvar, 1)} kvar）`,
      `需要系数法：Pc = ${formatEngineeringNumber(result.demandFactor.activePowerKw, 1)} kW，Qc = ${formatEngineeringNumber(result.demandFactor.reactivePowerKvar, 1)} kvar，Sc = ${formatEngineeringNumber(result.demandFactor.apparentPowerKva, 1)} kVA（需补偿 ${formatEngineeringNumber(result.demandFactor.compensationRequiredKvar, 1)} kvar）`,
      `建议主变容量：单台 ${result.suggestedSingleTransformerKva ?? "需拆分为多台"} kVA / 双台各 ${result.suggestedDualTransformerKva ?? "需扩容"} kVA`,
      "工程估算提示：本结果仅为工程估算参考，不替代正式设计计算书及审图结论。",
    ].join("\n");
  }, [result, primaryMetrics, primaryMethod, kSigmaRaw, targetPfRaw]);

  return (
    <EngineeringWorkspace domain="electrical">
      <PresetBar
        activeId={activePresetId}
        label="典型车间与变电所负荷工况预设（点击一键加载）"
        onSelect={handlePreset}
        presets={BINOMIAL_DEMAND_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>总参数与设备组明细</h3>
          <div className="field-grid">
            <div>
              <ToolLabel>主变压器建议与补偿基准方法</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${primaryMethod === "binomial" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setPrimaryMethod("binomial");
                  }}
                  type="button"
                >
                  二项式法为主
                </button>
                <button
                  className={`${styles.segButton} ${primaryMethod === "demand-factor" ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setPrimaryMethod("demand-factor");
                  }}
                  type="button"
                >
                  需要系数法为主
                </button>
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="bd-ksigma">同时系数 KΣ（需要系数法汇总）</ToolLabel>
              <input
                className="tool-input"
                id="bd-ksigma"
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
              <ToolLabel htmlFor="bd-target-pf">无功补偿目标 cosφ</ToolLabel>
              <input
                className="tool-input"
                id="bd-target-pf"
                inputMode="decimal"
                max={1}
                min={0.5}
                onChange={(e) => {
                  setActivePresetId(null);
                  setTargetPfRaw(e.target.value);
                }}
                step="0.01"
                type="number"
                value={targetPfRaw}
              />
              <div className={styles.quickChipsRow}>
                {[0.9, 0.92, 0.95].map((pf) => (
                  <button
                    className={`${styles.quickChip} ${Number(targetPfRaw) === pf ? styles.quickChipActive : ""}`}
                    key={pf}
                    onClick={() => {
                      setActivePresetId(null);
                      setTargetPfRaw(pf.toFixed(2));
                    }}
                    type="button"
                  >
                    {pf.toFixed(2)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.circuitHeaderRow}>
            <ToolLabel>设备组参数（共 {groups.length} 组）</ToolLabel>
            <button className={styles.addCircuitBtn} onClick={addGroup} type="button">
              <Plus aria-hidden="true" size={14} />
              <span>添加设备组</span>
            </button>
          </div>

          <div className={styles.circuitList}>
            {groups.map((row, idx) => {
              const solved = result.groups.find((g) => g.id === row.id);
              return (
                <div className={styles.circuitCard} key={row.id}>
                  <div className={styles.circuitCardTop}>
                    <input
                      aria-label={`设备组 ${idx + 1} 名称`}
                      className={styles.circuitNameInput}
                      onChange={(e) => updateGroup(row.id, { name: e.target.value })}
                      placeholder={`设备组 ${idx + 1}`}
                      type="text"
                      value={row.name}
                    />
                    <button
                      aria-label={`删除设备组 ${row.name || idx + 1}`}
                      className={styles.circuitRemoveBtn}
                      onClick={() => removeGroup(row.id)}
                      title="删除设备组"
                      type="button"
                    >
                      <Trash aria-hidden="true" size={15} />
                    </button>
                  </div>
                  <div className={styles.circuitGrid}>
                    <div className={styles.compactField}>
                      <label htmlFor={`bd-n-${row.id}`}>台数 n</label>
                      <input
                        className={styles.compactInput}
                        id={`bd-n-${row.id}`}
                        inputMode="numeric"
                        min={1}
                        onChange={(e) => updateGroup(row.id, { countRaw: e.target.value })}
                        step="1"
                        type="number"
                        value={row.countRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`bd-pe-${row.id}`}>组总容量 Pe (kW)</label>
                      <input
                        className={styles.compactInput}
                        id={`bd-pe-${row.id}`}
                        inputMode="decimal"
                        min={0.1}
                        onChange={(e) => updateGroup(row.id, { peRaw: e.target.value })}
                        step="1"
                        type="number"
                        value={row.peRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`bd-px-${row.id}`}>最大 x 台 Px (kW)</label>
                      <input
                        className={styles.compactInput}
                        id={`bd-px-${row.id}`}
                        inputMode="decimal"
                        min={0}
                        onChange={(e) => updateGroup(row.id, { pxRaw: e.target.value })}
                        step="1"
                        type="number"
                        value={row.pxRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`bd-b-${row.id}`}>平均系数 b</label>
                      <input
                        className={styles.compactInput}
                        id={`bd-b-${row.id}`}
                        inputMode="decimal"
                        max={1}
                        min={0.05}
                        onChange={(e) => updateGroup(row.id, { bRaw: e.target.value })}
                        step="0.05"
                        type="number"
                        value={row.bRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`bd-c-${row.id}`}>附加系数 c</label>
                      <input
                        className={styles.compactInput}
                        id={`bd-c-${row.id}`}
                        inputMode="decimal"
                        max={1}
                        min={0}
                        onChange={(e) => updateGroup(row.id, { cRaw: e.target.value })}
                        step="0.05"
                        type="number"
                        value={row.cRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`bd-kx-${row.id}`}>需要系数 Kx</label>
                      <input
                        className={styles.compactInput}
                        id={`bd-kx-${row.id}`}
                        inputMode="decimal"
                        max={1}
                        min={0.05}
                        onChange={(e) => updateGroup(row.id, { kxRaw: e.target.value })}
                        step="0.05"
                        type="number"
                        value={row.kxRaw}
                      />
                    </div>
                    <div className={styles.compactField}>
                      <label htmlFor={`bd-pf-${row.id}`}>自然功率因数 cosφ</label>
                      <input
                        className={styles.compactInput}
                        id={`bd-pf-${row.id}`}
                        inputMode="decimal"
                        max={1}
                        min={0.1}
                        onChange={(e) => updateGroup(row.id, { pfRaw: e.target.value })}
                        step="0.01"
                        type="number"
                        value={row.pfRaw}
                      />
                    </div>
                  </div>
                  {solved && (
                    <div className={styles.circuitMetaLine}>
                      单组二项式 Pc = {formatEngineeringNumber(solved.binomialActiveKw, 1)} kW（附加 c·Px ={" "}
                      {formatEngineeringNumber(solved.binomialPeakAddKw, 1)} kW）· 需要系数法 Pc ={" "}
                      {formatEngineeringNumber(solved.demandActiveKw, 1)} kW
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="tool-panel">
          <h3>双算法对比与变压器容量建议</h3>
          <ResultMetricCard
            badge={primaryMethod === "binomial" ? "二项式法主口径" : "需要系数法主口径"}
            label={`补偿后计算视在功率 Sc,comp（目标 cosφ ${targetPfRaw || "—"}）`}
            subMetrics={[
              {
                label: "建议补偿电容 Qc",
                value: `${formatEngineeringNumber(primaryMetrics?.compensationRequiredKvar ?? Number.NaN, 1)} kvar`,
              },
              {
                label: "建议单台主变",
                value: result.suggestedSingleTransformerKva
                  ? `${result.suggestedSingleTransformerKva} kVA`
                  : "需拆多台",
              },
              {
                label: "双台均分建议",
                value: result.suggestedDualTransformerKva
                  ? `2 × ${result.suggestedDualTransformerKva} kVA`
                  : "需扩容",
              },
            ]}
            value={`${formatEngineeringNumber(primaryMetrics?.compensatedApparentKva ?? Number.NaN, 1)} kVA`}
          />

          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>计算口径</th>
                  <th>有功 Pc (kW)</th>
                  <th>补偿前 Qc (kvar)</th>
                  <th>补偿前 Sc (kVA)</th>
                  <th>自然 cosφ</th>
                  <th>需补偿 (kvar)</th>
                  <th>补偿后 Sc (kVA)</th>
                </tr>
              </thead>
              <tbody>
                <tr className={primaryMethod === "binomial" ? styles.dataRowActive : ""}>
                  <td>二项式法</td>
                  <td>{formatEngineeringNumber(result.binomial?.activePowerKw ?? Number.NaN, 1)}</td>
                  <td>{formatEngineeringNumber(result.binomial?.reactivePowerKvar ?? Number.NaN, 1)}</td>
                  <td>{formatEngineeringNumber(result.binomial?.apparentPowerKva ?? Number.NaN, 1)}</td>
                  <td>{formatEngineeringNumber(result.binomial?.equivalentPowerFactor ?? Number.NaN, 2)}</td>
                  <td>{formatEngineeringNumber(result.binomial?.compensationRequiredKvar ?? Number.NaN, 1)}</td>
                  <td>{formatEngineeringNumber(result.binomial?.compensatedApparentKva ?? Number.NaN, 1)}</td>
                </tr>
                <tr className={primaryMethod === "demand-factor" ? styles.dataRowActive : ""}>
                  <td>需要系数法</td>
                  <td>{formatEngineeringNumber(result.demandFactor?.activePowerKw ?? Number.NaN, 1)}</td>
                  <td>{formatEngineeringNumber(result.demandFactor?.reactivePowerKvar ?? Number.NaN, 1)}</td>
                  <td>{formatEngineeringNumber(result.demandFactor?.apparentPowerKva ?? Number.NaN, 1)}</td>
                  <td>{formatEngineeringNumber(result.demandFactor?.equivalentPowerFactor ?? Number.NaN, 2)}</td>
                  <td>{formatEngineeringNumber(result.demandFactor?.compensationRequiredKvar ?? Number.NaN, 1)}</td>
                  <td>{formatEngineeringNumber(result.demandFactor?.compensatedApparentKva ?? Number.NaN, 1)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer domain="electrical" />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/transformer-sizing-loss", label: "配电变压器选型与损耗" },
                { href: "/tools/load-demand-summary", label: "低压配电箱负荷汇总" },
                { href: "/tools/ac-power-current", label: "低压交流功率与电流" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "多组二项式法：Pc,bin = Σ(bi·Pe,i) + max(ci·Px,i)，Qc,bin = Σ(bi·Pe,i·tanφi) + (ci·Px,i·tanφi)max组",
          "需要系数法：Pc,kx = KΣ × Σ(Kx,i·Pe,i)，Qc,kx = KΣ × Σ(Kx,i·Pe,i·tanφi)",
          "无功补偿：Qcomp = Pc × (tanφeq − tanφtarget)，补偿后 Sc,comp = √(Pc² + (Pc·tanφtarget)²)",
        ]}
        references={[
          {
            code: "GB 51348-2019",
            clause: "负荷计算",
            note: "设备台数较多且容量相近的变电所总负荷通常以需要系数法为主；台数较少、容量悬殊的车间配电干线适用二项式法对照。",
          },
          {
            code: "GB 50052-2009",
            clause: "第 6.0.2 / 6.0.3 条",
            note: "高压供电工业用户及带负荷调压用户受电点功率因数应达 0.90 以上；选定主变前宜先核算补偿后视在容量。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}

// ============================================================================
// 3. 配电变压器选型与损耗对比（transformer-sizing-loss）
// ============================================================================

export function TransformerSizingLossTool() {
  const initial = TRANSFORMER_SIZING_PRESETS[0].data;
  const [activePresetId, setActivePresetId] = useState<string | null>(
    TRANSFORMER_SIZING_PRESETS[0].id,
  );
  const [apparentRaw, setApparentRaw] = useState(String(initial.apparentLoadKva));
  const [criticalRaw, setCriticalRaw] = useState(String(initial.criticalLoadKva));
  const [transformerCount, setTransformerCount] = useState<1 | 2>(initial.transformerCount);
  const [series, setSeries] = useState<TransformerSeries>(initial.series);
  const [capacityRaw, setCapacityRaw] = useState(String(initial.selectedCapacityKva));
  const [nMinus1LimitRaw, setNMinus1LimitRaw] = useState(String(initial.nMinus1OverloadLimitPct));
  const [lossHoursRaw, setLossHoursRaw] = useState(String(initial.annualLossHours));
  const [priceRaw, setPriceRaw] = useState(String(initial.electricityPriceYuanPerKwh));
  const [customP0Raw, setCustomP0Raw] = useState(String(initial.customP0W));
  const [customPkRaw, setCustomPkRaw] = useState(String(initial.customPkW));
  const [customUkRaw, setCustomUkRaw] = useState(String(initial.customUkPct));

  const result = useMemo(
    () =>
      solveTransformerSizingLoss({
        apparentLoadKva: parseField(apparentRaw),
        criticalLoadKva: parseField(criticalRaw),
        transformerCount,
        series,
        selectedCapacityKva: parseField(capacityRaw),
        nMinus1OverloadLimitPct: parseField(nMinus1LimitRaw),
        annualLossHours: parseField(lossHoursRaw),
        electricityPriceYuanPerKwh: parseField(priceRaw),
        customP0W: parseField(customP0Raw),
        customPkW: parseField(customPkRaw),
        customUkPct: parseField(customUkRaw),
      }),
    [
      apparentRaw,
      criticalRaw,
      transformerCount,
      series,
      capacityRaw,
      nMinus1LimitRaw,
      lossHoursRaw,
      priceRaw,
      customP0Raw,
      customPkRaw,
      customUkRaw,
    ],
  );

  const handlePreset = (preset: PresetItem<TransformerSizingInput>) => {
    setActivePresetId(preset.id);
    setApparentRaw(String(preset.data.apparentLoadKva));
    setCriticalRaw(String(preset.data.criticalLoadKva));
    setTransformerCount(preset.data.transformerCount);
    setSeries(preset.data.series);
    setCapacityRaw(String(preset.data.selectedCapacityKva));
    setNMinus1LimitRaw(String(preset.data.nMinus1OverloadLimitPct));
    setLossHoursRaw(String(preset.data.annualLossHours));
    setPriceRaw(String(preset.data.electricityPriceYuanPerKwh));
    setCustomP0Raw(String(preset.data.customP0W));
    setCustomPkRaw(String(preset.data.customPkW));
    setCustomUkRaw(String(preset.data.customUkPct));
  };

  const meterWidthPct = Math.min(100, Math.max(0, result.normalLoadRatePct ?? 0));
  const meterToneClass =
    (result.normalLoadRatePct ?? 0) > 85
      ? styles.meterBarDanger
      : (result.normalLoadRatePct ?? 0) < 45
        ? styles.meterBarWarn
        : "";

  const copyText = useMemo(() => {
    if (!result.valid || result.selectedCapacityKva === null) return "";
    return [
      `配电变压器选型与损耗对比（${transformerCount} × ${result.selectedCapacityKva} kVA ${series === "custom" ? "自定义系列" : series}）`,
      `总计算负荷 Sc = ${apparentRaw} kVA，常态负载率 = ${formatEngineeringNumber(result.normalLoadRatePct ?? Number.NaN, 1)}%${result.nMinus1LoadRatePct !== null ? `，N-1 负载率 = ${formatEngineeringNumber(result.nMinus1LoadRatePct, 1)}%` : ""}`,
      `额定参数：P0 = ${result.p0W} W，Pk = ${result.pkW} W，Uk = ${result.ukPct}%`,
      `年估算总损耗：${formatEngineeringNumber(result.annualTotalLossKwh ?? Number.NaN, 0)} kWh/a（年损耗电费约 ${formatEngineeringNumber(result.annualLossCostYuan ?? Number.NaN, 0)} 元）`,
      "工程估算提示：依据 GB 20052-2024 与 GB 50053-2013 估算，严禁对非标中间容量线性插值。",
    ].join("\n");
  }, [result, transformerCount, series, apparentRaw]);

  return (
    <EngineeringWorkspace domain="electrical">
      <PresetBar
        activeId={activePresetId}
        label="典型 10/0.4 kV 配变选型与能效预设（点击一键填入）"
        onSelect={handlePreset}
        presets={TRANSFORMER_SIZING_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>负荷条件与变压器规格</h3>
          <div className="field-grid">
            <div>
              <ToolLabel htmlFor="tx-sc">总计算视在功率 Sc (kVA)</ToolLabel>
              <input
                className="tool-input"
                id="tx-sc"
                inputMode="decimal"
                min={1}
                onChange={(e) => {
                  setActivePresetId(null);
                  setApparentRaw(e.target.value);
                }}
                step="10"
                type="number"
                value={apparentRaw}
              />
            </div>

            <div>
              <ToolLabel>变压器运行台数</ToolLabel>
              <div className={styles.segmentedRow}>
                <button
                  className={`${styles.segButton} ${transformerCount === 1 ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setTransformerCount(1);
                  }}
                  type="button"
                >
                  单台运行 (1×)
                </button>
                <button
                  className={`${styles.segButton} ${transformerCount === 2 ? styles.segButtonActive : ""}`}
                  onClick={() => {
                    setActivePresetId(null);
                    setTransformerCount(2);
                  }}
                  type="button"
                >
                  双台互备 (2×)
                </button>
              </div>
            </div>

            {transformerCount === 2 && (
              <>
                <div>
                  <ToolLabel htmlFor="tx-s12">一/二级负荷 S12 (kVA，用于 N-1 校验)</ToolLabel>
                  <input
                    className="tool-input"
                    id="tx-s12"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setCriticalRaw(e.target.value);
                    }}
                    step="10"
                    type="number"
                    value={criticalRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="tx-n1-limit">N-1 短时过载上限 (%)</ToolLabel>
                  <input
                    className="tool-input"
                    id="tx-n1-limit"
                    inputMode="decimal"
                    max={150}
                    min={100}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setNMinus1LimitRaw(e.target.value);
                    }}
                    step="5"
                    type="number"
                    value={nMinus1LimitRaw}
                  />
                </div>
              </>
            )}

            <div>
              <ToolLabel>能效系列（GB 20052-2024）</ToolLabel>
              <div className={styles.segmentedRow}>
                {(
                  [
                    { id: "S13", label: "S13 (3级)" },
                    { id: "S20", label: "S20 (2级)" },
                    { id: "SCB14", label: "SCB14 (干变2级)" },
                    { id: "custom", label: "自定义覆写" },
                  ] as const
                ).map((item) => (
                  <button
                    className={`${styles.segButton} ${series === item.id ? styles.segButtonActive : ""}`}
                    key={item.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setSeries(item.id);
                    }}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="tx-cap">单台标准容量 Sn (kVA，严禁非标插值)</ToolLabel>
              <input
                className="tool-input"
                id="tx-cap"
                inputMode="numeric"
                min={30}
                onChange={(e) => {
                  setActivePresetId(null);
                  setCapacityRaw(e.target.value);
                }}
                step="1"
                type="number"
                value={capacityRaw}
              />
              <div className={styles.quickChipsRow}>
                {STANDARD_TRANSFORMER_CAPACITIES.map((cap) => {
                  const starred =
                    (series === "S20" && cap === 30) ||
                    ((series === "S13" || series === "S20") && cap === 2500);
                  const disabledByScb14 = series === "SCB14" && cap === 63;
                  return (
                    <button
                      className={`${styles.quickChip} ${Number(capacityRaw) === cap ? styles.quickChipActive : ""}`}
                      key={cap}
                      onClick={() => {
                        setActivePresetId(null);
                        setCapacityRaw(String(cap));
                      }}
                      title={
                        disabledByScb14
                          ? "SCB14 表内未收录 63 kVA 非常规档位"
                          : starred
                            ? "* 待对照 GB 20052-2024 正文核验"
                            : `${cap} kVA 标准容量`
                      }
                      type="button"
                    >
                      {cap}
                      {starred ? "*" : ""}
                    </button>
                  );
                })}
              </div>
            </div>

            {series === "custom" && (
              <>
                <div>
                  <ToolLabel htmlFor="tx-custom-p0">自定义空载损耗 P0 (W)</ToolLabel>
                  <input
                    className="tool-input"
                    id="tx-custom-p0"
                    inputMode="decimal"
                    min={0}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setCustomP0Raw(e.target.value);
                    }}
                    step="10"
                    type="number"
                    value={customP0Raw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="tx-custom-pk">自定义负载损耗 Pk (W)</ToolLabel>
                  <input
                    className="tool-input"
                    id="tx-custom-pk"
                    inputMode="decimal"
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setCustomPkRaw(e.target.value);
                    }}
                    step="50"
                    type="number"
                    value={customPkRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="tx-custom-uk">自定义短路阻抗 Uk (%)</ToolLabel>
                  <input
                    className="tool-input"
                    id="tx-custom-uk"
                    inputMode="decimal"
                    max={20}
                    min={1}
                    onChange={(e) => {
                      setActivePresetId(null);
                      setCustomUkRaw(e.target.value);
                    }}
                    step="0.5"
                    type="number"
                    value={customUkRaw}
                  />
                </div>
              </>
            )}

            <div>
              <ToolLabel htmlFor="tx-hours">年最大负荷损耗小时数 τ (h/a)</ToolLabel>
              <input
                className="tool-input"
                id="tx-hours"
                inputMode="decimal"
                max={8760}
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setLossHoursRaw(e.target.value);
                }}
                step="100"
                type="number"
                value={lossHoursRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="tx-price">综合电价 (元/kWh)</ToolLabel>
              <input
                className="tool-input"
                id="tx-price"
                inputMode="decimal"
                min={0}
                onChange={(e) => {
                  setActivePresetId(null);
                  setPriceRaw(e.target.value);
                }}
                step="0.05"
                type="number"
                value={priceRaw}
              />
            </div>
          </div>
        </div>

        <div className="tool-panel">
          <h3>负载率校验与年损耗对比</h3>
          <ResultMetricCard
            badge={
              result.recommendedCapacityKva
                ? `推荐 ${transformerCount}×${result.recommendedCapacityKva} kVA`
                : "超出单档范围"
            }
            label="常态运行负载率 β"
            subMetrics={[
              {
                label: "N-1 停运负载率",
                value:
                  result.nMinus1LoadRatePct !== null
                    ? `${formatEngineeringNumber(result.nMinus1LoadRatePct, 1)}%`
                    : "单台无 N-1",
              },
              {
                label: "年总损耗电量",
                value: `${formatEngineeringNumber(result.annualTotalLossKwh ?? Number.NaN, 0)} kWh`,
              },
              {
                label: "年损耗电费",
                value: `${formatEngineeringNumber(result.annualLossCostYuan ?? Number.NaN, 0)} 元`,
              },
            ]}
            value={`${formatEngineeringNumber(result.normalLoadRatePct ?? Number.NaN, 1)}%`}
          />

          <div className={styles.meterWrap}>
            <div className={styles.meterHeader}>
              <span>常态负载率位置（经济区间 70%–85%）</span>
              <strong>{formatEngineeringNumber(result.normalLoadRatePct ?? Number.NaN, 1)}%</strong>
            </div>
            <div className={styles.meterTrack}>
              <div
                className={`${styles.meterBar} ${meterToneClass}`}
                style={{ width: `${meterWidthPct}%` }}
              />
            </div>
            <div className={styles.meterLegend}>
              <span>0% 轻载</span>
              <span>45%</span>
              <span>70%–85% 经济区</span>
              <span>100%</span>
            </div>
          </div>

          {result.seriesComparison.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>系列</th>
                    <th>能效</th>
                    <th>Uk%</th>
                    <th>P0 (W)</th>
                    <th>Pk (W)</th>
                    <th>年损耗 (kWh)</th>
                    <th>年电费 (元)</th>
                  </tr>
                </thead>
                <tbody>
                  {result.seriesComparison.map((row) => (
                    <tr className={series === row.series ? styles.dataRowActive : ""} key={row.series}>
                      <td>
                        {row.seriesLabel}
                        {row.starred ? "*" : ""}
                      </td>
                      <td>{row.energyEfficiencyGrade}</td>
                      <td>{row.available ? formatEngineeringNumber(row.ukPct ?? Number.NaN, 1) : "—"}</td>
                      <td>{row.available ? formatEngineeringNumber(row.p0W ?? Number.NaN, 0) : "—"}</td>
                      <td>{row.available ? formatEngineeringNumber(row.pkW ?? Number.NaN, 0) : "—"}</td>
                      <td>
                        {row.available
                          ? formatEngineeringNumber(row.annualTotalLossKwh ?? Number.NaN, 0)
                          : "未收录"}
                      </td>
                      <td>
                        {row.available
                          ? formatEngineeringNumber(row.annualLossCostYuan ?? Number.NaN, 0)
                          : "—"}
                      </td>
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
                { href: "/tools/binomial-demand-load", label: "二项式与变电所总负荷" },
                { href: "/tools/short-circuit-current", label: "10kV/0.4kV 短路电流估算" },
                { href: "/tools/power-load-classification", label: "负荷分级与电源配置" },
                { href: "/tools/power-factor-compensation", label: "功率因数与无功补偿" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "常态负载率：β = Sc / (N × Sn) × 100%；双台 N-1 停运负载率：β_N-1 = S12 / Sn × 100%",
          "年有功电能损耗：ΔE = N × (P0 × 8760 + Pk × β² × τ) / 1000 (kWh/a)，标 * 档位需核对 GB 20052-2024 正文表 1",
        ]}
        references={[
          {
            code: "GB 20052-2024",
            clause: "电力变压器能效限定值及能效等级",
            note: "2025-02-01 起替代 2020 版：S13 为 3 级准入、S20/SCB14 为 2 级节能评价值；S20-30 kVA 与 2500 kVA 标 * 项须复核正文表 1，1 级或 35 kV 可用自定义覆写模式。",
          },
          {
            code: "GB 50053-2013",
            clause: "第 3.3.2 / 3.3.3 条",
            note: "任一台停运时其余变压器应满足全部一/二级负荷；0.4 kV 单台配电变压器容量不宜大于 1250 kVA。",
          },
        ]}
      />
    </EngineeringWorkspace>
  );
}
