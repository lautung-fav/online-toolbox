import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";
import {
  compareSemver,
  parseChangelog,
  parseInlineMarkdown,
  validateChangelog,
} from "./changelog";
import { loadChangelog } from "./changelog-server";

describe("changelog", () => {
  it("keeps root CHANGELOG.md valid and synchronized with package.json", () => {
    const markdown = readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8");
    expect(validateChangelog(markdown, packageJson.version)).toEqual([]);

    const loaded = loadChangelog();
    expect(loaded.version).toBe(packageJson.version);
    expect(loaded.entries.length).toBeGreaterThanOrEqual(2);
    expect(loaded.entries[0]?.version).toBe(packageJson.version);
  });

  it("parses summary, categorized items, inline code, and safe links", () => {
    const sample = `# 更新日志

## [0.2.0] - 2026-11-30

全站新增版本号展示与 \`/changelog\` 页面。

### 新增

- 点击侧边栏版本号前往 [更新日志](/changelog)。

### 修复

- 修复 [电气工程](/category/electrical) 链接跳转。
`;

    const parsed = parseChangelog(sample);
    expect(parsed.errors).toEqual([]);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]?.version).toBe("0.2.0");
    expect(parsed.entries[0]?.date).toBe("2026-11-30");
    expect(parsed.entries[0]?.summary).toEqual([
      { type: "text", text: "全站新增版本号展示与 " },
      { type: "code", code: "/changelog" },
      { type: "text", text: " 页面。" },
    ]);
    expect(parsed.entries[0]?.sections).toEqual([
      {
        kind: "新增",
        items: [
          [
            { type: "text", text: "点击侧边栏版本号前往 " },
            { type: "link", label: "更新日志", href: "/changelog" },
            { type: "text", text: "。" },
          ],
        ],
      },
      {
        kind: "修复",
        items: [
          [
            { type: "text", text: "修复 " },
            { type: "link", label: "电气工程", href: "/category/electrical" },
            { type: "text", text: " 链接跳转。" },
          ],
        ],
      },
    ]);
  });

  it("treats unsafe link schemes as plain text", () => {
    expect(parseInlineMarkdown("点此 [测试](javascript:alert(1)) 文本")).toEqual([
      { type: "text", text: "点此 [测试](javascript:alert(1)) 文本" },
    ]);
  });

  it("rejects mismatched package version, invalid dates, out-of-order versions, and empty sections", () => {
    const broken = `# 更新日志

## [0.1.0] - 2026-02-30

### 杂项

- 无效分组。

## [0.2.0] - 2026-11-30

### 新增
`;

    const errors = validateChangelog(broken, "0.3.0");
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("发布日期无效：2026-02-30"),
        expect.stringContaining("不支持的分组标题「杂项」"),
        expect.stringContaining("版本 0.1.0 至少需要包含一个变更分组"),
        expect.stringContaining("版本 0.2.0 的「新增」分组不能为空"),
        expect.stringContaining("版本号必须按降序排列"),
        expect.stringContaining("package.json 版本号 (0.3.0) 与 CHANGELOG.md 最新条目 (0.1.0) 不一致"),
      ]),
    );
  });

  it("compares SemVer numbers numerically and orders prereleases before stable", () => {
    expect(compareSemver("0.10.0", "0.2.0")).toBeGreaterThan(0);
    expect(compareSemver("1.0.0", "1.0.0-rc.1")).toBeGreaterThan(0);
    expect(compareSemver("0.2.0", "0.2.0")).toBe(0);
  });
});
