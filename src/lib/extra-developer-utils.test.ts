import { describe, expect, it } from "vitest";
import {
  analyzeIp,
  cronNextOccurrences,
  diffLines,
  dockerComposeYaml,
  dockerRunCommand,
  estimateLlmTokens,
  formatCode,
  generateGitignore,
  hexToText,
  hexToTextLenient,
  markdownToWechat,
  parseUserAgent,
  searchEmoji,
  textToHex,
  tokenizeRegex,
  validateJsonSchema,
  validateXml,
} from "./extra-developer-utils";

describe("extra developer utilities", () => {
  it("computes line additions and removals", () => {
    expect(diffLines("a\nb", "a\nc")).toEqual([
      { kind: "same", text: "a", leftLine: 1, rightLine: 1 },
      { kind: "added", text: "c", rightLine: 2 },
      { kind: "removed", text: "b", leftLine: 2 },
    ]);
  });

  it("validates a JSON schema subset", () => {
    expect(validateJsonSchema('{"age":-1}', '{"type":"object","required":["name"],"properties":{"age":{"type":"integer","minimum":0}}}')).toEqual([
      { path: "$.name", message: "缺少必填字段" },
      { path: "$.age", message: "不能小于 0" },
    ]);
    expect(validateJsonSchema('{"name":"Ada"}', '{"type":"object","required":["name"]}')).toEqual([]);
  });

  it("finds future cron occurrences", () => {
    const from = new Date("2026-08-09T12:01:00Z");
    const result = cronNextOccurrences("*/5 * * * *", from, 2);
    expect(result.map((item) => item.date.toISOString())).toEqual(["2026-08-09T12:05:00.000Z", "2026-08-09T12:10:00.000Z"]);
  });

  it("tokenizes regex and converts markdown", () => {
    expect(tokenizeRegex("^(a|b)+\\d$").map((token) => token.type)).toEqual(["anchor", "group", "literal", "alternation", "literal", "group", "quantifier", "escape", "anchor"]);
    expect(markdownToWechat("# Hi\n\n**bold**").html).toContain("<h1>Hi</h1>");
  });

  it("formats JSON and handles hex text", () => {
    expect(formatCode('{"a":1}', "json")).toBe('{\n  "a": 1\n}');
    expect(hexToText("E5 B7 A5 E5 85 B7")).toBe("工具");
    expect(textToHex("A")).toBe("41");
  });

  it("estimates tokens without claiming exact model tokenization", () => {
    expect(estimateLlmTokens("hello world").characters).toBe(11);
    expect(estimateLlmTokens("").tokens).toBe(0);
  });

  it("parses local-only user agent and IP input", () => {
    expect(parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0")).toMatchObject({ browser: "Chrome", operatingSystem: "Windows", device: "桌面设备" });
    expect(analyzeIp("192.168.1.10")).toMatchObject({ kind: "ipv4", scope: "private" });
    expect(analyzeIp("not-an-ip").kind).toBe("invalid");
  });

  it("validates XML and filters the built-in emoji catalog", () => {
    expect(validateXml("<root><item /></root>")).toEqual([]);
    expect(validateXml("<root><item></root>")).toHaveLength(2);
    expect(searchEmoji("开心").some((item) => item.emoji === "😀")).toBe(true);
  });

  it("generates safe local templates and commands", () => {
    expect(generateGitignore(["node", "windows"])).toContain("node_modules/");
    expect(dockerRunCommand("node:22-alpine", "app", "3000:3000")).toContain("docker run");
    expect(dockerComposeYaml("app", "node:22-alpine")).toContain("services:");
    expect(() => dockerRunCommand("bad image")).toThrow();
  });

  it("controls hex output case and tolerates odd nibbles (ticket #19)", () => {
    expect(textToHex("abc")).toBe("61 62 63");
    expect(textToHex("工", "upper")).toBe("E5 B7 A5");
    expect(hexToTextLenient("E5 B7 A5")).toEqual({ text: "工", droppedNibble: false });
    expect(hexToTextLenient("0xE5B7A5E")).toEqual({ text: "工", droppedNibble: true });
    expect(hexToTextLenient("e5;b7;a5")).toEqual({ text: "工", droppedNibble: false });
    expect(hexToTextLenient("")).toEqual({ text: "", droppedNibble: false });
    expect(() => hexToText("E5B7A5E")).toThrow(/偶数位/u);
  });
});
