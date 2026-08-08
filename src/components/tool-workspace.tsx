"use client";

import type { ToolExecutorId } from "@/data/types";
import { DeveloperTools } from "./tools/developer-tools";
import { ImageTools } from "./tools/image-tools";
import { LifeTools } from "./tools/life-tools";
import { PdfTools } from "./tools/pdf-tools";
import { TextTools } from "./tools/text-tools";
import { ToolSurface } from "./tools/shared";

export function ToolWorkspace({ executor, title, description }: { executor: ToolExecutorId; title: string; description: string }) {
  let content: React.ReactNode;
  switch (executor) {
    case "json-formatter":
    case "base64":
    case "word-count":
      content = <TextTools executor={executor} />;
      break;
    case "image-compress":
    case "image-resize":
    case "image-convert":
      content = <ImageTools executor={executor} />;
      break;
    case "uuid-generator":
    case "timestamp-converter":
    case "regex-tester":
      content = <DeveloperTools executor={executor} />;
      break;
    case "pdf-merge":
    case "pdf-split":
    case "pdf-to-image":
      content = <PdfTools executor={executor} />;
      break;
    case "percentage":
    case "bmi":
    case "date-calculator":
      content = <LifeTools executor={executor} />;
      break;
  }
  return <ToolSurface description={description} title={title}>{content}</ToolSurface>;
}
