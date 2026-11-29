"use client";

import type { ComponentType } from "react";
import {
  CableAmpacityTool,
  ConduitTrayFillTool,
  VoltageDropTool,
} from "./electrician/cable-tools";
import {
  IpSelvSafetyTool,
  LightingIlluminanceTool,
  WiringColorGroundingTool,
} from "./electrician/lighting-safety-tools";
import {
  AcPowerCurrentTool,
  LoadDemandSummaryTool,
  PowerFactorCompensationTool,
} from "./electrician/power-tools";
import {
  BreakerRcdSelectorTool,
  MotorStarDeltaTool,
  TwoWaySwitchWiringTool,
} from "./electrician/protection-motor-tools";

const ELECTRICIAN_TOOL_COMPONENTS: Readonly<Record<string, ComponentType>> = {
  "ac-power-current": AcPowerCurrentTool,
  "load-demand-summary": LoadDemandSummaryTool,
  "power-factor-compensation": PowerFactorCompensationTool,
  "cable-ampacity": CableAmpacityTool,
  "voltage-drop": VoltageDropTool,
  "conduit-tray-fill": ConduitTrayFillTool,
  "breaker-rcd-selector": BreakerRcdSelectorTool,
  "motor-star-delta": MotorStarDeltaTool,
  "two-way-switch-wiring": TwoWaySwitchWiringTool,
  "lighting-illuminance": LightingIlluminanceTool,
  "wiring-color-grounding": WiringColorGroundingTool,
  "ip-selv-safety": IpSelvSafetyTool,
};

export function ElectricianTools({ toolId }: { toolId: string }) {
  const ToolComponent = ELECTRICIAN_TOOL_COMPONENTS[toolId];
  return ToolComponent ? <ToolComponent /> : null;
}
