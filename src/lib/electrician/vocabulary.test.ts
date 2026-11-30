import { describe, expect, it } from "vitest";
import { toolRegistry } from "@/lib/tool-registry";
import {
  CABLE_AMPACITY_PRESETS,
  CABLE_OD_CATALOG,
  CONDUIT_SPECS,
  CONDUIT_TRAY_PRESETS,
  TRAY_SPECS,
  VOLTAGE_DROP_PRESETS,
  solveCableAmpacity,
  solveConduitTrayFill,
  solveVoltageDrop,
} from "./cable";
import {
  AC_WIRE_COLORS,
  DC_WIRE_COLORS,
  GROUNDING_INSULATION_STANDARDS,
  GROUNDING_SYSTEMS,
  IP_FIRST_DIGITS,
  IP_PRESETS,
  IP_SECOND_DIGITS,
  LIGHTING_PRESETS,
  SELV_LIMITS,
  SHOCK_THRESHOLDS,
  TT_PRESETS,
  decodeIpRating,
  solveLightingIlluminance,
  validateTtGrounding,
} from "./lighting-safety";
import {
  AC_POWER_PRESETS,
  LOAD_DEMAND_PRESETS,
  POWER_FACTOR_PRESETS,
  solveAcPowerCurrent,
  solveLoadDemandSummary,
  solvePowerFactorCompensation,
} from "./power";
import {
  BREAKER_PRESETS,
  MOTOR_STAR_DELTA_PRESETS,
  SWITCH_TOPOLOGIES,
  evaluateSwitchWiring,
  solveBreakerRcdSelection,
  solveMotorStarDelta,
} from "./protection-motor";

const AVOIDED_ELECTRICIAN_TERMS = [
  "平方线",
  "线号",
  "美标线径",
  "最大安全电流",
  "额定保证电流",
  "零地混称",
  "共用回线",
  "设计依据",
  "合规证明",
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

describe("Electrician public domain vocabulary guard", () => {
  it("keeps catalog public metadata and exported presets, tables, and solver outputs free of GLOSSARY.md avoided terms", () => {
    const catalogVisible = toolRegistry
      .byCategory("electrician")
      .map((tool) => ({
        slug: tool.slug,
        title: tool.title,
        shortTitle: tool.shortTitle,
        description: tool.description,
        seoTitle: tool.seoTitle,
        seoDescription: tool.seoDescription,
      }));
    const samples: unknown[] = [
      catalogVisible,
      AC_POWER_PRESETS,
      LOAD_DEMAND_PRESETS,
      POWER_FACTOR_PRESETS,
      CABLE_AMPACITY_PRESETS,
      VOLTAGE_DROP_PRESETS,
      CONDUIT_TRAY_PRESETS,
      CONDUIT_SPECS,
      TRAY_SPECS,
      CABLE_OD_CATALOG,
      BREAKER_PRESETS,
      MOTOR_STAR_DELTA_PRESETS,
      SWITCH_TOPOLOGIES,
      LIGHTING_PRESETS,
      AC_WIRE_COLORS,
      DC_WIRE_COLORS,
      GROUNDING_SYSTEMS,
      GROUNDING_INSULATION_STANDARDS,
      TT_PRESETS,
      IP_FIRST_DIGITS,
      IP_SECOND_DIGITS,
      IP_PRESETS,
      SELV_LIMITS,
      SHOCK_THRESHOLDS,
      ...AC_POWER_PRESETS.map((preset) => solveAcPowerCurrent(preset.data)),
      ...LOAD_DEMAND_PRESETS.map((preset) =>
        solveLoadDemandSummary(preset.data)
      ),
      ...POWER_FACTOR_PRESETS.map((preset) =>
        solvePowerFactorCompensation(preset.data)
      ),
      ...CABLE_AMPACITY_PRESETS.map((preset) =>
        solveCableAmpacity(preset.data)
      ),
      solveCableAmpacity({
        ...CABLE_AMPACITY_PRESETS[0].data,
        material: "aluminum",
        mode: "by-size",
        sizeMm2: 6,
      }),
      ...VOLTAGE_DROP_PRESETS.map((preset) => solveVoltageDrop(preset.data)),
      ...CONDUIT_TRAY_PRESETS.map((preset) =>
        solveConduitTrayFill(preset.data)
      ),
      ...BREAKER_PRESETS.map((preset) => solveBreakerRcdSelection(preset.data)),
      ...MOTOR_STAR_DELTA_PRESETS.map((preset) =>
        solveMotorStarDelta(preset.data)
      ),
      ...SWITCH_TOPOLOGIES.map((topo) =>
        evaluateSwitchWiring({
          topology: topo.id,
          s1Top: true,
          s2Top: true,
          midCross: false,
          s1BTop: true,
          s2BTop: true,
          faultNeutralSwitched: false,
        })
      ),
      evaluateSwitchWiring({
        topology: "two-way-1gang",
        s1Top: true,
        s2Top: false,
        midCross: false,
        s1BTop: true,
        s2BTop: true,
        faultNeutralSwitched: true,
      }),
      ...LIGHTING_PRESETS.map((preset) =>
        solveLightingIlluminance(preset.data.input)
      ),
      solveLightingIlluminance({
        ...LIGHTING_PRESETS[7].data.input,
        efficacyLmPerW: 50,
      }),
      ...TT_PRESETS.map((preset) => validateTtGrounding(preset.data)),
      ...IP_PRESETS.map((preset) =>
        decodeIpRating(preset.data.first, preset.data.second)
      ),
      decodeIpRating(6, 8),
    ];

    const violations: string[] = [];
    for (const text of collectStrings(samples)) {
      for (const term of AVOIDED_ELECTRICIAN_TERMS) {
        if (text.includes(term)) {
          violations.push(`"${term}" in: ${text}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
