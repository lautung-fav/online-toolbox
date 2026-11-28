import { describe, expect, it } from "vitest";
import { parseHomeViewParam } from "./home-view";

describe("parseHomeViewParam", () => {
  it("把 ?view=favorites 解析为收藏视图", () => {
    expect(parseHomeViewParam("favorites")).toBe("favorites");
  });

  it("把 ?view=recent 解析为最近使用视图", () => {
    expect(parseHomeViewParam("recent")).toBe("recent");
  });

  it("未知取值回落到全部工具视图", () => {
    expect(parseHomeViewParam("popular")).toBe("all");
    expect(parseHomeViewParam("Favorites")).toBe("all");
  });

  it("缺少参数或空值回落到全部工具视图", () => {
    expect(parseHomeViewParam(null)).toBe("all");
    expect(parseHomeViewParam(undefined)).toBe("all");
    expect(parseHomeViewParam("")).toBe("all");
  });
});
