"use client";

import type { ToolExecutorId } from "@/data/types";
import { DeveloperTools } from "./tools/developer-tools";
import { ImageTools } from "./tools/image-tools";
import { LifeTools } from "./tools/life-tools";
import { PdfTools } from "./tools/pdf-tools";
import { TextTools } from "./tools/text-tools";
import { CatalogFallback } from "./tools/catalog-fallback";
import { CssTools } from "./tools/css-tools";
import { EXPANDED_TOOL_IDS, ExpandedTextTools } from "./tools/expanded-text-tools";
import { FinanceTools } from "./tools/finance-tools";
import { ResourceTools } from "./tools/resource-tools";
import { ExpandedImagePdfTools } from "./tools/expanded-image-pdf-tools";
import { ExpandedMediaChineseTools } from "./tools/expanded-media-chinese-tools";
import { ExtraDeveloperTools } from "./tools/extra-developer-tools";
import { ExtraChineseLifeTools } from "./tools/extra-chinese-life-tools";
import { ExtraPdfImageTools } from "./tools/extra-pdf-image-tools";
import { ExtraFinanceTools } from "./tools/extra-finance-tools";
import { ExtraAudioTools } from "./tools/extra-audio-tools";
import { ExtraLifeLightTools } from "./tools/extra-life-light-tools";
import { ExtraLocalTools } from "./tools/extra-local-tools";
import { EE_TOOL_IDS, EETools } from "./tools/ee-tools";
import { ToolSurface } from "./tools/shared";

const cssToolIds = new Set(["css-gradient", "css-shadow", "css-bezier", "css-radius", "css-clip-path", "css-flexbox"]);
const financeToolIds = new Set(["calculator", "unit", "age-calc", "numcn", "compound", "mortgage", "car-loan", "consumer-loan", "loan-rate", "fire-calc", "discount", "final-price", "aa-split", "vat-split", "margin-calc", "roi-calc", "job-worth", "floor-material-calc", "tile-material-calc", "paint-material-calc", "wallpaper-calc", "shoe-size", "clothing-size"]);
const resourceToolIds = new Set(["cn-mirrors", "cn-dns", "http-headers", "cn-ntp", "ports", "llm-api"]);
const imagePdfToolIds = new Set(["image-crop", "placeholder", "color", "img-watermark", "grid-cut", "long-image", "img-to-pdf", "pdf-page-number"]);
const mediaToolIds = new Set(["subtitle-convert", "audio-trim", "audio-volume", "audio-fade", "world-clock", "typing-speed", "memory-match", "draw", "decision-wheel", "timer", "pomodoro", "password", "ascii-table", "hanzi-pinyin"]);
const extraDeveloperToolIds = new Set(["diff", "schema-validator", "cron", "regex-railroad", "md2wechat", "md-editor", "code-format", "hex-text", "llm-token", "xml", "ua-parse", "ip-tools", "og-preview", "emoji-search", "gitignore", "docker-run-compose"]);
const extraChineseLifeToolIds = new Set(["zh-convert", "hanzi-stroke", "copybook", "poetry", "wubi", "notes", "teleprompter", "metronome", "radix-calc", "calendar", "group-split", "id-card", "pet-age", "garbage-sort", "handheld-banner"]);
const extraPdfImageToolIds = new Set(["pdf-to-text", "pdf-edit", "pdf-watermark", "pdf-compress", "pdf-diff", "photo-info", "exif-clean", "image-mosaic", "img-to-ascii", "favicon-generator"]);
const extraFinanceToolIds = new Set(["mortgage-prepay", "rent-vs-buy", "lying-flat", "tax-calc", "si-fund", "retire", "severance-calc", "currency", "currency-rank", "travel-price-scale", "asset-level", "asset-liability", "purchasing-power-ancient", "ipo-quota", "ipo-win-check", "avg-down", "shop-payback", "surtax", "house-tax"]);
const extraAudioToolIds = new Set(["audio-convert", "audio-merge", "audio-split", "audio-tempo", "video-compress", "video-audio-extract"]);
const extraLifeLightToolIds = new Set(["todo", "phone-location", "district", "paper", "ruler", "protractor", "id-card-print", "pet-missing-poster", "mouse-trainer", "keyboard-trainer", "chess-openings"]);
const extraLocalToolIds = new Set(["hex-viewer", "hex-frame", "yaml-csv-xml", "har-viewer", "bson-format", "protobuf-decoder", "jwt-sign", "jwt-verify", "totp", "relative-calc", "purine", "dead-pixel", "sticky-board", "whiteboard", "photo-collage", "pay-qr-merge", "id-photo", "file-rename", "svg-edit", "mermaid", "markmap", "latex-math", "resume", "comic-pack", "vocab-test", "coca-rank", "coca-text", "coca-list"]);
const expandedTextToolIds = new Set<string>(EXPANDED_TOOL_IDS);
expandedTextToolIds.add("json");
const eeToolIds = new Set<string>(EE_TOOL_IDS);

export function ToolWorkspace({ executor, title, description, toolId, category }: { executor: ToolExecutorId; title: string; description: string; toolId: string; category: string }) {
  let content: React.ReactNode = <CatalogFallback category={category} title={title} />;
  if (resourceToolIds.has(toolId)) content = <ResourceTools toolId={toolId as Parameters<typeof ResourceTools>[0]["toolId"]} />;
  else if (imagePdfToolIds.has(toolId)) content = <ExpandedImagePdfTools toolId={toolId} />;
  else if (mediaToolIds.has(toolId)) content = <ExpandedMediaChineseTools toolId={toolId} />;
  else if (extraDeveloperToolIds.has(toolId)) content = <ExtraDeveloperTools toolId={toolId} />;
  else if (extraChineseLifeToolIds.has(toolId)) content = <ExtraChineseLifeTools toolId={toolId} />;
  else if (extraPdfImageToolIds.has(toolId)) content = <ExtraPdfImageTools toolId={toolId} />;
  else if (extraFinanceToolIds.has(toolId)) content = <ExtraFinanceTools toolId={toolId} />;
  else if (extraAudioToolIds.has(toolId)) content = <ExtraAudioTools toolId={toolId} />;
  else if (extraLifeLightToolIds.has(toolId)) content = <ExtraLifeLightTools toolId={toolId} />;
  else if (extraLocalToolIds.has(toolId)) content = <ExtraLocalTools toolId={toolId} />;
  else if (expandedTextToolIds.has(toolId)) content = <ExpandedTextTools toolId={toolId} />;
  else if (cssToolIds.has(toolId)) content = <CssTools toolId={toolId as Parameters<typeof CssTools>[0]["toolId"]} />;
  else if (financeToolIds.has(toolId)) content = <FinanceTools toolId={toolId} />;
  else if (eeToolIds.has(toolId)) content = <EETools toolId={toolId} />;
  else {
    switch (executor) {
      case "json-formatter":
      case "base64":
      case "word-count":
        content = <TextTools executor={executor as "json-formatter" | "base64" | "word-count"} />;
        break;
      case "image-compress":
      case "image-resize":
      case "image-convert":
        content = <ImageTools executor={executor as "image-compress" | "image-resize" | "image-convert"} />;
        break;
      case "uuid-generator":
      case "timestamp-converter":
      case "regex-tester":
        content = <DeveloperTools executor={executor as "uuid-generator" | "timestamp-converter" | "regex-tester"} />;
        break;
      case "pdf-merge":
      case "pdf-split":
      case "pdf-to-image":
        content = <PdfTools executor={executor as "pdf-merge" | "pdf-split" | "pdf-to-image"} />;
        break;
      case "percentage":
      case "bmi":
      case "date-calculator":
        content = <LifeTools executor={executor as "percentage" | "bmi" | "date-calculator"} />;
        break;
    }
  }
  return <ToolSurface description={description} title={title}>{content}</ToolSurface>;
}
