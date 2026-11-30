import { describe, expect, it } from "vitest";
import { categories, getCategory } from "@/data/categories";
import { validateExecutorManifest } from "@/data/executor-manifest";
import { ToolRegistry, toolRegistry, validateToolRegistry } from "./tool-registry";
import { filterTools } from "./tool-search";

describe("ToolRegistry", () => {
  it("contains the target catalog count and preserves its category totals", () => {
    expect(toolRegistry.all()).toHaveLength(266);
    expect(categories.map((category) => toolRegistry.categoryCount(category.id))).toEqual([6, 14, 27, 12, 69, 8, 46, 34, 6, 17, 12, 12, 3]);
    const coverage = toolRegistry.all().reduce<Record<string, number>>((counts, tool) => {
      counts[tool.coverage] = (counts[tool.coverage] ?? 0) + 1;
      return counts;
    }, {});
    expect(coverage).toEqual({ full: 79, partial: 155, "catalog-only": 32 });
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
    expect(toolRegistry.getBySlug("power-load-classification")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("binomial-demand-load")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("transformer-sizing-loss")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("short-circuit-current")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("lv-earth-fault-loop")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("thermal-stability-sizing")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("ups-eps-sizing")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("battery-backup-sizing")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("diesel-generator-sizing")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("lightning-rolling-sphere")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("grounding-resistance")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
    expect(toolRegistry.getBySlug("harmonic-reactor-filter")).toMatchObject({ executor: "electrical", coverage: "full", category: "electrical" });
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

    // 电气工程搜索召回与三电隔离（不污染 ee 与 electrician）
    const hitsGb55024 = toolRegistry.search("GB 55024");
    expect(hitsGb55024.some((tool) => tool.slug === "power-load-classification")).toBe(true);
    expect(hitsGb55024.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsBinomial = toolRegistry.search("二项式");
    expect(hitsBinomial.map((tool) => tool.slug)).toContain("binomial-demand-load");
    expect(hitsBinomial.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsScb14 = toolRegistry.search("SCB14");
    expect(hitsScb14.map((tool) => tool.slug)).toContain("transformer-sizing-loss");
    expect(hitsScb14.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsPerUnit = toolRegistry.search("标幺值");
    expect(hitsPerUnit.map((tool) => tool.slug)).toContain("short-circuit-current");
    expect(hitsPerUnit.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsEarthFault = toolRegistry.search("单相接地");
    expect(hitsEarthFault.map((tool) => tool.slug)).toContain("lv-earth-fault-loop");
    expect(hitsEarthFault.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsThermal = toolRegistry.search("热稳定");
    expect(hitsThermal.map((tool) => tool.slug)).toContain("thermal-stability-sizing");
    expect(hitsThermal.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsUps = toolRegistry.search("UPS");
    expect(hitsUps.map((tool) => tool.slug)).toContain("ups-eps-sizing");
    expect(hitsUps.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsBattery = toolRegistry.search("蓄电池");
    expect(hitsBattery.map((tool) => tool.slug)).toContain("battery-backup-sizing");
    expect(hitsBattery.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsDiesel = toolRegistry.search("柴油发电机");
    expect(hitsDiesel.map((tool) => tool.slug)).toContain("diesel-generator-sizing");
    expect(hitsDiesel.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsLightning = toolRegistry.search("滚球法");
    expect(hitsLightning.map((tool) => tool.slug)).toContain("lightning-rolling-sphere");
    expect(hitsLightning.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsGroundingGrid = toolRegistry.search("复合接地网");
    expect(hitsGroundingGrid.map((tool) => tool.slug)).toContain("grounding-resistance");
    expect(hitsGroundingGrid.every((tool) => tool.category === "electrical")).toBe(true);
    const hitsHarmonic = toolRegistry.search("串联电抗率");
    expect(hitsHarmonic.map((tool) => tool.slug)).toContain("harmonic-reactor-filter");
    expect(hitsHarmonic.every((tool) => tool.category === "electrical")).toBe(true);

    expect(toolRegistry.byCategory("ee")).toHaveLength(17);
    expect(toolRegistry.byCategory("electrician")).toHaveLength(12);
    expect(toolRegistry.byCategory("electrical")).toHaveLength(12);
    expect(toolRegistry.byCategory("life")).toHaveLength(46);
    expect(toolRegistry.byCategory("life").map((tool) => tool.slug)).toEqual(
      expect.arrayContaining(["floor-material-calc", "tile-material-calc", "paint-material-calc", "wallpaper-calc"]),
    );

    expect(getCategory("nav")?.icon).toBe("all");
    expect(getCategory("electrician")).toMatchObject({ id: "electrician", label: "电工工具", icon: "lightning", color: "#16a34a" });
    expect(getCategory("electrical")).toMatchObject({ id: "electrical", label: "电气工程", icon: "plugs", color: "#0284c7" });
    expect(categories.map((c) => c.id).slice(-4)).toEqual(["ee", "electrician", "electrical", "puzzle"]);
    expect(toolRegistry.getBySlug("cn-mirrors")?.icon).toBe(getCategory("nav")?.icon);
    expect(toolRegistry.getBySlug("ac-power-current")?.icon).toBe("lightning");
    expect(toolRegistry.getBySlug("power-load-classification")?.icon).toBe("plugs");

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
