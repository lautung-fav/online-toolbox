"use client";

import {
  ArrowLeft,
  ArrowRight,
  ArrowsLeftRight,
  BracketsCurly,
  Buildings,
  Calculator,
  ChartPieSlice,
  Circuitry,
  Clock,
  Code,
  Copy,
  FilePdf,
  FileText,
  Image as ImageIcon,
  Lightning,
  PlugsConnected,
  SquaresFour,
  ShieldCheck,
} from "@phosphor-icons/react";
import type { IconKey } from "@/data/types";

const icons = {
  all: SquaresFour,
  image: ImageIcon,
  code: Code,
  pdf: FilePdf,
  text: FileText,
  calculator: Calculator,
  brackets: BracketsCurly,
  arrows: ArrowsLeftRight,
  clock: Clock,
  copy: Copy,
  scissors: ArrowsLeftRight,
  percent: ChartPieSlice,
  calendar: Clock,
  circuitry: Circuitry,
  lightning: Lightning,
  plugs: PlugsConnected,
  buildings: Buildings,
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  shield: ShieldCheck,
} as const;

interface ToolIconProps {
  icon: IconKey;
  size?: number;
  weight?: "thin" | "light" | "regular" | "bold" | "fill" | "duotone";
  color?: string;
}

export function ToolIcon({ icon, size = 21, weight = "duotone", color }: ToolIconProps) {
  const Icon = icons[icon];
  return <Icon aria-hidden="true" color={color} size={size} weight={weight} />;
}
