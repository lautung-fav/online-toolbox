import { expandedCategorySeeds, expandedToolSeeds } from "./expanded-tool-seeds";
import type { IconKey, ToolDefinition, ToolExecutorId } from "./types";

const categoryLabels = new Map(expandedCategorySeeds.map((category) => [category.id, category.label]));

const categoryIcons: Record<string, IconKey> = {
  nav: "code",
  pdf: "pdf",
  image: "image",
  media: "arrows",
  dev: "code",
  chinese: "text",
  life: "calculator",
  finance: "percent",
  css: "brackets",
  ee: "circuitry",
  puzzle: "all",
};

const categoryColors: Record<string, string> = {
  nav: "#1768ee",
  pdf: "#e6495b",
  image: "#1266f5",
  media: "#8b5cf6",
  dev: "#46556b",
  chinese: "#b7791f",
  life: "#00a889",
  finance: "#d97706",
  css: "#6657d9",
  ee: "#0891b2",
  puzzle: "#e05a33",
};

const implementedExecutors: Record<string, ToolExecutorId> = {
  json: "json-formatter",
  base64: "base64",
  "image-compress": "image-compress",
  "image-convert": "image-convert",
  "pdf-merge": "pdf-merge",
  "pdf-split": "pdf-split",
  "pdf-to-img": "pdf-to-image",
  bmi: "bmi",
  "time-calc": "date-calculator",
};

const expandedTextExecutors = new Set([
  "ndjson", "json-diff", "json-to-schema", "schema-to-ts", "url-encode", "url-parse", "unicode", "wordcount", "text-dedup", "morse", "case-convert", "hash", "uuid-gen", "timestamp", "jwt", "regex", "regex-pro", "base64-file", "mock-data", "ascii-table", "chmod-calc", "snowflake", "http-ref",
]);

const extraDeveloperExecutors = new Set(["diff", "schema-validator", "cron", "regex-railroad", "md2wechat", "md-editor", "code-format", "hex-text", "llm-token", "xml", "ua-parse", "ip-tools", "og-preview", "emoji-search", "gitignore", "docker-run-compose"]);
const extraChineseLifeExecutors = new Set(["zh-convert", "hanzi-stroke", "copybook", "poetry", "wubi", "notes", "teleprompter", "metronome", "radix-calc", "calendar", "group-split", "id-card", "pet-age", "garbage-sort", "handheld-banner"]);
const mediaExecutors = new Set(["subtitle-convert", "audio-trim", "audio-volume", "audio-fade", "world-clock", "typing-speed", "memory-match", "draw", "decision-wheel", "timer", "pomodoro", "password", "ascii-table", "hanzi-pinyin"]);
const imagePdfExecutors = new Set(["image-crop", "placeholder", "color", "img-watermark", "grid-cut", "long-image", "img-to-pdf", "pdf-page-number"]);
const resourceExecutors = new Set(["cn-mirrors", "cn-dns", "http-headers", "cn-ntp", "ports", "llm-api"]);
const extraPdfImageExecutors = new Set(["pdf-to-text", "pdf-edit", "pdf-watermark", "pdf-compress", "pdf-diff", "photo-info", "exif-clean", "image-mosaic", "img-to-ascii", "favicon-generator"]);
const extraFinanceExecutors = new Set(["mortgage-prepay", "rent-vs-buy", "lying-flat", "tax-calc", "si-fund", "retire", "severance-calc", "currency", "currency-rank", "travel-price-scale", "asset-level", "asset-liability", "purchasing-power-ancient", "ipo-quota", "ipo-win-check", "avg-down", "shop-payback", "surtax", "house-tax"]);
const extraAudioExecutors = new Set(["audio-convert", "audio-merge", "audio-split", "audio-tempo", "video-compress", "video-audio-extract"]);
const extraLifeLightExecutors = new Set(["todo", "phone-location", "district", "paper", "ruler", "protractor", "id-card-print", "pet-missing-poster", "mouse-trainer", "keyboard-trainer", "chess-openings"]);
const extraLocalExecutors = new Set(["hex-viewer", "hex-frame", "yaml-csv-xml", "har-viewer", "bson-format", "protobuf-decoder", "jwt-sign", "jwt-verify", "totp", "relative-calc", "purine", "dead-pixel", "sticky-board", "whiteboard", "photo-collage", "pay-qr-merge", "id-photo", "file-rename", "svg-edit", "mermaid", "markmap", "latex-math", "resume", "comic-pack", "vocab-test", "coca-rank", "coca-text", "coca-list"]);

const cssExecutors = new Set(["css-gradient", "css-shadow", "css-bezier", "css-radius", "css-clip-path", "css-flexbox"]);
const financeExecutors = new Set(["calculator", "unit", "age-calc", "numcn", "compound", "mortgage", "car-loan", "consumer-loan", "loan-rate", "fire-calc", "discount", "final-price", "aa-split", "vat-split", "margin-calc", "roi-calc", "job-worth", "floor-material-calc", "tile-material-calc", "paint-material-calc", "wallpaper-calc", "shoe-size", "clothing-size"]);
const eeExecutors = new Set(["ohms-law", "voltage-divider", "led-resistor", "resistor-color-code", "e-series", "energy-storage", "rc-time-constant", "reactance-resonance", "timer-555", "pcb-trace-width", "awg-wire-gauge", "bigint-calc", "bitwise-ops", "ieee754-inspect", "html-entities", "http-status-codes", "ee-formulas"]);

function executorFor(slug: string): ToolExecutorId {
  if (implementedExecutors[slug]) return implementedExecutors[slug];
  if (expandedTextExecutors.has(slug) || extraDeveloperExecutors.has(slug) || extraChineseLifeExecutors.has(slug) || mediaExecutors.has(slug) || imagePdfExecutors.has(slug) || resourceExecutors.has(slug) || extraPdfImageExecutors.has(slug) || extraFinanceExecutors.has(slug) || extraAudioExecutors.has(slug) || extraLifeLightExecutors.has(slug) || extraLocalExecutors.has(slug) || cssExecutors.has(slug) || financeExecutors.has(slug) || eeExecutors.has(slug)) return slug;
  return `catalog:${slug}`;
}

function coverageFor(slug: string): ToolDefinition["coverage"] {
  if (implementedExecutors[slug] || cssExecutors.has(slug) || financeExecutors.has(slug) || eeExecutors.has(slug)) return "full";
  if (expandedTextExecutors.has(slug) || extraDeveloperExecutors.has(slug) || extraChineseLifeExecutors.has(slug) || mediaExecutors.has(slug) || imagePdfExecutors.has(slug) || resourceExecutors.has(slug) || extraPdfImageExecutors.has(slug) || extraFinanceExecutors.has(slug) || extraAudioExecutors.has(slug) || extraLifeLightExecutors.has(slug) || extraLocalExecutors.has(slug)) return "partial";
  return "catalog-only";
}

export const toolDefinitions = expandedToolSeeds.map((seed, index) => {
  const categoryLabel = categoryLabels.get(seed.categoryId) ?? seed.categoryId;
  const color = categoryColors[seed.categoryId] ?? "#46556b";
  return {
    id: seed.slug,
    slug: seed.slug,
    title: seed.title,
    shortTitle: seed.title,
    description: seed.description,
    category: seed.categoryId,
    categoryLabel,
    keywords: seed.keywords,
    icon: categoryIcons[seed.categoryId] ?? "code",
    color,
    executor: executorFor(seed.slug),
    privacy: "browser-local",
    privacyNote: "本工具的输入和文件只在当前浏览器内处理，不会上传到服务器。",
    seoTitle: `${seed.title} - 在线工具箱（浏览器本地处理）`,
    seoDescription: `${seed.description} 输入仅在当前浏览器内处理，无需登录。`,
    featured: index < 12,
    coverage: coverageFor(seed.slug),
  } satisfies ToolDefinition;
}) satisfies readonly ToolDefinition[];
