import { describe, expect, it } from "vitest";
import { toolRegistry } from "@/lib/tool-registry";
import {
  BINOMIAL_DEMAND_PRESETS,
  POWER_LOAD_PRESETS,
  TRANSFORMER_CATALOG,
  TRANSFORMER_SIZING_PRESETS,
  solveBinomialDemandLoad,
  solvePowerLoadClassification,
  solveTransformerSizingLoss,
} from "./load-transformer";
import {
  BATTERY_BACKUP_PRESETS,
  BATTERY_CURVE_PROHIBITION_NOTICE,
  BATTERY_DLT5044_BOUNDARY_NOTE,
  DIESEL_GENERATOR_PRESETS,
  MOTOR_STARTING_METHOD_TABLE,
  UPS_EPS_PRESETS,
  solveBatteryBackupSizing,
  solveDieselGeneratorSizing,
  solveUpsEpsSizing,
} from "./emergency-power";
import {
  LV_EARTH_FAULT_PRESETS,
  SHORT_CIRCUIT_PRESETS,
  THERMAL_C_TABLE,
  THERMAL_STABILITY_PRESETS,
  solveLvEarthFaultLoop,
  solveShortCircuitCurrent,
  solveThermalStabilitySizing,
} from "./short-circuit";
import {
  GROUNDING_PRESETS,
  GROUNDING_SCENARIO_LIMITS,
  HARMONIC_FILTER_PRESETS,
  HARMONIC_TABLE1_VOLTAGE_LIMITS,
  HARMONIC_TABLE2_038KV_LIMITS,
  HARMONIC_TABLE2_10KV_ODD_LIMITS,
  LIGHTNING_CLASS_PARAMETERS,
  LIGHTNING_PRESETS,
  PARALLEL_ETA_TABLE,
  solveGroundingResistance,
  solveHarmonicReactorFilter,
  solveLightningRollingSphere,
} from "./lightning-harmonic";

const AVOIDED_ELECTRICAL_TERMS = [
  // GLOSSARY.md 供配电系统 / 工程估算规避词
  "35kV 以上高压输变电",
  "电网潮流仿真",
  "继保定值整定",
  "正式计算书",
  "审图依据",
  "施工图签章",
  "合规证明",
  // electrician 专属/规避词（防止跨分类污染）
  "施工估算",
  "平方线",
  "线号",
  "美标线径",
  "最大安全电流",
  "额定保证电流",
  "零地混称",
  "共用回线",
  "设计依据",
  "验收标准",
  "弱电",
  "高压电",
  "电力设计院计算",
] as const;

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const entry of Object.values(value)) collectStrings(entry, out);
  }
  return out;
}

describe("Electrical public domain vocabulary guard", () => {
  it("keeps catalog metadata, presets, tables, and solver outputs free of GLOSSARY.md & electrician avoided terms", () => {
    const catalogVisible = toolRegistry
      .byCategory("electrical")
      .map((tool) => ({
        slug: tool.slug,
        title: tool.title,
        shortTitle: tool.shortTitle,
        description: tool.description,
        keywords: tool.keywords,
        seoTitle: tool.seoTitle,
        seoDescription: tool.seoDescription,
      }));
    expect(catalogVisible).toHaveLength(12);

    const samples: unknown[] = [
      catalogVisible,
      POWER_LOAD_PRESETS,
      BINOMIAL_DEMAND_PRESETS,
      TRANSFORMER_SIZING_PRESETS,
      TRANSFORMER_CATALOG,
      ...POWER_LOAD_PRESETS.map((preset) =>
        solvePowerLoadClassification(preset.data)
      ),
      solvePowerLoadClassification({
        loadGrade: "special",
        circuitConfig: "single-circuit",
        switchingMode: "manual",
        emergencyStandbyIsolation: "shared-bus-non-emergency",
        sharedFireDieselMode: "mixed-without-shedding",
        overloadProtectionTripsDirectly: true,
      }),
      ...BINOMIAL_DEMAND_PRESETS.map((preset) =>
        solveBinomialDemandLoad(preset.data)
      ),
      solveBinomialDemandLoad({
        simultaneityFactor: 0.9,
        targetPowerFactor: 0.92,
        primaryMethod: "binomial",
        groups: [],
      }),
      ...TRANSFORMER_SIZING_PRESETS.map((preset) =>
        solveTransformerSizingLoss(preset.data)
      ),
      solveTransformerSizingLoss({
        ...TRANSFORMER_SIZING_PRESETS[0].data,
        selectedCapacityKva: 750,
      }),
      solveTransformerSizingLoss({
        ...TRANSFORMER_SIZING_PRESETS[0].data,
        series: "S20",
        selectedCapacityKva: 2500,
      }),
      solveTransformerSizingLoss({
        ...TRANSFORMER_SIZING_PRESETS[0].data,
        series: "SCB14",
        selectedCapacityKva: 63,
      }),
      SHORT_CIRCUIT_PRESETS,
      LV_EARTH_FAULT_PRESETS,
      THERMAL_STABILITY_PRESETS,
      THERMAL_C_TABLE,
      ...SHORT_CIRCUIT_PRESETS.map((preset) =>
        solveShortCircuitCurrent(preset.data)
      ),
      solveShortCircuitCurrent({
        ...SHORT_CIRCUIT_PRESETS[0].data,
        upstreamMva: 0,
      }),
      ...LV_EARTH_FAULT_PRESETS.map((preset) =>
        solveLvEarthFaultLoop(preset.data)
      ),
      solveLvEarthFaultLoop({
        ...LV_EARTH_FAULT_PRESETS[1].data,
        earthingSystem: "TN-C-S",
        peSizeMm2: 6,
      }),
      solveLvEarthFaultLoop({
        ...LV_EARTH_FAULT_PRESETS[3].data,
        raOhm: 120,
        rcdIdnMa: 500,
      }),
      ...THERMAL_STABILITY_PRESETS.map((preset) =>
        solveThermalStabilitySizing(preset.data)
      ),
      solveThermalStabilitySizing({
        ...THERMAL_STABILITY_PRESETS[0].data,
        durationS: 6,
      }),
      solveThermalStabilitySizing({
        ...THERMAL_STABILITY_PRESETS[0].data,
        material: "aluminum",
        insulation: "mineral-pvc",
      }),
      UPS_EPS_PRESETS,
      BATTERY_BACKUP_PRESETS,
      DIESEL_GENERATOR_PRESETS,
      MOTOR_STARTING_METHOD_TABLE,
      BATTERY_CURVE_PROHIBITION_NOTICE,
      BATTERY_DLT5044_BOUNDARY_NOTE,
      ...UPS_EPS_PRESETS.map((preset) => solveUpsEpsSizing(preset.data)),
      solveUpsEpsSizing({
        ...UPS_EPS_PRESETS[3].data,
        epsMotorStartingMultiplier: 6,
      }),
      ...BATTERY_BACKUP_PRESETS.map((preset) =>
        solveBatteryBackupSizing(preset.data)
      ),
      solveBatteryBackupSizing({
        ...BATTERY_BACKUP_PRESETS[0].data,
        ambientTempC: 35,
      }),
      ...DIESEL_GENERATOR_PRESETS.map((preset) =>
        solveDieselGeneratorSizing(preset.data)
      ),
      solveDieselGeneratorSizing({
        ...DIESEL_GENERATOR_PRESETS[1].data,
        hasElevator: false,
      }),
      LIGHTNING_PRESETS,
      LIGHTNING_CLASS_PARAMETERS,
      GROUNDING_PRESETS,
      GROUNDING_SCENARIO_LIMITS,
      PARALLEL_ETA_TABLE,
      HARMONIC_FILTER_PRESETS,
      HARMONIC_TABLE1_VOLTAGE_LIMITS,
      HARMONIC_TABLE2_038KV_LIMITS,
      HARMONIC_TABLE2_10KV_ODD_LIMITS,
      ...LIGHTNING_PRESETS.map((preset) =>
        solveLightningRollingSphere(preset.data)
      ),
      solveLightningRollingSphere({
        ...LIGHTNING_PRESETS[0].data,
        protectedHeightM: 60,
      }),
      solveLightningRollingSphere({
        ...LIGHTNING_PRESETS[1].data,
        rodSpacingM: 120,
      }),
      ...GROUNDING_PRESETS.map((preset) =>
        solveGroundingResistance(preset.data)
      ),
      solveGroundingResistance({
        ...GROUNDING_PRESETS[0].data,
        soilResistivityOhmM: 600,
      }),
      ...HARMONIC_FILTER_PRESETS.map((preset) =>
        solveHarmonicReactorFilter(preset.data)
      ),
      solveHarmonicReactorFilter({
        ...HARMONIC_FILTER_PRESETS[1].data,
        reactanceRatePreset: "6",
      }),
      solveHarmonicReactorFilter({
        ...HARMONIC_FILTER_PRESETS[2].data,
        harmonicOrder: 4,
      }),
    ];

    const violations: string[] = [];
    for (const text of collectStrings(samples)) {
      for (const term of AVOIDED_ELECTRICAL_TERMS) {
        if (text.includes(term)) {
          violations.push(`"${term}" in: ${text}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
