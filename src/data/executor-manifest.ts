// 工具执行清单：作为工具目录（src/data/tools.ts）与客户端工作区调度
// （src/components/tool-workspace.tsx）之间的唯一接缝真相。
//
// 本模块只持有纯文本分组标识与 slug 列表，不引入任何 React 组件或浏览器 API，
// 以保持 ADR-0001 的服务端/客户端隔离；每个工具在全站范围内最多归属一个分组。

export type ToolCoverage = "full" | "partial" | "catalog-only";

export interface ExecutorGroupEntry {
  readonly id: string;
  readonly coverage: Exclude<ToolCoverage, "catalog-only">;
  readonly slugs: readonly string[];
}

export const EXECUTOR_MANIFEST = [
  {
    id: "text",
    coverage: "full",
    slugs: ["base64"],
  },
  {
    id: "image",
    coverage: "full",
    slugs: ["image-compress", "image-convert"],
  },
  {
    id: "pdf",
    coverage: "full",
    slugs: ["pdf-merge", "pdf-split", "pdf-to-img"],
  },
  {
    id: "life",
    coverage: "full",
    slugs: ["bmi", "time-calc"],
  },
  {
    id: "css",
    coverage: "full",
    slugs: ["css-gradient", "css-shadow", "css-bezier", "css-radius", "css-clip-path", "css-flexbox"],
  },
  {
    id: "finance",
    coverage: "full",
    slugs: [
      "calculator", "unit", "age-calc", "numcn", "compound", "mortgage", "car-loan", "consumer-loan",
      "loan-rate", "fire-calc", "discount", "final-price", "aa-split", "vat-split", "margin-calc",
      "roi-calc", "job-worth", "floor-material-calc", "tile-material-calc", "paint-material-calc",
      "wallpaper-calc", "shoe-size", "clothing-size",
    ],
  },
  {
    id: "ee",
    coverage: "full",
    slugs: [
      "ohms-law", "voltage-divider", "led-resistor", "resistor-color-code", "e-series", "energy-storage",
      "rc-time-constant", "reactance-resonance", "timer-555", "pcb-trace-width", "awg-wire-gauge",
      "bigint-calc", "bitwise-ops", "ieee754-inspect", "html-entities", "http-status-codes", "ee-formulas",
    ],
  },
  {
    id: "electrician",
    coverage: "full",
    slugs: [
      "ac-power-current",
      "load-demand-summary",
      "power-factor-compensation",
      "cable-ampacity",
      "voltage-drop",
      "conduit-tray-fill",
      "breaker-rcd-selector",
      "motor-star-delta",
      "two-way-switch-wiring",
      "lighting-illuminance",
      "wiring-color-grounding",
      "ip-selv-safety",
    ],
  },
  {
    id: "electrical",
    coverage: "full",
    slugs: [
      "power-load-classification",
      "binomial-demand-load",
      "transformer-sizing-loss",
      "short-circuit-current",
      "lv-earth-fault-loop",
      "thermal-stability-sizing",
      "ups-eps-sizing",
      "battery-backup-sizing",
      "diesel-generator-sizing",
      "lightning-rolling-sphere",
      "grounding-resistance",
      "harmonic-reactor-filter",
    ],
  },
  {
    id: "expanded-text",
    coverage: "partial",
    slugs: [
      "json", "ndjson", "json-diff", "json-to-schema", "schema-to-ts", "url-encode", "url-parse",
      "unicode", "wordcount", "text-dedup", "morse", "case-convert", "hash", "uuid-gen", "timestamp",
      "jwt", "regex", "regex-pro", "base64-file", "mock-data", "chmod-calc", "snowflake", "http-ref",
    ],
  },
  {
    id: "expanded-image-pdf",
    coverage: "partial",
    slugs: ["image-crop", "placeholder", "color", "img-watermark", "grid-cut", "long-image", "img-to-pdf", "pdf-page-number"],
  },
  {
    id: "expanded-media-chinese",
    coverage: "partial",
    slugs: [
      "subtitle-convert", "audio-trim", "audio-volume", "audio-fade", "world-clock", "typing-speed",
      "memory-match", "draw", "decision-wheel", "timer", "pomodoro", "password", "ascii-table", "hanzi-pinyin",
    ],
  },
  {
    id: "resource",
    coverage: "partial",
    slugs: ["cn-mirrors", "cn-dns", "http-headers", "cn-ntp", "ports", "llm-api"],
  },
  {
    id: "extra-developer",
    coverage: "partial",
    slugs: [
      "diff", "schema-validator", "cron", "regex-railroad", "md2wechat", "md-editor", "code-format",
      "hex-text", "llm-token", "xml", "ua-parse", "ip-tools", "og-preview", "emoji-search",
      "gitignore", "docker-run-compose",
    ],
  },
  {
    id: "extra-chinese-life",
    coverage: "partial",
    slugs: [
      "zh-convert", "hanzi-stroke", "copybook", "poetry", "wubi", "notes", "teleprompter", "metronome",
      "radix-calc", "calendar", "group-split", "id-card", "pet-age", "garbage-sort", "handheld-banner",
    ],
  },
  {
    id: "extra-pdf-image",
    coverage: "partial",
    slugs: [
      "pdf-to-text", "pdf-edit", "pdf-watermark", "pdf-compress", "pdf-diff", "photo-info",
      "exif-clean", "image-mosaic", "img-to-ascii", "favicon-generator",
    ],
  },
  {
    id: "extra-finance",
    coverage: "partial",
    slugs: [
      "mortgage-prepay", "rent-vs-buy", "lying-flat", "tax-calc", "si-fund", "retire", "severance-calc",
      "currency", "currency-rank", "travel-price-scale", "asset-level", "asset-liability",
      "purchasing-power-ancient", "ipo-quota", "ipo-win-check", "avg-down", "shop-payback", "surtax", "house-tax",
    ],
  },
  {
    id: "extra-audio",
    coverage: "partial",
    slugs: ["audio-convert", "audio-merge", "audio-split", "audio-tempo", "video-compress", "video-audio-extract"],
  },
  {
    id: "extra-life-light",
    coverage: "partial",
    slugs: [
      "todo", "phone-location", "district", "paper", "ruler", "protractor", "id-card-print",
      "pet-missing-poster", "mouse-trainer", "keyboard-trainer", "chess-openings",
    ],
  },
  {
    id: "extra-local",
    coverage: "partial",
    slugs: [
      "hex-viewer", "hex-frame", "yaml-csv-xml", "har-viewer", "bson-format", "protobuf-decoder",
      "jwt-sign", "jwt-verify", "totp", "relative-calc", "purine", "dead-pixel", "sticky-board",
      "whiteboard", "photo-collage", "pay-qr-merge", "id-photo", "file-rename", "svg-edit",
      "mermaid", "markmap", "latex-math", "resume", "comic-pack", "vocab-test", "coca-rank",
      "coca-text", "coca-list",
    ],
  },
] as const satisfies readonly ExecutorGroupEntry[];

export const COVERAGE_OVERRIDES: Readonly<Record<string, Exclude<ToolCoverage, "catalog-only">>> = {
  json: "full",
};

export type ActiveToolExecutorId = (typeof EXECUTOR_MANIFEST)[number]["id"];
export type ToolExecutorId = ActiveToolExecutorId | "catalog";

export interface ToolExecutionResolution {
  readonly executor: ToolExecutorId;
  readonly coverage: ToolCoverage;
}

const slugToExecution = new Map<string, ToolExecutionResolution>();

for (const group of EXECUTOR_MANIFEST) {
  for (const slug of group.slugs) {
    if (!slugToExecution.has(slug)) {
      slugToExecution.set(slug, {
        executor: group.id,
        coverage: COVERAGE_OVERRIDES[slug] ?? group.coverage,
      });
    }
  }
}

export function resolveToolExecution(slug: string): ToolExecutionResolution {
  return slugToExecution.get(slug) ?? { executor: "catalog", coverage: "catalog-only" };
}

export function validateExecutorManifest(
  validSlugs: ReadonlySet<string>,
  manifest: readonly ExecutorGroupEntry[] = EXECUTOR_MANIFEST,
  overrides: Readonly<Record<string, Exclude<ToolCoverage, "catalog-only">>> = COVERAGE_OVERRIDES,
): string[] {
  const errors: string[] = [];
  const groupIds = new Set<string>();
  const seenSlugs = new Map<string, string>();

  for (const group of manifest) {
    if (groupIds.has(group.id)) {
      errors.push(`执行清单存在重复分组 id: ${group.id}`);
    }
    groupIds.add(group.id);

    for (const slug of group.slugs) {
      const firstGroup = seenSlugs.get(slug);
      if (firstGroup) {
        errors.push(`执行清单存在重复工具 slug: ${slug} (${firstGroup}, ${group.id})`);
      } else {
        seenSlugs.set(slug, group.id);
      }

      if (!validSlugs.has(slug)) {
        errors.push(`执行清单包含目录中不存在的工具 slug: ${slug} (${group.id})`);
      }
    }
  }

  for (const slug of Object.keys(overrides)) {
    if (!validSlugs.has(slug) || !seenSlugs.has(slug)) {
      errors.push(`coverage 覆写指向无效或未登记的工具 slug: ${slug}`);
    }
  }

  return errors;
}
