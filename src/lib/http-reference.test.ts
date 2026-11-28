import { describe, expect, it } from "vitest";
import {
  filterHttpCodes,
  HTTP_METHOD_REFERENCES,
  HTTP_STATUS_REFERENCES,
  lookupHttpStatus,
  searchHttpReference,
} from "./http-reference";

// lautung/online-toolbox#24：合并 ee-utils HTTP_CODES（35 条）与 expanded-tool-utils
// HTTP_STATUS_REFERENCES（29 条）为单一数据源，英文短语统一 RFC 9110 现行口径。
describe("HTTP 状态码单一数据源", () => {
  it("合并后共 35 条，码点唯一且升序（本地 35 条与远程 29 条的并集）", () => {
    expect(HTTP_STATUS_REFERENCES).toHaveLength(35);
    const codes = HTTP_STATUS_REFERENCES.map((entry) => entry.code);
    expect(codes).toEqual([
      100, 101, 200, 201, 202, 204, 206, 301, 302, 303, 304, 307, 308, 400, 401, 403, 404, 405,
      408, 409, 410, 413, 414, 415, 418, 422, 429, 431, 451, 500, 501, 502, 503, 504, 505,
    ]);
    expect(new Set(codes).size).toBe(35);
  });

  it("每条都带分类与中文说明，分类沿用远程表「1xx 信息」式口径", () => {
    for (const entry of HTTP_STATUS_REFERENCES) {
      expect(entry.category).toMatch(/^[1-5]xx (信息|成功|重定向|客户端错误|服务端错误)$/);
      expect(entry.phrase.length).toBeGreaterThan(0);
      expect(entry.description.endsWith("。")).toBe(true);
    }
  });

  it("英文短语为 RFC 9110 现行口径（413/422 更名）", () => {
    expect(lookupHttpStatus(413)?.phrase).toBe("Content Too Large");
    expect(lookupHttpStatus(422)?.phrase).toBe("Unprocessable Content");
  });

  it("远程表原有条目保留关键内容（404 查找、429 搜索）", () => {
    expect(lookupHttpStatus(404)).toMatchObject({ code: 404, phrase: "Not Found", category: "4xx 客户端错误" });
    expect(searchHttpReference("429").statuses[0].description).toContain("频率");
  });

  it("本地版独有的 6 条并入（303/414/418/431/451/505）并补齐分类", () => {
    expect(lookupHttpStatus(303)).toMatchObject({ phrase: "See Other", category: "3xx 重定向" });
    expect(lookupHttpStatus(414)).toMatchObject({ phrase: "URI Too Long", category: "4xx 客户端错误" });
    expect(lookupHttpStatus(418)).toMatchObject({ phrase: "I'm a teapot", category: "4xx 客户端错误" });
    expect(lookupHttpStatus(431)).toMatchObject({ phrase: "Request Header Fields Too Large", category: "4xx 客户端错误" });
    expect(lookupHttpStatus(451)).toMatchObject({ phrase: "Unavailable For Legal Reasons", category: "4xx 客户端错误" });
    expect(lookupHttpStatus(505)).toMatchObject({ phrase: "HTTP Version Not Supported", category: "5xx 服务端错误" });
  });

  it("lookupHttpStatus 对不存在的码点返回 undefined", () => {
    expect(lookupHttpStatus(499)).toBeUndefined();
    expect(lookupHttpStatus(999)).toBeUndefined();
  });
});

describe("HTTP 参考搜索与筛选", () => {
  it("searchHttpReference：按码点 / 短语 / 说明匹配（大小写不敏感）", () => {
    expect(searchHttpReference("404").statuses.map((entry) => entry.code)).toEqual([404]);
    expect(searchHttpReference("not found").statuses.map((entry) => entry.code)).toEqual([404]);
    expect(searchHttpReference("TEAPOT").statuses.map((entry) => entry.code)).toEqual([418]);
    expect(searchHttpReference("限流").statuses.map((entry) => entry.code)).toEqual([429]);
    expect(searchHttpReference("redirect").statuses.map((entry) => entry.code)).toEqual([307, 308]);
  });

  it("searchHttpReference：分类参与匹配（分类词与 2xx 命中对应条目）", () => {
    expect(searchHttpReference("2xx").statuses.map((entry) => entry.code)).toEqual([200, 201, 202, 204, 206]);
    expect(searchHttpReference("客户端错误").statuses).toHaveLength(16);
    expect(searchHttpReference("重定向").statuses.map((entry) => entry.code)).toEqual([301, 302, 303, 304, 307, 308]);
  });

  it("searchHttpReference：空查询（含纯空白）返回全表与全部方法", () => {
    expect(searchHttpReference("").statuses).toHaveLength(35);
    expect(searchHttpReference("   ").statuses).toHaveLength(35);
    expect(searchHttpReference("").methods).toHaveLength(HTTP_METHOD_REFERENCES.length);
  });

  it("searchHttpReference：无命中时返回空数组", () => {
    expect(searchHttpReference("无此内容999xyz").statuses).toEqual([]);
    expect(searchHttpReference("无此内容999xyz").methods).toEqual([]);
  });

  it("filterHttpCodes：与 searchHttpReference 的状态码口径一致（供 ee-tools 筛选）", () => {
    expect(filterHttpCodes("404").map((entry) => entry.code)).toEqual([404]);
    expect(filterHttpCodes("")).toHaveLength(35);
    expect(filterHttpCodes("   ")).toHaveLength(35);
    expect(filterHttpCodes("2xx").map((entry) => entry.code)).toEqual([200, 201, 202, 204, 206]);
  });
});

describe("HTTP 方法参考表", () => {
  it("8 个常用方法，顺序与远程 http-ref 工具一致", () => {
    expect(HTTP_METHOD_REFERENCES.map((entry) => entry.method)).toEqual([
      "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "TRACE",
    ]);
  });

  it("safe / idempotent 标注正确（GET/HEAD/OPTIONS/TRACE 安全；GET/PUT/DELETE/HEAD/OPTIONS/TRACE 幂等）", () => {
    const byMethod = Object.fromEntries(HTTP_METHOD_REFERENCES.map((entry) => [entry.method, entry]));
    expect(byMethod.GET).toMatchObject({ safe: true, idempotent: true });
    expect(byMethod.HEAD).toMatchObject({ safe: true, idempotent: true });
    expect(byMethod.OPTIONS).toMatchObject({ safe: true, idempotent: true });
    expect(byMethod.TRACE).toMatchObject({ safe: true, idempotent: true });
    expect(byMethod.PUT).toMatchObject({ safe: false, idempotent: true });
    expect(byMethod.DELETE).toMatchObject({ safe: false, idempotent: true });
    expect(byMethod.POST).toMatchObject({ safe: false, idempotent: false });
    expect(byMethod.PATCH).toMatchObject({ safe: false, idempotent: false });
  });

  it("searchHttpReference：方法按 method 与说明匹配", () => {
    expect(searchHttpReference("GET").methods.map((entry) => entry.method)).toEqual(["GET"]);
    expect(searchHttpReference("删除").methods.map((entry) => entry.method)).toEqual(["DELETE"]);
  });
});
