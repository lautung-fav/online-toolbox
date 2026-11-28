import { describe, expect, it } from "vitest";
import { categories } from "@/data/categories";
import { toolRegistry, validateToolRegistry } from "./tool-registry";

describe("ToolRegistry", () => {
  it("contains the target catalog count and preserves its category totals", () => {
    expect(toolRegistry.all()).toHaveLength(236);
    expect(categories.map((category) => toolRegistry.categoryCount(category.id))).toEqual([6, 14, 27, 12, 69, 8, 46, 34, 6, 11, 3]);
    const coverage = toolRegistry.all().reduce<Record<string, number>>((counts, tool) => {
      const key = tool.coverage ?? "catalog-only";
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {});
    expect(coverage).toEqual({ full: 49, partial: 155, "catalog-only": 32 });
  });

  it("provides a stable lookup and searches metadata and keywords", () => {
    expect(toolRegistry.getBySlug("json")?.executor).toBe("json-formatter");
    expect(toolRegistry.getBySlug("diff")?.coverage).toBe("partial");
    expect(toolRegistry.getBySlug("zh-convert")?.coverage).toBe("partial");
    expect(toolRegistry.getBySlug("cn-mirrors")?.coverage).toBe("partial");
    expect(toolRegistry.search("BMI").map((tool) => tool.slug)).toEqual(["bmi"]);
    expect(toolRegistry.search("图片").map((tool) => tool.slug)).toEqual(expect.arrayContaining(["image-compress", "image-convert", "img-to-pdf", "image-crop"]));
  });

  it("has no catalog contract errors", () => {
    expect(validateToolRegistry()).toEqual([]);
  });
});
