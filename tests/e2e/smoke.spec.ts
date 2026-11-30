import { expect, test } from "@playwright/test";

test.describe("Online Toolbox Cloudflare preview smoke", () => {
  test("home renders, theme persists across reloads, and stats endpoints enforce boundary", async ({
    page,
    request,
  }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("link", { name: "工具箱" })).toBeVisible();

    await page.getByRole("button", { name: "切换主题" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    const topResponse = await request.get("/api/stats/top");
    expect(topResponse.status()).toBe(200);
    const topBody = (await topResponse.json()) as { top?: unknown };
    expect(Array.isArray(topBody.top)).toBe(true);

    const noOriginPost = await request.post("/api/stats/events", {
      data: { slug: "base64" },
    });
    expect(noOriginPost.status()).toBe(403);
    const errorBody = (await noOriginPost.json()) as { error?: string };
    expect(errorBody.error).toBe("origin_not_allowed");
  });

  test("search navigation, popular-tools ranking, and representative browser-local tools work end-to-end", async ({ page, browser }) => {
    await page.goto("/");

    const searchInput = page.getByLabel("搜索工具");
    await searchInput.fill("Base64");
    await searchInput.press("Enter");

    await expect(page).toHaveURL(/\/search\?q=Base64/);
    const base64Result = page.locator('a.directory-card[href="/tools/base64"]').first();
    await expect(base64Result).toBeVisible();

    const statsEventPromise = page.waitForResponse(
      (res) => res.url().includes("/api/stats/events") && res.request().method() === "POST",
    );
    await base64Result.click();

    await expect(page).toHaveURL(/\/tools\/base64$/);
    const statsEventResponse = await statsEventPromise;
    expect(statsEventResponse.status()).toBe(204);

    await page.locator("#base64-input").fill("hello world");
    await page.getByRole("button", { name: "编码为 Base64" }).click();
    await expect(page.locator(".result-box")).toContainText("aGVsbG8gd29ybGQ=");

    // Use a fresh context (no max-age=300 disk cache from the initial "/" load) to verify
    // cross-visitor popularity ranking on home.
    const freshContext = await browser.newContext();
    try {
      const freshPage = await freshContext.newPage();
      const topResponsePromise = freshPage.waitForResponse(
        (res) => res.url().includes("/api/stats/top") && res.request().method() === "GET",
      );
      await freshPage.goto("/");
      const topResponse = await topResponsePromise;
      expect(topResponse.status()).toBe(200);
      await expect(freshPage.locator(".popularity-hint")).toContainText("热门 · 按最近 30 天使用量排序");
      await expect(freshPage.locator(".tool-list .tool-row-main").first()).toHaveAttribute("href", "/tools/base64");
    } finally {
      await freshContext.close();
    }

    await page.goto("/tools/calculator");
    await page.locator("#expression").fill("(15 + 25) * 2");
    await expect(page.locator(".result-box")).toHaveText("80");
  });

  test("mobile viewport opens and closes sidebar drawer with zero horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const menuButton = page.getByRole("button", { name: "打开导航菜单" });
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");

    await menuButton.click();
    await expect(menuButton).toHaveAttribute("aria-expanded", "true");

    await page.keyboard.press("Escape");
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test("sidebar displays version link and navigates to /changelog on desktop and mobile", async ({ page }) => {
    await page.goto("/");

    const versionLink = page.locator("#sidebar-nav").getByRole("link", { name: /更新日志.*v0\.2\.0/ });
    await expect(versionLink).toBeVisible();
    await versionLink.click();

    await expect(page).toHaveURL(/\/changelog$/);
    await expect(page.getByRole("heading", { level: 1, name: "更新日志" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "v0.2.0" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "v0.1.0" })).toBeVisible();
    await expect(versionLink).toHaveAttribute("aria-current", "page");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const menuButton = page.getByRole("button", { name: "打开导航菜单" });
    await menuButton.click();
    await expect(versionLink).toBeVisible();
    await versionLink.click();

    await expect(page).toHaveURL(/\/changelog$/);
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});
