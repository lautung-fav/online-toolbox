import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { EXECUTOR_MANIFEST } from "../../src/data/executor-manifest";

const ELECTRICAL_SLUGS =
  EXECUTOR_MANIFEST.find((group) => group.id === "electrical")?.slugs ?? [];

function loadElectricalAvoidedTermsFromGlossary(): string[] {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), "GLOSSARY.md"),
    "utf8"
  );
  const extractAvoidedFromSection = (
    heading: string,
    blockFilter?: (block: string) => boolean
  ) => {
    const section = content.split(heading)[1]?.split("\n## ")[0] ?? "";
    const blocks = blockFilter
      ? section.split("\n\n").filter(blockFilter)
      : section.split("\n\n");
    return blocks.flatMap((block) =>
      block.split("\n").flatMap((line) => {
        const match = line.match(/^_Avoid_:\s*(.+)$/);
        return match
          ? match[1]
              .split("、")
              .map((term) => term.trim())
              .filter(Boolean)
          : [];
      })
    );
  };

  return Array.from(
    new Set([
      ...extractAvoidedFromSection(
        "## 电气与结构工程领域",
        (block) =>
          block.includes("**供配电系统**") || block.includes("**工程估算**")
      ),
      ...extractAvoidedFromSection("## 强电与电工领域"),
      "施工估算",
    ])
  );
}

function trackRuntimeErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  return {
    assertZeroErrors() {
      expect(
        consoleErrors,
        `Unexpected console.error: ${consoleErrors.join("\n")}`
      ).toEqual([]);
      expect(
        pageErrors,
        `Unexpected pageerror: ${pageErrors.join("\n")}`
      ).toEqual([]);
    },
  };
}

test.describe("Electrical category E2E verification", () => {
  test("sidebar renders electrical category with 12 tools and search recalls electrical keywords without domain pollution", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);

    await page.goto("/");
    const sidebarLink = page.locator(
      '#sidebar-nav a[href="/category/electrical"]'
    );
    await expect(sidebarLink).toBeVisible();
    await expect(sidebarLink).toContainText("电气工程");
    await expect(sidebarLink).toContainText("12");

    await sidebarLink.click();
    await expect(page).toHaveURL(/\/category\/electrical$/);
    await expect(page.locator("h1")).toHaveText("电气工程");
    await expect(page.locator(".directory-toolbar")).toContainText("12 个工具");

    const cards = page.locator(".directory-grid a.directory-card");
    await expect(cards).toHaveCount(12);
    for (const slug of ELECTRICAL_SLUGS) {
      await expect(
        page.locator(`.directory-grid a.directory-card[href="/tools/${slug}"]`)
      ).toBeVisible();
    }

    const topbarSearch = page
      .getByRole("search", { name: "全站搜索" })
      .getByLabel("搜索工具");
    await topbarSearch.fill("滚球法");
    await topbarSearch.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=/);

    const lightningHit = page
      .locator('a.directory-card[href="/tools/lightning-rolling-sphere"]')
      .first();
    await expect(lightningHit).toBeVisible();
    await expect(lightningHit).toContainText("建筑物防雷分类与滚球法保护范围");
    await lightningHit.click();

    await expect(page).toHaveURL(/\/tools\/lightning-rolling-sphere$/);
    await expect(page.locator(".tool-workspace-header h2")).toHaveText(
      "建筑物防雷分类与滚球法保护范围"
    );
    await expect(page.getByText("工程估算提示：")).toBeVisible();

    tracker.assertZeroErrors();
  });

  test("key presets, GB mandatory redlines, hard-blocks, and Tier A/B/C disclaimers render cleanly across all 4 plates", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);

    // 1. 供配电负荷分级与电源配置校核：Tier B-HV 横幅 + 应急与备用隔离红线
    await page.goto("/tools/power-load-classification");
    await expect(
      page.getByRole("alert").filter({ hasText: "强条与高压红线：" })
    ).toBeVisible();
    await expect(page.getByText("工程估算提示：")).toBeVisible();
    await expect(
      page.getByText("不替代正式设计计算书及审图结论")
    ).toBeVisible();
    await page.getByRole("button", { name: "混接 / 并列运行" }).click();
    await expect(
      page.locator(".tool-error").filter({ hasText: "违反 GB 55024-2022" })
    ).toBeVisible();

    // 2. 配电变压器选型与损耗对比：严禁非标容量线性插值 + >1250 kVA 提示
    await page.goto("/tools/transformer-sizing-loss");
    await page.locator("#tx-cap").fill("750");
    await expect(
      page
        .locator(".tool-error")
        .filter({ hasText: "禁止对非标中间变压器容量做线性插值" })
    ).toBeVisible();
    await page.getByRole("button", { name: "大容量 1600 kVA 校核" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "1250 kVA" })
    ).toBeVisible();

    // 3. 电缆与母线热稳定最小截面校验：t > 5 s 非绝热阻断 + PVC > 300 mm² 自动切换 C
    await page.goto("/tools/thermal-stability-sizing");
    await expect(
      page.getByRole("alert").filter({ hasText: "强条与高压红线：" })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "大截面 PVC 电缆自动切换 C（>300 mm²）" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "103" })
    ).toBeVisible();
    await page.locator("#th-t").fill("6");
    await expect(
      page.locator(".tool-error").filter({ hasText: "非绝热" })
    ).toBeVisible();

    // 4. 蓄电池组容量与后备时间估算：严禁厂家恒功率曲线插值边界提示
    await page.goto("/tools/battery-backup-sizing");
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "最终块数与型号须以厂家对应" })
        .first()
    ).toBeVisible();

    // 5. 柴油发电机容量与启动压降校核：Tier B + 有电梯 >20% 压降红线
    await page.goto("/tools/diesel-generator-sizing");
    await expect(
      page.getByRole("alert").filter({ hasText: "强条与高压红线：" })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "消防泵全压直接起动越限对照" })
      .click();
    await expect(
      page.locator(".tool-error").filter({ hasText: "20%" }).first()
    ).toBeVisible();

    // 6. 谐波限值校核与串联电抗率选型：35 kV 未内置表 2 电流限值提示
    await page.goto("/tools/harmonic-reactor-filter");
    await expect(
      page.getByRole("alert").filter({ hasText: "强条与高压红线：" })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "35 kV 母线谐波电压校核（表 2 提示）" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "表 2" }).first()
    ).toBeVisible();

    // 7. Tier C 可折叠公式与条款溯源面板
    const tierC = page
      .locator("details")
      .filter({ hasText: "计算公式、适用边界与依据国标" });
    await expect(tierC).toBeVisible();
    await tierC.locator("summary").click();
    await expect(tierC).toContainText("GB/T 14549-93");

    tracker.assertZeroErrors();
  });

  test("all 4 electrical SVGs render across light/dark themes and cross-tool links stay parameterless", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);

    // 1. 10kV/0.4kV 短路电流标幺值估算 SVG
    await page.goto("/tools/short-circuit-current");
    const scSvg = page.locator(
      'svg[aria-label="供配电单线等效电抗与短路节点示意图"]'
    );
    await expect(scSvg).toBeVisible();
    await page
      .getByRole("button", { name: "10 kV 开关柜进线母线（F1）" })
      .click();
    await expect(scSvg).toContainText("F1 短路点");

    // 亮/暗主题切换验证
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: "切换主题" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(scSvg).toBeVisible();
    await page.getByRole("button", { name: "切换主题" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // 2. 0.4kV 单相接地故障 SVG
    await page.goto("/tools/lv-earth-fault-loop");
    await expect(
      page.locator('svg[aria-label="0.4 kV 单相接地故障回路与返回路径示意图"]')
    ).toBeVisible();

    // 3. 防雷滚球法 SVG（含 h > hr 截断警示态与 H >= 100 m 边界）
    await page.goto("/tools/lightning-rolling-sphere");
    const ltSvg = page.locator(
      'svg[aria-label="防雷滚球法保护范围动态剖面示意图"]'
    );
    await expect(ltSvg).toBeVisible();
    await page
      .getByRole("button", { name: "一类防雷 h > hr 截断警示" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "截断" })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "超高层 H ≥ 100 m（D=H 复核）" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "D = H" })
    ).toBeVisible();

    // 4. 接地极与复合接地网 SVG
    await page.goto("/tools/grounding-resistance");
    await expect(
      page.locator('svg[aria-label="接地极与复合接地网几何轮廓示意图"]')
    ).toBeVisible();

    // 5. 无参跨工具互链（含电气内部及单向跳转至电工工具）
    await page.goto("/tools/harmonic-reactor-filter");
    const links = page.locator(".tool-actions a[href^='/tools/']");
    await expect(links).toHaveCount(1);
    const href = await links.first().getAttribute("href");
    expect(href).toBe("/tools/power-factor-compensation");
    expect(href).not.toContain("?");
    await links.first().click();
    await expect(page).toHaveURL(/\/tools\/power-factor-compensation$/);
    expect(page.url()).not.toContain("?");

    await page.goto("/tools/binomial-demand-load");
    const bdLinks = await page
      .locator(".tool-actions a[href^='/tools/']")
      .evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    expect(bdLinks).toEqual(
      expect.arrayContaining([
        "/tools/transformer-sizing-loss",
        "/tools/load-demand-summary",
        "/tools/ac-power-current",
      ])
    );
    for (const item of bdLinks) {
      expect(item).toBeTruthy();
      expect(item).not.toContain("?");
    }

    tracker.assertZeroErrors();
  });

  test("desktop 1280x800 and mobile 375x812 render all 12 electrical routes with zero overflow, valid links, and controlled vocabulary", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);
    const avoidedTerms = loadElectricalAvoidedTermsFromGlossary();
    expect(ELECTRICAL_SLUGS).toHaveLength(12);
    expect(avoidedTerms.length).toBeGreaterThanOrEqual(15);

    const assertNoOverflow = async (label: string) => {
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `${label} overflowed horizontally`
      ).toBeLessThanOrEqual(overflow.innerWidth);
    };

    // 移动端 375×812 全量巡检
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/category/electrical");
    await expect(page.locator(".directory-grid a.directory-card")).toHaveCount(
      12
    );
    await assertNoOverflow("mobile /category/electrical");

    for (const slug of ELECTRICAL_SLUGS) {
      await page.goto(`/tools/${slug}`);
      await expect(page.locator(".tool-workspace")).toBeVisible();
      await expect(page.getByText("工程估算提示：")).toBeVisible();
      await assertNoOverflow(`mobile /tools/${slug}`);

      const relatedHrefs = await page
        .locator(".tool-actions a[href^='/tools/']")
        .evaluateAll((els) => els.map((el) => el.getAttribute("href")));
      expect(relatedHrefs.length).toBeGreaterThanOrEqual(1);
      for (const href of relatedHrefs) {
        expect(href).toBeTruthy();
        expect(href).not.toContain("?");
      }

      const detailsSummary = page.locator("details summary").first();
      if (await detailsSummary.isVisible()) {
        await detailsSummary.click();
      }
      const bodyText = await page.locator("main").innerText();
      for (const term of avoidedTerms) {
        expect(bodyText, `${slug} leaked avoided term "${term}"`).not.toContain(
          term
        );
      }
    }

    // 桌面端 1280×800 全量 12 条路由与 4 个 SVG 复核
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/category/electrical");
    await assertNoOverflow("desktop /category/electrical");
    const svgSlugs = new Set([
      "short-circuit-current",
      "lv-earth-fault-loop",
      "lightning-rolling-sphere",
      "grounding-resistance",
    ]);
    for (const slug of ELECTRICAL_SLUGS) {
      await page.goto(`/tools/${slug}`);
      await expect(page.locator(".tool-workspace")).toBeVisible();
      await expect(page.getByText("工程估算提示：")).toBeVisible();
      if (svgSlugs.has(slug)) {
        await expect(page.locator("main svg").first()).toBeVisible();
      }
      await assertNoOverflow(`desktop /tools/${slug}`);
    }

    tracker.assertZeroErrors();
  });

  test("static export isolates electrical implementation chunks from non-electrical pages (0 B leak)", () => {
    const outDir = path.resolve(process.cwd(), "out");
    const chunksDir = path.join(outDir, "_next", "static", "chunks");
    const chunkFiles = fs
      .readdirSync(chunksDir)
      .filter((file) => file.endsWith(".js"));

    const electricalImplChunks = chunkFiles.filter((file) => {
      const content = fs.readFileSync(path.join(chunksDir, file), "utf8");
      return (
        content.includes("工程估算提示") ||
        content.includes("单相接地故障回路与返回路径示意图") ||
        content.includes("防雷滚球法保护范围动态剖面示意图")
      );
    });
    expect(electricalImplChunks.length).toBeGreaterThanOrEqual(4);

    const nonElectricalHtmlPages = [
      "index.html",
      "search.html",
      "category/dev.html",
      "category/ee.html",
      "category/electrician.html",
      "category/life.html",
      "tools/json.html",
      "tools/ohms-law.html",
      "tools/ac-power-current.html",
      "tools/bmi.html",
    ];

    for (const relPath of nonElectricalHtmlPages) {
      const html = fs.readFileSync(path.join(outDir, relPath), "utf8");
      const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map(
        (match) => match[1]
      );
      for (const chunk of electricalImplChunks) {
        expect(
          scripts.some((src) => src.includes(chunk)),
          `${relPath} unexpectedly preloaded electrical chunk ${chunk}`
        ).toBe(false);
      }
    }
  });
});
