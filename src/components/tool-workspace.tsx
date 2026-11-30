"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { ActiveToolExecutorId, ToolExecutorId } from "@/data/types";
import { CatalogFallback } from "./tools/catalog-fallback";
import { CssTools } from "./tools/css-tools";
import { EETools } from "./tools/ee-tools";
import { ExpandedImagePdfTools } from "./tools/expanded-image-pdf-tools";
import { ExpandedMediaChineseTools } from "./tools/expanded-media-chinese-tools";
import { ExpandedTextTools } from "./tools/expanded-text-tools";
import { ExtraAudioTools } from "./tools/extra-audio-tools";
import { ExtraChineseLifeTools } from "./tools/extra-chinese-life-tools";
import { ExtraDeveloperTools } from "./tools/extra-developer-tools";
import { ExtraFinanceTools } from "./tools/extra-finance-tools";
import { ExtraLifeLightTools } from "./tools/extra-life-light-tools";
import { ExtraLocalTools } from "./tools/extra-local-tools";
import { ExtraPdfImageTools } from "./tools/extra-pdf-image-tools";
import { FinanceTools } from "./tools/finance-tools";
import { ImageTools } from "./tools/image-tools";
import { LifeTools } from "./tools/life-tools";
import { PdfTools } from "./tools/pdf-tools";
import { ResourceTools } from "./tools/resource-tools";
import { ToolSurface } from "./tools/shared";
import { TextTools } from "./tools/text-tools";

const ElectricianTools = dynamic<{ toolId: string }>(
  () => import("./tools/electrician-tools").then((mod) => mod.ElectricianTools),
);
const ElectricalTools = dynamic<{ toolId: string }>(
  () => import("./tools/electrical-tools").then((mod) => mod.ElectricalTools),
);

const EXECUTOR_GROUPS: Record<ActiveToolExecutorId, ComponentType<{ toolId: string }>> = {
  text: TextTools,
  image: ImageTools,
  pdf: PdfTools,
  life: LifeTools,
  css: CssTools,
  finance: FinanceTools,
  ee: EETools,
  electrician: ElectricianTools,
  electrical: ElectricalTools,
  "expanded-text": ExpandedTextTools,
  "expanded-image-pdf": ExpandedImagePdfTools,
  "expanded-media-chinese": ExpandedMediaChineseTools,
  resource: ResourceTools,
  "extra-developer": ExtraDeveloperTools,
  "extra-chinese-life": ExtraChineseLifeTools,
  "extra-pdf-image": ExtraPdfImageTools,
  "extra-finance": ExtraFinanceTools,
  "extra-audio": ExtraAudioTools,
  "extra-life-light": ExtraLifeLightTools,
  "extra-local": ExtraLocalTools,
};

export function ToolWorkspace({ executor, title, description, toolId, category }: { executor: ToolExecutorId; title: string; description: string; toolId: string; category: string }) {
  const ActiveTools = executor === "catalog" ? null : EXECUTOR_GROUPS[executor];
  const content = ActiveTools ? <ActiveTools toolId={toolId} /> : <CatalogFallback category={category} title={title} />;
  return <ToolSurface description={description} title={title}>{content}</ToolSurface>;
}
