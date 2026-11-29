import { describe, expect, it } from "vitest";
import {
  activeCategoryFor,
  buildSearchHref,
  isSearchShortcut,
  parseHomeViewParam,
} from "./shell-navigation";

describe("shell-navigation", () => {
  it("parses ?view= query parameter and falls back to all", () => {
    expect(parseHomeViewParam("favorites")).toBe("favorites");
    expect(parseHomeViewParam("recent")).toBe("recent");
    expect(parseHomeViewParam("popular")).toBe("all");
    expect(parseHomeViewParam("Favorites")).toBe("all");
    expect(parseHomeViewParam(null)).toBe("all");
    expect(parseHomeViewParam(undefined)).toBe("all");
    expect(parseHomeViewParam("")).toBe("all");
  });

  it("recognizes Ctrl or Meta plus K search shortcut", () => {
    expect(isSearchShortcut({ code: "KeyK", key: "k", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isSearchShortcut({ code: "KeyK", key: "K", ctrlKey: false, metaKey: true })).toBe(true);
    expect(isSearchShortcut({ code: "KeyK", key: "Unidentified", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isSearchShortcut({ code: "KeyL", key: "l", ctrlKey: true, metaKey: false })).toBe(false);
    expect(isSearchShortcut({ code: "KeyK", key: "k", ctrlKey: false, metaKey: false })).toBe(false);
  });

  it("resolves active sidebar category for category and tool routes safely", () => {
    const toolCategoryBySlug = {
      "cn-mirrors": "nav",
      json: "dev",
      bmi: "life",
    };

    expect(activeCategoryFor("/category/nav", toolCategoryBySlug)).toBe("nav");
    expect(activeCategoryFor("/tools/cn-mirrors", toolCategoryBySlug)).toBe("nav");
    expect(activeCategoryFor("/tools/json", toolCategoryBySlug)).toBe("dev");
    expect(activeCategoryFor("/tools/unknown-slug", toolCategoryBySlug)).toBeUndefined();
    expect(activeCategoryFor("/tools/toString", toolCategoryBySlug)).toBeUndefined();
    expect(activeCategoryFor("/", toolCategoryBySlug)).toBeUndefined();
    expect(activeCategoryFor("/search", toolCategoryBySlug)).toBeUndefined();
    expect(activeCategoryFor("/tools/json/extra", toolCategoryBySlug)).toBeUndefined();
  });

  it("builds search hrefs for non-empty trimmed queries only", () => {
    expect(buildSearchHref("   ")).toBeNull();
    expect(buildSearchHref("")).toBeNull();
    expect(buildSearchHref("  图片 压缩 ")).toBe("/search?q=%E5%9B%BE%E7%89%87%20%E5%8E%8B%E7%BC%A9");
  });
});
