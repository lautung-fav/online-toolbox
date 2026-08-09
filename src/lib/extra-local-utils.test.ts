import { describe, expect, it } from "vitest";
import { analyzeCocaText, binaryToHexDump, crc16Modbus, csvToJson, decodeProtobufHex, describeProtocolFrame, formatBsonText, generateTotp, jsonToCsv, jsonToSimpleYaml, parseHar, parseHexBytes, renderMindMapSvg, renderSimpleMermaidSvg, resolveRelative, sanitizeSvgMarkup, searchPurineFoods, signJwtHs256, simpleYamlToJson, verifyJwtHs256 } from "./extra-local-utils";

describe("extra local utilities", () => {
  it("renders binary data as a recognizable hex dump", () => {
    const result = binaryToHexDump(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x41]).buffer);
    expect(result.kind).toBe("PNG 图片");
    expect(result.text).toContain("89 50 4e 47");
    expect(parseHexBytes("0x01 02 ff")).toEqual(new Uint8Array([1, 2, 255]));
  });

  it("calculates common protocol checksums and fields", () => {
    const bytes = parseHexBytes("01 03 00 00 00 02");
    expect(crc16Modbus(bytes)).toBe(0x0bc4);
    expect(describeProtocolFrame("08 96 01").fields).toHaveLength(3);
    expect(decodeProtobufHex("08 96 01 12 05 68 65 6c 6c 6f").map((field) => field.field)).toEqual([1, 2]);
  });

  it("parses local structured text without fetching URLs", () => {
    expect(parseHar('{"log":{"entries":[{"request":{"method":"POST","url":"https://example.test"},"response":{"status":201},"time":12}]}}')[0].status).toBe(201);
    expect(formatBsonText('{"id":{"$oid":"abc"},"n":{"$numberLong":"2"}}')).toContain("ObjectId(abc)");
    expect(csvToJson("name,age\nAda,36")).toContain('"name": "Ada"');
    expect(jsonToCsv('[{"name":"Ada","age":36}]')).toContain("name,age");
    expect(simpleYamlToJson("name: Ada\nactive: true")).toContain('"active": true');
    expect(jsonToSimpleYaml('{"name":"Ada","active":true}')).toContain("name: \"Ada\"");
  });

  it("supports local relation and purine lookups", () => {
    expect(resolveRelative("爸爸→妈妈")).toBe("奶奶");
    expect(searchPurineFoods("鸡蛋")[0].mg).toBe(0);
  });

  it("signs and verifies HS256 JWT locally", async () => {
    const token = await signJwtHs256('{"sub":"local"}', "secret");
    const verified = await verifyJwtHs256(token, "secret");
    expect(verified.valid).toBe(true);
    expect((verified.payload as { sub: string }).sub).toBe("local");
    expect((await verifyJwtHs256(token, "wrong")).valid).toBe(false);
  });

  it("matches the RFC TOTP vector", async () => {
    expect(await generateTotp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59_000, 8, 30)).toBe("94287082");
  });

  it("renders local SVG previews with unsafe hooks removed", () => {
    expect(sanitizeSvgMarkup('<svg><script>alert(1)</script><rect onclick="alert(2)"/></svg>')).not.toContain("script");
    expect(renderSimpleMermaidSvg("graph TD\nA[开始] --> B[结束]")).toContain("开始");
    expect(renderMindMapSvg("# Root\n## Child")).toContain("Child");
    expect(analyzeCocaText("The algorithm is resilient").coverage).toBeGreaterThan(0);
  });
});
