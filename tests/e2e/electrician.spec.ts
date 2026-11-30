import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { EXECUTOR_MANIFEST } from "../../src/data/executor-manifest";

const ELECTRICIAN_SLUGS =
  EXECUTOR_MANIFEST.find((group) => group.id === "electrician")?.slugs ?? [];

function loadElectricianAvoidedTermsFromGlossary(): string[] {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), "GLOSSARY.md"),
    "utf8"
  );
  const section =
    content.split("## 强电与电工领域")[1]?.split("\n## ")[0] ?? "";
  return section.split("\n").flatMap((line) => {
    const match = line.match(/^_Avoid_:\s*(.+)$/);
    return match
      ? match[1]
          .split("、")
          .map((term) => term.trim())
          .filter(Boolean)
      : [];
  });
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

test.describe("Electrician category E2E verification", () => {
  test("category sidebar navigation renders all 12 tools and search recalls electrician keywords", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);

    await page.goto("/");
    const sidebarLink = page.locator(
      '#sidebar-nav a[href="/category/electrician"]'
    );
    await expect(sidebarLink).toBeVisible();
    await expect(sidebarLink).toContainText("电工工具");
    await expect(sidebarLink).toContainText("12");

    await sidebarLink.click();
    await expect(page).toHaveURL(/\/category\/electrician$/);
    await expect(page.locator("h1")).toHaveText("电工工具");
    await expect(page.locator(".directory-toolbar")).toContainText("12 个工具");

    const cards = page.locator(".directory-grid a.directory-card");
    await expect(cards).toHaveCount(12);
    for (const slug of ELECTRICIAN_SLUGS) {
      await expect(
        page.locator(`.directory-grid a.directory-card[href="/tools/${slug}"]`)
      ).toBeVisible();
    }

    // 搜索关键词「平方线」召回线缆参考载流量与截面选择（公开文案保持受控词汇）
    const topbarSearch = page
      .getByRole("search", { name: "全站搜索" })
      .getByLabel("搜索工具");
    await topbarSearch.fill("平方线");
    await topbarSearch.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=/);

    const ampacityHit = page
      .locator('a.directory-card[href="/tools/cable-ampacity"]')
      .first();
    await expect(ampacityHit).toBeVisible();
    await expect(ampacityHit).toContainText("线缆参考载流量与截面选择");
    await ampacityHit.click();

    await expect(page).toHaveURL(/\/tools\/cable-ampacity$/);
    await expect(page.locator(".tool-workspace-header h2")).toHaveText(
      "线缆参考载流量与截面选择"
    );
    await expect(page.getByText("施工估算提示：")).toBeVisible();

    tracker.assertZeroErrors();
  });

  test("calculation accuracy, 3-tier alerts, GB redlines, and Tier A/C disclaimers render cleanly", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);

    // 1. 交流功率与电流计算（ac-power-current）
    await page.goto("/tools/ac-power-current");
    await expect(page.locator(".tool-workspace-header h2")).toHaveText(
      "交流功率与电流计算"
    );
    await expect(page.locator("#ac-power-kw")).toHaveValue("15");
    await expect(page.getByText("26.81 A").first()).toBeVisible();
    await expect(page.getByText("施工估算提示：")).toBeVisible();
    const acDetails = page
      .locator("details")
      .filter({ hasText: "计算公式、适用边界与依据国标版本" });
    await expect(acDetails).toBeVisible();
    await acDetails.locator("summary").click();
    await expect(acDetails).toContainText("GB 50052-2009");

    // 2. 线缆参考载流量与截面选择（cable-ampacity）：25°C 旧表对照 + 铝芯 < 10 mm² 红线 + 规范未列示拒插值
    await page.goto("/tools/cable-ampacity");
    await expect(page.locator(".tool-workspace-header h2")).toHaveText(
      "线缆参考载流量与截面选择"
    );
    await expect(
      page.getByRole("status").filter({ hasText: "施工估算满足载流要求" })
    ).toBeVisible();
    await expect(
      page.getByText("传统 25°C vs 现行 30°C 基准温差说明：")
    ).toBeVisible();

    await page.getByRole("button", { name: "15 kW 三相水泵" }).click();
    await page
      .getByLabel("显示传统 25°C 手册对照（1.5–35 mm² 铜芯 PVC B1）")
      .check();
    await expect(page.locator("th", { hasText: "25°C 旧表" })).toBeVisible();
    await expect(page.locator("tr", { hasText: "4 mm²" })).toContainText(
      "31 A"
    );

    await page.getByRole("button", { name: "商铺总配干线 45 kW" }).click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "XLPE 90°C 须核对开关端子耐温等级" })
    ).toBeVisible();

    await page.getByRole("button", { name: "按截面查载流" }).click();
    await page.getByRole("button", { name: "铝芯 (Al)" }).click();
    await page.locator("#ca-size").selectOption("6");
    await expect(
      page
        .locator(".tool-error")
        .filter({ hasText: "规范未列示该组合（严禁外推插值）" })
    ).toBeVisible();
    await expect(
      page
        .locator(".tool-error")
        .filter({ hasText: "违反 GB 50054-2011 固定敷设最小截面规定" })
    ).toBeVisible();

    // 3. 线路电压降计算（voltage-drop）：红(>5%) / 琥珀(3%-5%) / 绿(<=3%) 三级分级
    await page.goto("/tools/voltage-drop");
    await expect(
      page.getByRole("status").filter({ hasText: "压降校核达标" })
    ).toBeVisible();

    await page.getByRole("button", { name: "压降 > 5% 超限红线演示" }).click();
    await expect(
      page.locator(".tool-error").filter({ hasText: "压降超限告警" })
    ).toBeVisible();

    await page.locator("#vd-length").fill("20");
    await expect(
      page.getByRole("status").filter({ hasText: "支线裕度提醒" })
    ).toBeVisible();

    await page.locator("#vd-length").fill("10");
    await expect(
      page.getByRole("status").filter({ hasText: "压降校核达标" })
    ).toBeVisible();

    // 4. 断路器与漏保选型（breaker-rcd-selector）：In > Iz 保护失配红线 + 绿/琥珀分级
    await page.goto("/tools/breaker-rcd-selector");
    await expect(
      page.getByRole("status").filter({ hasText: "配合校验通过" })
    ).toBeVisible();

    await page.getByRole("button", { name: "15 kW 水泵直接起动" }).click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "直接起动电机请配合热继电器做过载保护" })
    ).toBeVisible();

    await page.getByRole("button", { name: "In > Iz 失配红线演示" }).click();
    await expect(
      page.locator(".tool-error").filter({ hasText: "保护失配红线" })
    ).toBeVisible();

    // 5. 室内照明照度与 LPD 估算（lighting-illuminance）：强制 LPD 超限红线 vs 参考 LPD 超限琥珀提醒
    await page.goto("/tools/lighting-illuminance");
    await expect(
      page.getByRole("status").filter({ hasText: "维持照度偏差达标" })
    ).toBeVisible();
    await page.locator("#lt-efficacy").fill("50");
    await expect(
      page.locator(".tool-error").filter({ hasText: "LPD 超出国标底线" })
    ).toBeVisible();

    await page.getByRole("button", { name: /档案室 \/ 资料室/ }).click();
    await page.locator("#lt-efficacy").fill("50");
    await expect(
      page.getByRole("status").filter({ hasText: "LPD 超出参考目标值" })
    ).toBeVisible();
    await expect(
      page.locator(".tool-error").filter({ hasText: "LPD 超出" })
    ).toHaveCount(0);

    tracker.assertZeroErrors();
  });

  test("all 3 interactive SVGs update state, support theme toggle, and cross-tool links stay parameterless", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);

    // 1. 电机星三角起动交互 SVG（motor-star-delta）
    await page.goto("/tools/motor-star-delta");
    const starDeltaSvg = page.locator(
      'svg[aria-label="三相电机星三角起动与热继电器整定位置示意图"]'
    );
    await expect(starDeltaSvg).toBeVisible();
    await expect(starDeltaSvg).toContainText("阶段 1：Y 星形起动中");
    await expect(starDeltaSvg).toContainText("吸合 · 容量 0.33 IN");

    await starDeltaSvg
      .locator('[aria-label="切换至 Δ 三角形运行状态"]')
      .click();
    await expect(starDeltaSvg).toContainText("阶段 2：Δ 三角形运行中");
    await expect(starDeltaSvg).toContainText("吸合 · 容量 0.58 IN");

    await page.getByRole("button", { name: /绕组相内 \/ KM1 支路/ }).click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "热继电器装于绕组相内（KM1 支路）" })
    ).toBeVisible();

    // 亮/暗主题切换验证（含 SVG 所在工具页）
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: "切换主题" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(starDeltaSvg).toBeVisible();
    await page.getByRole("button", { name: "切换主题" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // 2. 双控与多控开关接线交互 SVG（two-way-switch-wiring）
    await page.goto("/tools/two-way-switch-wiring");
    await expect(
      page.getByRole("alert").filter({ hasText: "高压触电危险与作业边界" })
    ).toBeVisible();
    const switchSvg = page.locator(
      'svg[aria-label="双控与多控开关接线交互仿真图"]'
    );
    await expect(switchSvg).toBeVisible();
    await expect(switchSvg).toContainText("A 亮");

    await switchSvg.locator('[aria-label="点击拨动 S1 开关 A 路触点"]').click();
    await expect(switchSvg).toContainText("A 灭");
    await expect(switchSvg).toContainText("安全断电");

    await page.getByRole("button", { name: "三地多控（含中途开关）" }).click();
    await expect(
      switchSvg.locator('[aria-label="点击切换中途开关直通或交叉"]')
    ).toBeVisible();
    await switchSvg
      .locator('[aria-label="点击切换中途开关直通或交叉"]')
      .click();
    await expect(switchSvg).toContainText("A 亮");

    await page.getByRole("button", { name: "演示：零线误入开关" }).click();
    await expect(
      page.locator(".tool-error").filter({ hasText: "零线误入开关隐患" })
    ).toBeVisible();
    await expect(switchSvg).toContainText(
      "错误示例：L 直接入灯座，关灯仍带 220V！"
    );

    // 3. 相序线色与接地规范 SVG（wiring-color-grounding）+ TT > 50 V 校验
    await page.goto("/tools/wiring-color-grounding");
    await expect(
      page.getByRole("alert").filter({ hasText: "高压触电危险与作业边界" })
    ).toBeVisible();
    await page
      .getByRole("tab", { name: "接地拓扑 SVG、绝缘电阻与 TT 校验" })
      .click();

    await page.getByRole("button", { name: "TN-S", exact: true }).click();
    await expect(
      page.locator('svg[aria-label="TN-S 接地系统拓扑示意图"]')
    ).toBeVisible();

    await page.getByRole("button", { name: "TN-C-S", exact: true }).click();
    await expect(
      page.locator('svg[aria-label="TN-C-S 接地系统拓扑示意图"]')
    ).toContainText("分开后 N 与 PE 严禁再次合并！");

    await page.getByRole("button", { name: "TT", exact: true }).click();
    await expect(
      page.locator('svg[aria-label="TT 接地系统拓扑示意图"]')
    ).toContainText("必须配装 RCD (≤ 30 mA)");

    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "TT 系统校验" })
        .or(page.getByRole("status").filter({ hasText: "TT 故障防护校验通过" }))
    ).toBeVisible();
    await page.getByRole("button", { name: "80 A 无漏保" }).click();
    await expect(
      page.locator(".tool-error").filter({ hasText: "TT 接触电压超限" })
    ).toBeVisible();

    // 4. 无参跨工具互链跳转（ac-power-current -> ohms-law；cable-ampacity -> breaker-rcd-selector & awg-wire-gauge）
    await page.goto("/tools/ac-power-current");
    const ohmsLink = page.locator('.tool-actions a[href="/tools/ohms-law"]');
    await expect(ohmsLink).toBeVisible();
    await ohmsLink.click();
    await expect(page).toHaveURL(/\/tools\/ohms-law$/);
    expect(page.url()).not.toContain("?");

    await page.goto("/tools/cable-ampacity");
    const cableRelatedLinks = page.locator(".tool-actions a[href^='/tools/']");
    await expect(cableRelatedLinks).toHaveCount(3);
    for (const href of await cableRelatedLinks.evaluateAll((els) =>
      els.map((el) => el.getAttribute("href"))
    )) {
      expect(href).toBeTruthy();
      expect(href).not.toContain("?");
    }

    await page
      .locator('.tool-actions a[href="/tools/breaker-rcd-selector"]')
      .click();
    await expect(page).toHaveURL(/\/tools\/breaker-rcd-selector$/);
    expect(page.url()).not.toContain("?");

    await page.goto("/tools/cable-ampacity");
    await page.locator('.tool-actions a[href="/tools/awg-wire-gauge"]').click();
    await expect(page).toHaveURL(/\/tools\/awg-wire-gauge$/);
    expect(page.url()).not.toContain("?");

    tracker.assertZeroErrors();
  });

  test("mobile 390x844 viewport renders category and SVG tool pages with zero horizontal overflow", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });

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

    await page.goto("/category/electrician");
    await expect(page.locator(".directory-grid a.directory-card")).toHaveCount(
      12
    );
    await assertNoOverflow("/category/electrician");

    await page.goto("/tools/motor-star-delta");
    await expect(
      page.locator(
        'svg[aria-label="三相电机星三角起动与热继电器整定位置示意图"]'
      )
    ).toBeVisible();
    await assertNoOverflow("/tools/motor-star-delta");

    await page.goto("/tools/two-way-switch-wiring");
    await expect(
      page.locator('svg[aria-label="双控与多控开关接线交互仿真图"]')
    ).toBeVisible();
    await assertNoOverflow("/tools/two-way-switch-wiring");

    await page.goto("/tools/wiring-color-grounding");
    await page
      .getByRole("tab", { name: "接地拓扑 SVG、绝缘电阻与 TT 校验" })
      .click();
    await expect(
      page.locator('svg[aria-label="TN-C-S 接地系统拓扑示意图"]')
    ).toBeVisible();
    await assertNoOverflow("/tools/wiring-color-grounding");

    await page.goto("/tools/cable-ampacity");
    await expect(page.locator(".tool-workspace-header h2")).toHaveText(
      "线缆参考载流量与截面选择"
    );
    await assertNoOverflow("/tools/cable-ampacity");

    tracker.assertZeroErrors();
  });

  test("all 12 rendered electrician tool pages obey GLOSSARY.md vocabulary", async ({
    page,
  }) => {
    const tracker = trackRuntimeErrors(page);
    const avoidedTerms = loadElectricianAvoidedTermsFromGlossary();
    expect(ELECTRICIAN_SLUGS).toHaveLength(12);
    expect(avoidedTerms.length).toBeGreaterThanOrEqual(10);

    for (const slug of ELECTRICIAN_SLUGS) {
      await page.goto(`/tools/${slug}`);
      await expect(page.locator(".tool-workspace")).toBeVisible();
      const bodyText = await page.locator("main").innerText();
      for (const term of avoidedTerms) {
        expect(bodyText, `${slug} leaked avoided term "${term}"`).not.toContain(
          term
        );
      }
    }

    tracker.assertZeroErrors();
  });
});
