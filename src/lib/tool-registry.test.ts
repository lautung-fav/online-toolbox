import { describe, expect, it } from "vitest";
import { categories } from "@/data/categories";
import { toolRegistry, validateToolRegistry } from "./tool-registry";

describe("ToolRegistry", () => {
  it("contains exactly fifteen tools and three tools per category", () => {
    expect(toolRegistry.all()).toHaveLength(15);
    expect(categories.every((category) => toolRegistry.categoryCount(category.id) === 3)).toBe(true);
  });

  it("provides a stable lookup and searches metadata and keywords", () => {
    expect(toolRegistry.getBySlug("json-formatter")?.executor).toBe("json-formatter");
    expect(toolRegistry.search("BMI").map((tool) => tool.slug)).toEqual(["bmi"]);
    expect(toolRegistry.search("图片").map((tool) => tool.slug)).toEqual([
      "image-compress",
      "image-resize",
      "image-convert",
      "pdf-to-image",
    ]);
  });

  it("has no catalog contract errors", () => {
    expect(validateToolRegistry()).toEqual([]);
  });
});
