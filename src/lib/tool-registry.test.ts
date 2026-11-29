import { describe, expect, it } from "vitest";
import { categories, getCategory } from "@/data/categories";
import { validateExecutorManifest } from "@/data/executor-manifest";
import { ToolRegistry, toolRegistry, validateToolRegistry } from "./tool-registry";
import { filterTools } from "./tool-search";

describe("ToolRegistry", () => {
  it("contains the target catalog count and preserves its category totals", () => {
    expect(toolRegistry.all()).toHaveLength(242);
    expect(categories.map((category) => toolRegistry.categoryCount(category.id))).toEqual([6, 14, 27, 12, 69, 8, 46, 34, 6, 17, 3]);
    const coverage = toolRegistry.all().reduce<Record<string, number>>((counts, tool) => {
      counts[tool.coverage] = (counts[tool.coverage] ?? 0) + 1;
      return counts;
    }, {});
    expect(coverage).toEqual({ full: 55, partial: 155, "catalog-only": 32 });
  });

  it("provides a stable lookup, resolves execution groups, and searches metadata and keywords", () => {
    expect(toolRegistry.getBySlug("json")).toMatchObject({ executor: "expanded-text", coverage: "full" });
    expect(toolRegistry.getBySlug("ascii-table")).toMatchObject({ executor: "expanded-media-chinese", coverage: "partial" });
    expect(toolRegistry.getBySlug("base64")).toMatchObject({ executor: "text", coverage: "full" });
    expect(toolRegistry.getBySlug("pdf-to-img")).toMatchObject({ executor: "pdf", coverage: "full" });
    expect(toolRegistry.getBySlug("time-calc")).toMatchObject({ executor: "life", coverage: "full" });
    expect(toolRegistry.getBySlug("rubik-tutorial")).toMatchObject({ executor: "catalog", coverage: "catalog-only" });
    expect(toolRegistry.getBySlug("diff")?.coverage).toBe("partial");
    expect(toolRegistry.getBySlug("zh-convert")?.coverage).toBe("partial");
    expect(toolRegistry.getBySlug("cn-mirrors")?.coverage).toBe("partial");
    expect(toolRegistry.search("BMI").map((tool) => tool.slug)).toEqual(["bmi"]);
    expect(toolRegistry.search("图片").map((tool) => tool.slug)).toEqual(expect.arrayContaining(["image-compress", "image-convert", "img-to-pdf", "image-crop"]));
    expect(getCategory("nav")?.icon).toBe("all");
    expect(toolRegistry.getBySlug("cn-mirrors")?.icon).toBe(getCategory("nav")?.icon);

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
