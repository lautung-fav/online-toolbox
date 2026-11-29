import { describe, expect, it } from "vitest";
import { categories, getCategory } from "@/data/categories";
import { validateExecutorManifest } from "@/data/executor-manifest";
import { ToolRegistry, toolRegistry, validateToolRegistry } from "./tool-registry";
import { filterTools } from "./tool-search";

describe("ToolRegistry", () => {
  it("contains the target catalog count and preserves its category totals", () => {
    expect(toolRegistry.all()).toHaveLength(254);
    expect(categories.map((category) => toolRegistry.categoryCount(category.id))).toEqual([6, 14, 27, 12, 69, 8, 46, 34, 6, 17, 12, 3]);
    const coverage = toolRegistry.all().reduce<Record<string, number>>((counts, tool) => {
      counts[tool.coverage] = (counts[tool.coverage] ?? 0) + 1;
      return counts;
    }, {});
    expect(coverage).toEqual({ full: 67, partial: 155, "catalog-only": 32 });
  });

  it("provides a stable lookup, resolves execution groups, and searches metadata and keywords", () => {
    expect(toolRegistry.getBySlug("json")).toMatchObject({ executor: "expanded-text", coverage: "full" });
    expect(toolRegistry.getBySlug("ascii-table")).toMatchObject({ executor: "expanded-media-chinese", coverage: "partial" });
    expect(toolRegistry.getBySlug("base64")).toMatchObject({ executor: "text", coverage: "full" });
    expect(toolRegistry.getBySlug("pdf-to-img")).toMatchObject({ executor: "pdf", coverage: "full" });
    expect(toolRegistry.getBySlug("time-calc")).toMatchObject({ executor: "life", coverage: "full" });
    expect(toolRegistry.getBySlug("ac-power-current")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("load-demand-summary")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("power-factor-compensation")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("cable-ampacity")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("voltage-drop")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("conduit-tray-fill")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("breaker-rcd-selector")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("motor-star-delta")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("two-way-switch-wiring")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("lighting-illuminance")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("wiring-color-grounding")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("ip-selv-safety")).toMatchObject({ executor: "electrician", coverage: "full", category: "electrician" });
    expect(toolRegistry.getBySlug("rubik-tutorial")).toMatchObject({ executor: "catalog", coverage: "catalog-only" });
    expect(toolRegistry.getBySlug("diff")?.coverage).toBe("partial");
    expect(toolRegistry.getBySlug("zh-convert")?.coverage).toBe("partial");
    expect(toolRegistry.getBySlug("cn-mirrors")?.coverage).toBe("partial");
    expect(toolRegistry.search("BMI").map((tool) => tool.slug)).toEqual(["bmi"]);
    expect(toolRegistry.search("功率因数").map((tool) => tool.slug)).toContain("power-factor-compensation");
    expect(toolRegistry.search("平方线").map((tool) => tool.slug)).toEqual(
      expect.arrayContaining(["cable-ampacity", "voltage-drop", "conduit-tray-fill"]),
    );
    expect(toolRegistry.search("照度").map((tool) => tool.slug)).toContain("lighting-illuminance");
    expect(toolRegistry.search("接地").map((tool) => tool.slug)).toContain("wiring-color-grounding");
    expect(toolRegistry.search("SELV").map((tool) => tool.slug)).toContain("ip-selv-safety");
    expect(toolRegistry.search("图片").map((tool) => tool.slug)).toEqual(expect.arrayContaining(["image-compress", "image-convert", "img-to-pdf", "image-crop"]));

    // 强电搜索召回与分类隔离（不污染 ee 与 life）
    const hits380V = toolRegistry.search("380V");
    expect(hits380V.some((tool) => tool.slug === "ac-power-current")).toBe(true);
    expect(hits380V.every((tool) => tool.category === "electrician")).toBe(true);
    const squareWireHits = toolRegistry.search("平方线");
    expect(squareWireHits.length).toBeGreaterThanOrEqual(1);
    expect(squareWireHits.every((tool) => tool.category === "electrician")).toBe(true);
    if (toolRegistry.getBySlug("cable-ampacity")) {
      expect(squareWireHits.map((tool) => tool.slug)).toContain("cable-ampacity");
    }

    expect(toolRegistry.byCategory("ee")).toHaveLength(17);
    expect(toolRegistry.byCategory("life")).toHaveLength(46);
    expect(toolRegistry.byCategory("life").map((tool) => tool.slug)).toEqual(
      expect.arrayContaining(["floor-material-calc", "tile-material-calc", "paint-material-calc", "wallpaper-calc"]),
    );

    expect(getCategory("nav")?.icon).toBe("all");
    expect(getCategory("electrician")).toMatchObject({ id: "electrician", label: "电工工具", icon: "lightning", color: "#16a34a" });
    expect(categories.map((c) => c.id).slice(-3)).toEqual(["ee", "electrician", "puzzle"]);
    expect(toolRegistry.getBySlug("cn-mirrors")?.icon).toBe(getCategory("nav")?.icon);
    expect(toolRegistry.getBySlug("ac-power-current")?.icon).toBe("lightning");

    const subset = toolRegistry.byCategory("life");
    expect(filterTools(subset, "  bmi ").map((tool) => tool.slug)).toEqual(["bmi"]);
    expect(filterTools(subset, "")).toBe(subset);
  });

  it("has no catalog or manifest contract errors", () => {
    expect(validateToolRegistry()).toEqual([]);
  });

  it("rejects duplicate slugs, ghost slugs, and invalid coverage overrides in the manifest", () => {
    const validSlugs = new Set(["a", "b"]);
    const errors = validateExecutorManifest(
      validSlugs,
      [
        { id: "group-1", coverage: "full", slugs: ["a", "ghost"] },
        { id: "group-2", coverage: "partial", slugs: ["a", "b"] },
      ],
      { missing: "full" },
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("重复工具 slug: a (group-1, group-2)"),
        expect.stringContaining("不存在的工具 slug: ghost (group-1)"),
        expect.stringContaining("coverage 覆写指向无效或未登记的工具 slug: missing"),
      ]),
    );
  });

  it("catches coverage and executor mismatches in validateToolRegistry", () => {
    const sample = toolRegistry.getBySlug("base64");
    expect(sample).toBeDefined();
    const brokenCatalogOnly = new ToolRegistry([
      { ...sample!, coverage: "catalog-only", executor: "text" },
    ]);
    expect(validateToolRegistry(brokenCatalogOnly)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("catalog-only 工具不能绑定执行分组: base64 (text)"),
      ]),
    );

    const brokenActive = new ToolRegistry([
      { ...sample!, coverage: "full", executor: "catalog" },
    ]);
    expect(validateToolRegistry(brokenActive)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("已接入工具必须绑定活跃执行分组: base64"),
      ]),
    );
  });
});
