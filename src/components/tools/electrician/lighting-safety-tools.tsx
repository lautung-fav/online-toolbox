"use client";

import { useMemo, useState } from "react";
import { formatElectricianNumber, parseField, type PresetItem } from "@/lib/electrician/common";
import {
  AC_WIRE_COLORS,
  DC_WIRE_COLORS,
  decodeIpRating,
  findLightingPreset,
  GROUNDING_INSULATION_STANDARDS,
  GROUNDING_SYSTEMS,
  IP_FIRST_DIGITS,
  IP_PRESETS,
  IP_SECOND_DIGITS,
  LIGHTING_PRESETS,
  SELV_LIMITS,
  SHOCK_THRESHOLDS,
  solveLightingIlluminance,
  TT_PRESETS,
  validateTtGrounding,
  type GroundingTopologyId,
  type IpFirstDigit,
  type IpPresetData,
  type IpSecondDigit,
  type LightingBuildingType,
  type LightingPresetMeta,
  type TtGroundingInput,
  type WireColorItem,
} from "@/lib/electrician/lighting-safety";
import { CopyButton, ToolLabel } from "../shared";
import styles from "./electrician.module.css";
import { GroundingDiagramSvg } from "./grounding-diagram";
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
// 1. 室内照明照度与 LPD 估算（lighting-illuminance）
// ============================================================================

type VenueCategoryFilter = "all" | LightingBuildingType;

const VENUE_CATEGORY_TABS: readonly { id: VenueCategoryFilter; label: string }[] = [
  { id: "all", label: "全部 19 类场所" },
  { id: "residential", label: "居住建筑 (7)" },
  { id: "office", label: "办公建筑 (6)" },
  { id: "industrial", label: "工业与仓储 (6)" },
];

export function LightingIlluminanceTool() {
  const initialPreset = LIGHTING_PRESETS[7]; // 普通办公室
  const [categoryFilter, setCategoryFilter] = useState<VenueCategoryFilter>("all");
  const [presetId, setPresetId] = useState<string>(initialPreset.id);
  const [lengthRaw, setLengthRaw] = useState(String(initialPreset.data.input.lengthM));
  const [widthRaw, setWidthRaw] = useState(String(initialPreset.data.input.widthM));
  const [mountHeightRaw, setMountHeightRaw] = useState(
    String(initialPreset.data.input.mountingHeightM),
  );
  const [workHeightRaw, setWorkHeightRaw] = useState(
    String(initialPreset.data.input.workPlaneHeightM),
  );
  const [targetLxRaw, setTargetLxRaw] = useState(
    String(initialPreset.data.input.targetIlluminanceLx),
  );
  const [utilizationRaw, setUtilizationRaw] = useState(
    String(initialPreset.data.input.utilizationFactor),
  );
  const [maintenanceRaw, setMaintenanceRaw] = useState(
    String(initialPreset.data.input.maintenanceFactor),
  );
  const [fixturePowerRaw, setFixturePowerRaw] = useState(
    String(initialPreset.data.input.fixturePowerW),
  );
  const [efficacyRaw, setEfficacyRaw] = useState(
    String(initialPreset.data.input.efficacyLmPerW),
  );
  const [customCountRaw, setCustomCountRaw] = useState("");

  const visiblePresets = useMemo(
    () =>
      categoryFilter === "all"
        ? LIGHTING_PRESETS
        : LIGHTING_PRESETS.filter((p) => p.data.buildingType === categoryFilter),
    [categoryFilter],
  );

  const activeMeta = useMemo(() => findLightingPreset(presetId), [presetId]);

  const result = useMemo(() => {
    const trimmedCount = customCountRaw.trim();
    return solveLightingIlluminance({
      presetId,
      lengthM: parseField(lengthRaw),
      widthM: parseField(widthRaw),
      mountingHeightM: parseField(mountHeightRaw),
      workPlaneHeightM: parseField(workHeightRaw),
      targetIlluminanceLx: parseField(targetLxRaw),
      utilizationFactor: parseField(utilizationRaw),
      maintenanceFactor: parseField(maintenanceRaw),
      fixturePowerW: parseField(fixturePowerRaw),
      efficacyLmPerW: parseField(efficacyRaw),
      fixtureCountOverride: trimmedCount === "" ? null : Number(trimmedCount),
    });
  }, [
    presetId,
    lengthRaw,
    widthRaw,
    mountHeightRaw,
    workHeightRaw,
    targetLxRaw,
    utilizationRaw,
    maintenanceRaw,
    fixturePowerRaw,
    efficacyRaw,
    customCountRaw,
  ]);

  const handleSelectPreset = (preset: PresetItem<LightingPresetMeta>) => {
    setPresetId(preset.id);
    setLengthRaw(String(preset.data.input.lengthM));
    setWidthRaw(String(preset.data.input.widthM));
    setMountHeightRaw(String(preset.data.input.mountingHeightM));
    setWorkHeightRaw(String(preset.data.input.workPlaneHeightM));
    setTargetLxRaw(String(preset.data.input.targetIlluminanceLx));
    setUtilizationRaw(String(preset.data.input.utilizationFactor));
    setMaintenanceRaw(String(preset.data.input.maintenanceFactor));
    setFixturePowerRaw(String(preset.data.input.fixturePowerW));
    setEfficacyRaw(String(preset.data.input.efficacyLmPerW));
    setCustomCountRaw("");
  };

  const copyText = useMemo(() => {
    if (!result.valid || result.appliedCount === null) return "";
    return [
      `室内照明照度与 LPD 施工估算（${activeMeta.buildingLabel} · ${activeMeta.roomName}）`,
      `房间尺寸：${lengthRaw} m × ${widthRaw} m（${formatElectricianNumber(result.areaM2 ?? Number.NaN, 1)} m²），室形指数 RI = ${formatElectricianNumber(result.roomIndexRi ?? Number.NaN, 2)}`,
      `所需总光通量：${result.totalFluxLm ?? "—"} lm；单套灯具：${fixturePowerRaw} W × ${efficacyRaw} lm/W = ${result.fixtureFluxLm ?? "—"} lm`,
      `推荐灯具盏数：${result.recommendedCount} 盏（当前核算 ${result.appliedCount} 盏，总功率 ${formatElectricianNumber(result.totalPowerW ?? Number.NaN, 0)} W）`,
      `计算维持照度：${formatElectricianNumber(result.actualIlluminanceLx ?? Number.NaN, 0)} lx（相对目标 ${targetLxRaw} lx 偏差 ${result.deviationPct !== null && result.deviationPct >= 0 ? "+" : ""}${formatElectricianNumber(result.deviationPct ?? Number.NaN, 1)}%）`,
      `照明功率密度 LPD：${formatElectricianNumber(result.actualLpdWPerM2 ?? Number.NaN, 2)} W/m²（参考/底线 ${formatElectricianNumber(result.effectiveLpdLimitWPerM2 ?? Number.NaN, 2)} W/m²）`,
      "施工估算提示：依据 GB/T 50034-2024 与 GB 55015-2021 公开公式估算，不替代设计院施工图或现场照度计实测。",
    ].join("\n");
  }, [result, activeMeta, lengthRaw, widthRaw, fixturePowerRaw, efficacyRaw, targetLxRaw]);

  return (
    <div>
      <div className={styles.tabStrip} role="tablist" aria-label="照明场所分类筛选">
        {VENUE_CATEGORY_TABS.map((tab) => (
          <button
            aria-selected={categoryFilter === tab.id}
            className={`${styles.tabButton} ${categoryFilter === tab.id ? styles.tabButtonActive : ""}`}
            key={tab.id}
            onClick={() => setCategoryFilter(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      <PresetBar
        activeId={presetId}
        label="GB/T 50034-2024 + GB 55015-2021 场所预设（共 19 类，联动维护系数与 LPD 底线）"
        onSelect={handleSelectPreset}
        presets={visiblePresets}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>空间几何与灯具参数</h3>
          <div className="field-grid">
            <div>
              <ToolLabel htmlFor="lt-length">房间长度 L (m)</ToolLabel>
              <input
                className="tool-input"
                id="lt-length"
                inputMode="decimal"
                min={0.5}
                onChange={(e) => setLengthRaw(e.target.value)}
                step="0.5"
                type="number"
                value={lengthRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="lt-width">房间宽度 W (m)</ToolLabel>
              <input
                className="tool-input"
                id="lt-width"
                inputMode="decimal"
                min={0.5}
                onChange={(e) => setWidthRaw(e.target.value)}
                step="0.5"
                type="number"
                value={widthRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="lt-mount-h">灯具安装高度 (m)</ToolLabel>
              <input
                className="tool-input"
                id="lt-mount-h"
                inputMode="decimal"
                min={1}
                onChange={(e) => setMountHeightRaw(e.target.value)}
                step="0.1"
                type="number"
                value={mountHeightRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="lt-work-h">工作面高度 (m)</ToolLabel>
              <input
                className="tool-input"
                id="lt-work-h"
                inputMode="decimal"
                min={0}
                onChange={(e) => setWorkHeightRaw(e.target.value)}
                step="0.05"
                type="number"
                value={workHeightRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="lt-target-lx">目标维持照度 Em (lx)</ToolLabel>
              <input
                className="tool-input"
                id="lt-target-lx"
                inputMode="decimal"
                min={10}
                onChange={(e) => setTargetLxRaw(e.target.value)}
                step="25"
                type="number"
                value={targetLxRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="lt-u">利用系数 U (0~1)</ToolLabel>
              <input
                className="tool-input"
                id="lt-u"
                inputMode="decimal"
                max={1}
                min={0.1}
                onChange={(e) => setUtilizationRaw(e.target.value)}
                step="0.05"
                type="number"
                value={utilizationRaw}
              />
              <div className={styles.quickChipsRow}>
                {[
                  { v: "0.4", label: "0.40 深色/狭长" },
                  { v: "0.55", label: "0.55 一般" },
                  { v: "0.65", label: "0.65 浅色商办" },
                ].map((chip) => (
                  <button
                    className={`${styles.quickChip} ${Number(utilizationRaw) === Number(chip.v) ? styles.quickChipActive : ""}`}
                    key={chip.v}
                    onClick={() => setUtilizationRaw(chip.v)}
                    type="button"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="lt-k">维护系数 K (联动场所清洁度)</ToolLabel>
              <input
                className="tool-input"
                id="lt-k"
                inputMode="decimal"
                max={1}
                min={0.1}
                onChange={(e) => setMaintenanceRaw(e.target.value)}
                step="0.05"
                type="number"
                value={maintenanceRaw}
              />
              <div className={styles.quickChipsRow}>
                {[
                  { v: "0.8", label: "0.8 清洁" },
                  { v: "0.7", label: "0.7 一般" },
                  { v: "0.6", label: "0.6 油烟/粉尘" },
                ].map((chip) => (
                  <button
                    className={`${styles.quickChip} ${Number(maintenanceRaw) === Number(chip.v) ? styles.quickChipActive : ""}`}
                    key={chip.v}
                    onClick={() => setMaintenanceRaw(chip.v)}
                    type="button"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="lt-power">单套灯具功率 P (W)</ToolLabel>
              <input
                className="tool-input"
                id="lt-power"
                inputMode="decimal"
                min={1}
                onChange={(e) => setFixturePowerRaw(e.target.value)}
                step="2"
                type="number"
                value={fixturePowerRaw}
              />
            </div>

            <div>
              <ToolLabel htmlFor="lt-efficacy">LED 整灯光效 η (lm/W)</ToolLabel>
              <input
                className="tool-input"
                id="lt-efficacy"
                inputMode="decimal"
                min={10}
                onChange={(e) => setEfficacyRaw(e.target.value)}
                step="5"
                type="number"
                value={efficacyRaw}
              />
              <div className={styles.quickChipsRow}>
                {[
                  { v: "100", label: "100 经济型" },
                  { v: "115", label: "115 商办主流" },
                  { v: "135", label: "135 高光效" },
                ].map((chip) => (
                  <button
                    className={`${styles.quickChip} ${Number(efficacyRaw) === Number(chip.v) ? styles.quickChipActive : ""}`}
                    key={chip.v}
                    onClick={() => setEfficacyRaw(chip.v)}
                    type="button"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToolLabel htmlFor="lt-count-override">自定义布灯盏数（留空=自动推荐）</ToolLabel>
              <input
                className="tool-input"
                id="lt-count-override"
                inputMode="numeric"
                min={1}
                onChange={(e) => setCustomCountRaw(e.target.value)}
                placeholder={
                  result.recommendedCount !== null
                    ? `自动推荐 ${result.recommendedCount} 盏`
                    : "自动推荐"
                }
                step="1"
                type="number"
                value={customCountRaw}
              />
            </div>
          </div>
        </div>

        <div className="tool-panel">
          <h3>照度估算与 LPD 校核</h3>
          <ResultMetricCard
            badge={`${activeMeta.roomName} · RI ${formatElectricianNumber(result.roomIndexRi ?? Number.NaN, 2)}`}
            label={customCountRaw.trim() ? "当前校验灯具盏数" : "推荐灯具盏数 N"}
            subMetrics={[
              {
                label: "计算维持照度 / 偏差",
                value:
                  result.actualIlluminanceLx !== null && result.deviationPct !== null
                    ? `${formatElectricianNumber(result.actualIlluminanceLx, 0)} lx (${result.deviationPct >= 0 ? "+" : ""}${formatElectricianNumber(result.deviationPct, 1)}%)`
                    : "—",
              },
              {
                label: "实际 LPD / 限值",
                value:
                  result.actualLpdWPerM2 !== null && result.effectiveLpdLimitWPerM2 !== null
                    ? `${formatElectricianNumber(result.actualLpdWPerM2, 2)} / ${formatElectricianNumber(result.effectiveLpdLimitWPerM2, 2)} W/m²`
                    : "—",
              },
              {
                label: "所需总光通量 / 总功率",
                value:
                  result.totalFluxLm !== null && result.totalPowerW !== null
                    ? `${result.totalFluxLm} lm / ${formatElectricianNumber(result.totalPowerW, 0)} W`
                    : "—",
              },
            ]}
            value={result.appliedCount !== null ? `${result.appliedCount} 盏` : "—"}
          />

          <AlertStack alerts={result.alerts} />
          <TierADisclaimer />

          <div className="tool-actions">
            <CopyButton text={copyText} />
            <RelatedToolLinks
              links={[
                { href: "/tools/ac-power-current", label: "交流功率与电流计算" },
                { href: "/tools/ip-selv-safety", label: "IP 防护等级与 SELV" },
              ]}
            />
          </div>
        </div>
      </div>

      <TierCStandardDetails
        formulas={[
          "室形指数：RI = (L × W) / [(L + W) × Hm]，其中 Hm = H安装 − H工作面",
          "利用系数法：Φ总 = (Em × A) / (U × K)，推荐盏数 N = ⌈Φ总 / (P单灯 × η)⌉",
          "计算照度与功率密度：Eav = (N × P单灯 × η × U × K) / A，LPD = (N × P单灯) / A",
        ]}
        references={[
          {
            code: "GB/T 50034-2024",
            clause: "第 4.1.5 条 / 第 5 章",
            note: "维持平均照度允许偏差调整为 0% ～ +20%（严禁负偏差），长期停留场所频闪效应可视度 SVM ≤ 1.3。",
          },
          {
            code: "GB 55015-2021",
            clause: "第 3.3.7 条",
            note: "照明功率密度（LPD）为强制性工程底线；RI ≤ 1 时允许限值增加不超过 20%；住宅按每户综合 ≤ 5.0 W/m² 控制。",
          },
        ]}
      />
    </div>
  );
}

// ============================================================================
// 2. 相序线色与接地规范（wiring-color-grounding）
// ============================================================================

type WiringTab = "colors" | "grounding";

function SwatchBadge({ item }: { item: WireColorItem }) {
  const style = item.swatchSecondaryHex
    ? {
        background: `repeating-linear-gradient(135deg, ${item.swatchHex} 0px, ${item.swatchHex} 6px, ${item.swatchSecondaryHex} 6px, ${item.swatchSecondaryHex} 12px)`,
      }
    : { background: item.swatchHex };
  return <span aria-hidden="true" className={styles.colorSwatch} style={style} />;
}

export function WiringColorGroundingTool() {
  const [activeTab, setActiveTab] = useState<WiringTab>("colors");
  const [topology, setTopology] = useState<GroundingTopologyId>("TN-C-S");
  const [ttPresetId, setTtPresetId] = useState<string | null>(TT_PRESETS[0].id);
  const [raRaw, setRaRaw] = useState(String(TT_PRESETS[0].data.groundingResistanceOhm));
  const [iaRaw, setIaRaw] = useState(String(TT_PRESETS[0].data.faultCurrentA));

  const activeTopologySpec = useMemo(
    () => GROUNDING_SYSTEMS.find((s) => s.id === topology) ?? GROUNDING_SYSTEMS[0],
    [topology],
  );

  const ttResult = useMemo(
    () =>
      validateTtGrounding({
        groundingResistanceOhm: parseField(raRaw),
        faultCurrentA: parseField(iaRaw),
      }),
    [raRaw, iaRaw],
  );

  const handleTtPreset = (preset: PresetItem<TtGroundingInput>) => {
    setTtPresetId(preset.id);
    setRaRaw(String(preset.data.groundingResistanceOhm));
    setIaRaw(String(preset.data.faultCurrentA));
  };

  const copyText = useMemo(() => {
    const colorSummary = AC_WIRE_COLORS.map(
      (c) => `${c.code}（${c.functionName}）：${c.colorLabel}`,
    ).join("；");
    const ttLine = ttResult.valid
      ? `TT 系统校验（RA = ${raRaw} Ω，Ia = ${iaRaw} A）：接触电压 ${formatElectricianNumber(ttResult.touchVoltageV ?? Number.NaN, 2)} V（${ttResult.compliant ? "满足 ≤ 50 V" : "超限危险！"}）`
      : "TT 系统校验：输入无效";
    return [
      `相序线色与接地规范速查（当前接地制式：${topology}）`,
      `交流线色：${colorSummary}`,
      `拓扑要点：${activeTopologySpec.strictRule}`,
      `绝缘电阻要求：500 V 兆欧表实测 ≥ 0.5 MΩ（GB 50303-2015）`,
      ttLine,
    ].join("\n");
  }, [topology, activeTopologySpec, ttResult, raRaw, iaRaw]);

  return (
    <div>
      <TierBHighVoltageBanner />

      <div className={styles.tabStrip} role="tablist" aria-label="相序线色与接地规范切换">
        <button
          aria-selected={activeTab === "colors"}
          className={`${styles.tabButton} ${activeTab === "colors" ? styles.tabButtonActive : ""}`}
          onClick={() => setActiveTab("colors")}
          role="tab"
          type="button"
        >
          交直流相序与线色规范
        </button>
        <button
          aria-selected={activeTab === "grounding"}
          className={`${styles.tabButton} ${activeTab === "grounding" ? styles.tabButtonActive : ""}`}
          onClick={() => setActiveTab("grounding")}
          role="tab"
          type="button"
        >
          接地拓扑 SVG、绝缘电阻与 TT 校验
        </button>
      </div>

      {activeTab === "colors" ? (
        <div className="tool-panel">
          <h3>交流三相 / 中性线 / 保护导体（PE）线色标准（GB/T 6995.2-2008 &amp; GB 50303-2015）</h3>
          <div className="resource-table-wrap">
            <table className="resource-table">
              <thead>
                <tr>
                  <th>代号</th>
                  <th>导体功能</th>
                  <th>国标规定线色</th>
                  <th>依据标准</th>
                  <th>施工强制边界</th>
                </tr>
              </thead>
              <tbody>
                {AC_WIRE_COLORS.map((item) => (
                  <tr key={item.code}>
                    <td>
                      <strong>{item.code}</strong>
                    </td>
                    <td>{item.functionName}</td>
                    <td>
                      <SwatchBadge item={item} />
                      {item.colorLabel}
                    </td>
                    <td>{item.standard}</td>
                    <td>{item.rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.sectionSpacer}>
            <h3>直流回路参考线色（GB/T 7947 / IEC 60445）</h3>
            <div className="resource-table-wrap">
              <table className="resource-table">
                <thead>
                  <tr>
                    <th>代号</th>
                    <th>功能</th>
                    <th>规定线色</th>
                    <th>依据标准</th>
                    <th>防混淆要求</th>
                  </tr>
                </thead>
                <tbody>
                  {DC_WIRE_COLORS.map((item) => (
                    <tr key={item.code}>
                      <td>
                        <strong>{item.code}</strong>
                      </td>
                      <td>{item.functionName}</td>
                      <td>
                        <SwatchBadge item={item} />
                        {item.colorLabel}
                      </td>
                      <td>{item.standard}</td>
                      <td>{item.rule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <div className="tool-panel">
            <h3>低压接地系统拓扑（TN-S / TN-C-S / TT）</h3>
            <div className={styles.segmentedRow}>
              {GROUNDING_SYSTEMS.map((sys) => (
                <button
                  className={`${styles.segButton} ${topology === sys.id ? styles.segButtonActive : ""}`}
                  key={sys.id}
                  onClick={() => setTopology(sys.id)}
                  type="button"
                >
                  {sys.id}
                </button>
              ))}
            </div>

            <GroundingDiagramSvg system={topology} />

            <div className={styles.alertStack}>
              <div className={`${styles.alertBox} ${styles.alertOk}`} role="status">
                <div>
                  <strong>{activeTopologySpec.title}：</strong>
                  {activeTopologySpec.structure} 阻值要求：{activeTopologySpec.resistanceLimit}。适用：{activeTopologySpec.application}
                </div>
              </div>
              <div className={`${styles.alertBox} ${styles.alertWarn}`} role="status">
                <div>
                  <strong>关键安全边界：</strong>
                  {activeTopologySpec.strictRule}
                </div>
              </div>
            </div>
          </div>

          <div className={`tool-workspace-grid ${styles.sectionSpacer}`}>
            <div className="tool-panel">
              <h3>TT 系统间接接触防护校验（RA · Ia ≤ 50 V）</h3>
              <PresetBar
                activeId={ttPresetId}
                label="TT 校验典型场景"
                onSelect={handleTtPreset}
                presets={TT_PRESETS}
              />
              <div className="field-grid">
                <div>
                  <ToolLabel htmlFor="tt-ra">独立接地极电阻 RA (Ω)</ToolLabel>
                  <input
                    className="tool-input"
                    id="tt-ra"
                    inputMode="decimal"
                    min={0.1}
                    onChange={(e) => {
                      setTtPresetId(null);
                      setRaRaw(e.target.value);
                    }}
                    step="0.5"
                    type="number"
                    value={raRaw}
                  />
                </div>
                <div>
                  <ToolLabel htmlFor="tt-ia">保护可靠动作电流 Ia (A)</ToolLabel>
                  <input
                    className="tool-input"
                    id="tt-ia"
                    inputMode="decimal"
                    min={0.01}
                    onChange={(e) => {
                      setTtPresetId(null);
                      setIaRaw(e.target.value);
                    }}
                    step="0.01"
                    type="number"
                    value={iaRaw}
                  />
                  <div className={styles.quickChipsRow}>
                    {[
                      { v: "0.03", label: "30 mA RCD" },
                      { v: "0.1", label: "100 mA RCD" },
                      { v: "0.3", label: "300 mA RCD" },
                      { v: "80", label: "80 A 无漏保" },
                    ].map((chip) => (
                      <button
                        className={`${styles.quickChip} ${Number(iaRaw) === Number(chip.v) ? styles.quickChipActive : ""}`}
                        key={chip.v}
                        onClick={() => {
                          setTtPresetId(null);
                          setIaRaw(chip.v);
                        }}
                        type="button"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="tool-panel">
              <h3>TT 接触电压校核结论</h3>
              <ResultMetricCard
                badge={ttResult.valid ? (ttResult.compliant ? "满足 ≤ 50 V" : "超限危险") : "输入无效"}
                label="预期接触电压 RA · Ia"
                subMetrics={[
                  { label: "允许接触电压上限", value: "≤ 50 V" },
                  {
                    label: "当前 Ia 允许最大 RA",
                    value:
                      ttResult.maxAllowedResistanceOhm !== null
                        ? `${formatElectricianNumber(ttResult.maxAllowedResistanceOhm, 2)} Ω`
                        : "—",
                  },
                  { label: "常规工程控制", value: "≤ 4 Ω + RCD" },
                ]}
                value={
                  ttResult.touchVoltageV !== null
                    ? `${formatElectricianNumber(ttResult.touchVoltageV, 2)} V`
                    : "—"
                }
              />
              <AlertStack alerts={ttResult.alerts} />
            </div>
          </div>

          <div className={`tool-panel ${styles.sectionSpacer}`}>
            <h3>接地电阻与 500 V 兆欧表绝缘电阻规范值</h3>
            <div className="resource-table-wrap">
              <table className="resource-table">
                <thead>
                  <tr>
                    <th>检验项目</th>
                    <th>国标规范限值</th>
                    <th>依据标准</th>
                    <th>现场测试要点</th>
                  </tr>
                </thead>
                <tbody>
                  {GROUNDING_INSULATION_STANDARDS.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.project}</strong>
                      </td>
                      <td>{item.limitLabel}</td>
                      <td>{item.standard}</td>
                      <td>{item.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="tool-actions">
        <CopyButton text={copyText} />
        <RelatedToolLinks
          links={[
            { href: "/tools/ip-selv-safety", label: "IP 防护等级与 SELV" },
            { href: "/tools/ac-power-current", label: "交流功率与电流计算" },
          ]}
        />
      </div>

      <TierCStandardDetails
        formulas={[
          "TT 系统间接接触防护：RA × Ia ≤ 50 V（RA 为外露导电部分接地极与 PE 线电阻之和，Ia 为 5 s 内可靠切断故障电流，配 RCD 时取额定动作电流 IΔn）",
          "绝缘电阻验收：送电前使用 500 V 兆欧表测相间及相对地绝缘电阻 ≥ 0.5 MΩ",
        ]}
        references={[
          {
            code: "GB/T 6995.2-2008 / GB 50303-2015",
            clause: "导线色标与交接试验",
            note: "规定 L1 黄 / L2 绿 / L3 红 / N 淡蓝 / PE 黄绿双色及 500 V 兆欧表 ≥ 0.5 MΩ 绝缘测试要求。",
          },
          {
            code: "GB 50054-2011 / GB 50169-2016",
            clause: "接地制式与 TT 防护",
            note: "TN-C-S 中 PEN 分开为 N 与 PE 后严禁再合并；TT 系统必须满足 RA · Ia ≤ 50 V 并装设 RCD。",
          },
        ]}
      />
    </div>
  );
}

// ============================================================================
// 3. IP 防护等级与 SELV 安全电压（ip-selv-safety）
// ============================================================================

export function IpSelvSafetyTool() {
  const [activePresetId, setActivePresetId] = useState<string | null>(IP_PRESETS[3].id); // IP65
  const [firstDigit, setFirstDigit] = useState<IpFirstDigit>(IP_PRESETS[3].data.first);
  const [secondDigit, setSecondDigit] = useState<IpSecondDigit>(IP_PRESETS[3].data.second);

  const decoded = useMemo(
    () => decodeIpRating(firstDigit, secondDigit),
    [firstDigit, secondDigit],
  );

  const handlePreset = (preset: PresetItem<IpPresetData>) => {
    setActivePresetId(preset.id);
    setFirstDigit(preset.data.first);
    setSecondDigit(preset.data.second);
  };

  const copyText = useMemo(
    () =>
      [
        `IP 防护等级解码：${decoded.code}（GB/T 4208-2017）`,
        `第一位（防固体异物/防触电）：${decoded.solidSummary}`,
        `第二位（防水进入）：${decoded.liquidSummary}`,
        `典型适用场景：${decoded.sceneSuggestion}`,
        decoded.nonBackwardCompatibleWater
          ? "特别提醒：IPX7/8/9 不向下兼容 IPX5/IPX6 喷水防护，兼顾时需多重标记（如 IPX5/IPX7）。"
          : "防水向下兼容：第二位 ≤ 6 时高等级向下兼容低等级。",
        "SELV 通用上限：干燥 AC ≤ 50 V / DC ≤ 120 V；潮湿 AC ≤ 25 V / DC ≤ 60 V；水下/金属容器 AC ≤ 12 V；二次侧严禁接地。",
      ].join("\n"),
    [decoded],
  );

  return (
    <div>
      <TierBHighVoltageBanner />

      <PresetBar
        activeId={activePresetId}
        label="典型强电与灯具场景预设（点击快速解码）"
        onSelect={handlePreset}
        presets={IP_PRESETS}
      />

      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <h3>GB/T 4208-2017 IP 特征数字交互选择</h3>
          <div>
            <ToolLabel>第一位特征数字：防固体异物与防触电（0–6 / X）</ToolLabel>
            <div className={styles.digitGrid}>
              {IP_FIRST_DIGITS.map((item) => (
                <button
                  className={`${styles.digitButton} ${firstDigit === item.digit ? styles.digitButtonActive : ""}`}
                  key={String(item.digit)}
                  onClick={() => {
                    setActivePresetId(null);
                    setFirstDigit(item.digit);
                  }}
                  type="button"
                >
                  <strong>{item.shortLabel}</strong>
                  <span>{item.digit === "X" ? "占位未考核" : `第 1 位 = ${item.digit}`}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.sectionSpacer}>
            <ToolLabel>第二位特征数字：防止水进入（0–9 / X）</ToolLabel>
            <div className={styles.digitGrid}>
              {IP_SECOND_DIGITS.map((item) => (
                <button
                  className={`${styles.digitButton} ${secondDigit === item.digit ? styles.digitButtonActive : ""}`}
                  key={String(item.digit)}
                  onClick={() => {
                    setActivePresetId(null);
                    setSecondDigit(item.digit);
                  }}
                  type="button"
                >
                  <strong>{item.shortLabel}</strong>
                  <span>
                    {item.digit === 7 || item.digit === 8 || item.digit === 9
                      ? "不兼容喷水"
                      : item.digit === "X"
                        ? "占位未考核"
                        : `第 2 位 = ${item.digit}`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="tool-panel">
          <h3>IP 防护解码结果与合规提示</h3>
          <ResultMetricCard
            badge="GB/T 4208-2017"
            label="当前组合防护等级"
            subMetrics={[
              { label: "防固体/防尘", value: decoded.solidSummary },
              { label: "防水等级定义", value: decoded.liquidSummary },
              { label: "典型施工场景", value: decoded.sceneSuggestion },
            ]}
            value={decoded.code}
          />
          <AlertStack alerts={decoded.alerts} />
        </div>
      </div>

      <div className={`tool-panel ${styles.sectionSpacer}`}>
        <h3>SELV 安全特低电压限值与隔离规范（GB 50054-2011 / GB/T 3805-2008）</h3>
        <div className="resource-table-wrap">
          <table className="resource-table">
            <thead>
              <tr>
                <th>使用环境分类</th>
                <th>交流有效值上限</th>
                <th>直流无纹波上限</th>
                <th>直接接触与隔离要求（二次侧严禁接地）</th>
              </tr>
            </thead>
            <tbody>
              {SELV_LIMITS.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.environment}</strong>
                  </td>
                  <td>{row.acLimit}</td>
                  <td>{row.dcLimit}</td>
                  <td>
                    {row.directProtectionNote} {row.isolationRule}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`tool-panel ${styles.sectionSpacer}`}>
        <h3>人体电击生理阈值与 RCD 动作上限（GB/T 13870.1-2022）</h3>
        <div className="resource-table-wrap">
          <table className="resource-table">
            <thead>
              <tr>
                <th>安全指标</th>
                <th>规范阈值</th>
                <th>依据标准</th>
                <th>工程安全意义</th>
              </tr>
            </thead>
            <tbody>
              {SHOCK_THRESHOLDS.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.indicator}</strong>
                  </td>
                  <td>{item.threshold}</td>
                  <td>{item.standard}</td>
                  <td>{item.engineeringMeaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="tool-actions">
        <CopyButton text={copyText} />
        <RelatedToolLinks
          links={[
            { href: "/tools/wiring-color-grounding", label: "相序线色与接地规范" },
            { href: "/tools/lighting-illuminance", label: "室内照明照度与 LPD 估算" },
          ]}
        />
      </div>

      <TierCStandardDetails
        formulas={[
          "IP 代码结构：IP + 第一位特征数字（0–6 防固体异物与接近危险部件） + 第二位特征数字（0–9 防水进入），未考核位记作 X",
          "多重水防护标记原则：IPX7/8（浸水）与 IPX9（高温高压喷水）不自动向下兼容 IPX5/6（喷水），同时需要防喷水与浸水须标示如 IPX5/IPX7",
        ]}
        references={[
          {
            code: "GB/T 4208-2017",
            clause: "外壳防护等级（IP 代码）",
            note: "等同 IEC 60529:2013；明确 IPX7/8/9 与 IPX5/6 属于不同试验机理，非天然向下兼容。",
          },
          {
            code: "GB 50054-2011 / GB/T 3805-2008 / GB/T 13870.1-2022",
            clause: "SELV 与电击效应",
            note: "干燥 AC 50 V / DC 120 V，潮湿免防护 AC 25 V / DC 60 V，水下/导电容器 AC 12 V；SELV 须由安全隔离变压器供电且二次侧严禁接地。",
          },
        ]}
      />
    </div>
  );
}
