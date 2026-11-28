import { describe, expect, it } from "vitest";
import { lookupHttpStatus, searchHttpReference } from "./http-reference";
import {
  DEFAULT_SNOWFLAKE_EPOCH,
  bytesToBase64,
  chmodInfo,
  convertCase,
  countExpandedText,
  dateToTimestamp,
  decodeBase64Text,
  decodeJwt,
  decodeMorse,
  decodeSnowflake,
  decodeUnicodeEscapes,
  deduplicateLines,
  diffJsonValues,
  encodeBase64Text,
  encodeMorse,
  encodeUnicodeEscapes,
  formatChmodSymbolic,
  detectTimestampUnit,
  formatJsonText,
  formatNdjsonText,
  generateMockData,
  generateUuidV4,
  hashText,
  hmacHex,
  md5Hex,
  jsonHighlightTokens,
  jsonToSchema,
  parseChmodMode,
  parseDelimitedText,
  parseJson,
  parseNdjson,
  parseUrlReference,
  regexHighlightSegments,
  relativeTimestamp,
  renderAsciiTable,
  runRegexPro,
  schemaToTypeScript,
  testRegex,
  timestampToDetails,
  transformUrlText,
} from "./expanded-tool-utils";

describe("expanded local tool utilities", () => {
  it("formats JSON, reports NDJSON line errors, and finds nested diffs", () => {
    expect(formatJsonText('{"name":"工具箱","items":[1,2]}')).toContain("\n  \"name\": \"工具箱\"");
    expect(formatJsonText('{ "enabled": true }', true)).toBe('{"enabled":true}');
    expect(parseNdjson('{"id":1}\n\n{"id":2}')).toHaveLength(2);
    expect(formatNdjsonText('{"id":1}\n{"id":2}')).toBe('{\n  "id": 1\n}\n{\n  "id": 2\n}');
    expect(() => parseNdjson('{"id":1}\n{broken}')).toThrow(/第 2 行/u);
    expect(diffJsonValues({ user: { name: "old" }, items: [1] }, { user: { name: "new" }, items: [1, 2] })).toEqual([
      { path: "$.user.name", kind: "changed", left: "old", right: "new" },
      { path: "$.items[1]", kind: "added", right: 2 },
    ]);
    expect(() => parseJson('{"broken":}')).toThrow(/第 1 行/u);
  });

  it("generates a JSON Schema and TypeScript from local input", () => {
    const schema = JSON.parse(jsonToSchema('{"name":"Ada","age":37,"tags":["dev"]}')) as Record<string, unknown>;
    expect(schema.type).toBe("object");
    expect((schema.properties as Record<string, unknown>).age).toEqual({ type: "integer" });
    const types = schemaToTypeScript(JSON.stringify({ type: "object", properties: { name: { type: "string" }, tags: { type: "array", items: { type: "string" } } }, required: ["name"] }));
    expect(types).toContain("export interface Root");
    expect(types).toContain("name: string;");
    expect(types).toContain("tags?: Array<string>;");
  });

  it("handles URL, Unicode, text statistics, deduplication, Morse, and case conversion", () => {
    expect(transformUrlText("hello world?x=1", "encode-component")).toBe("hello%20world%3Fx%3D1");
    expect(transformUrlText("hello%20world", "decode-component")).toBe("hello world");
    expect(parseUrlReference("https://user:pass@example.com:8443/a?x=1&x=2#top")).toMatchObject({ protocol: "https:", host: "example.com:8443", pathname: "/a", query: { x: ["1", "2"] }, isRelative: false });
    expect(parseUrlReference("/docs/index.html")).toMatchObject({ pathname: "/docs/index.html", isRelative: true, origin: "", protocol: "", host: "" });
    expect(encodeUnicodeEscapes("你好🙂")).toBe("\\u4f60\\u597d\\ud83d\\ude42");
    expect(decodeUnicodeEscapes("\\u4f60\\u597d\\u{1F642}")).toBe("你好🙂");
    expect(countExpandedText("你好 world\n\n第二行")).toMatchObject({ characters: 13, nonWhitespace: 10, chineseCharacters: 5, words: 3, lines: 3, paragraphs: 2 });
    expect(deduplicateLines("A\n a \n\nb\nA", { trim: true, ignoreCase: true, dropEmpty: true })).toEqual({ text: "A\nb", total: 5, kept: 2, removed: 3 });
    expect(deduplicateLines("", { trim: true, ignoreCase: false, dropEmpty: true })).toEqual({ text: "", total: 0, kept: 0, removed: 0 });
    expect(encodeMorse("SOS!")).toEqual({ value: "... --- ... -.-.--", unsupported: [] });
    expect(decodeMorse("... --- ... / .-" )).toEqual({ value: "SOS A", unsupported: [] });
    expect(convertCase("hello world_value", "pascal")).toBe("HelloWorldValue");
    expect(convertCase("helloWorld", "snake")).toBe("hello_world");
  });

  it("uses browser-standard encoding, hashing, UUIDs, JWT decoding, and regex execution", async () => {
    const encoded = encodeBase64Text("工具箱 · local");
    expect(decodeBase64Text(encoded)).toBe("工具箱 · local");
    expect(bytesToBase64(new Uint8Array([0, 255, 1]))).toBe("AP8B");
    expect(await hashText("abc", "SHA-256")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(generateUuidV4(3)).toHaveLength(3);
    expect(generateUuidV4(1)[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu);

    const jwtPart = (value: unknown) => encodeBase64Text(JSON.stringify(value)).replace(/=+$/u, "").replace(/\+/gu, "-").replace(/\//gu, "_");
    const decoded = decodeJwt(`${jwtPart({ alg: "none", typ: "JWT" })}.${jwtPart({ sub: "local", exp: 4102444800 })}.signature`);
    expect(decoded.header).toEqual({ alg: "none", typ: "JWT" });
    expect(decoded.payload).toEqual({ sub: "local", exp: 4102444800 });
    expect(decoded.isExpired).toBe(false);

    expect(testRegex("(工具)(箱)", "", "工具箱工具箱")).toMatchObject({ flags: "g", matches: [{ value: "工具箱", index: 0, captures: ["工具", "箱"] }, { index: 3 }] });
    expect(runRegexPro("\\d+", "g", "a12 b3", "[$&]").replaced).toBe("a[12] b[3]");
  });

  it("converts timestamps, mock schemas, delimited text, and ASCII tables", () => {
    expect(timestampToDetails(0, "seconds")).toMatchObject({ iso: "1970-01-01T00:00:00.000Z", milliseconds: 0 });
    expect(dateToTimestamp("1970-01-01T00:00:00.000Z", "seconds")).toBe(0);
    const mock = generateMockData(JSON.stringify({ type: "object", properties: { id: { type: "integer", minimum: 1, maximum: 1 }, email: { type: "string", format: "email" }, active: { type: "boolean" } } }), 2, () => 0.75);
    expect(mock).toHaveLength(2);
    expect(mock[0]).toMatchObject({ id: 1, email: "user7500@example.com", active: true });
    expect(parseDelimitedText('name,\"note, with comma\"\nAda,ok')).toEqual([["name", "note, with comma"], ["Ada", "ok"]]);
    expect(renderAsciiTable([["Name", "Age"], ["Ada", "37"]])).toBe("+------+-----+\n| Name | Age |\n+======+=====+\n| Ada  | 37  |\n+------+-----+");
  });

  it("round-trips chmod, decodes Snowflake fields, and searches HTTP references", () => {
    expect(parseChmodMode("755")).toBe(0o755);
    expect(formatChmodSymbolic(0o755)).toBe("rwxr-xr-x");
    expect(parseChmodMode("rwxr-xr-x")).toBe(0o755);
    expect(chmodInfo("4755")).toMatchObject({ octal: "4755", symbolic: "rwsr-xr-x", special: "4" });
    expect(chmodInfo("1755").symbolic).toBe("rwxr-xr-t");

    const timestampPart = BigInt(123456789);
    const snowflakeId = ((timestampPart << BigInt(22)) | (BigInt(7) << BigInt(17)) | (BigInt(12) << BigInt(12)) | BigInt(99)).toString();
    expect(decodeSnowflake(snowflakeId, DEFAULT_SNOWFLAKE_EPOCH)).toMatchObject({ datacenterId: 7, workerId: 12, sequence: 99, rawTimestamp: "123456789" });
    expect(lookupHttpStatus(404)?.phrase).toBe("Not Found");
    expect(searchHttpReference("429").statuses[0].description).toContain("频率");
    expect(searchHttpReference("GET").methods[0]).toMatchObject({ method: "GET", safe: true });
  });
});

// ticket #19 重叠工具补缺：MD5 / 时间戳自动识别 / 正则上限与高亮 / JSON 缩进 / URL 加号处理
describe("expanded tool utilities overlap gaps (ticket #19)", () => {
  it("computes MD5 for known vectors, including UTF-8 text", () => {
    expect(md5Hex("")).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(md5Hex("hello world")).toBe("5eb63bbbe01eeed093cb22bb8f5acdc3");
    expect(md5Hex("a")).toBe("0cc175b9c0f1b6a831c399e269772661");
    expect(md5Hex("工具箱")).toBe("59ddf3cc5c481ff4fa090262e6747a74");
    expect(md5Hex("The quick brown fox jumps over the lazy dog")).toBe("9e107d9d372bb6826bd81d3542a419d6");
  });

  it("detects timestamp units automatically and renders relative time against a fixed clock", () => {
    expect(detectTimestampUnit(1764307200)).toBe("seconds");
    expect(detectTimestampUnit(1764307200000)).toBe("milliseconds");
    expect(detectTimestampUnit(-1764307200000)).toBe("milliseconds");
    expect(detectTimestampUnit(999_999_999_99)).toBe("seconds");
    expect(detectTimestampUnit(Number.NaN)).toBe("seconds");

    const now = 1_700_000_000_000;
    expect(relativeTimestamp(now - 30_000, now)).toBe("30 秒前");
    expect(relativeTimestamp(now, now)).toBe("1 秒前");
    expect(relativeTimestamp(now - 120_000, now)).toBe("2 分钟前");
    expect(relativeTimestamp(now - 3 * 3_600_000, now)).toBe("3 小时前");
    expect(relativeTimestamp(now - 2 * 86_400_000, now)).toBe("2 天前");
    expect(relativeTimestamp(now + 90_000, now)).toBe("2 分钟后");
  });

  it("caps regex matches at 2000 with a flag and keeps normal results uncapped", () => {
    const capped = testRegex("a", "g", "a".repeat(2500));
    expect(capped.matches).toHaveLength(2000);
    expect(capped.capped).toBe(true);
    const normal = testRegex("a", "g", "aa");
    expect(normal.matches).toHaveLength(2);
    expect(normal.capped).toBe(false);
    expect(testRegex("a", "g", "aa")).toMatchObject({ flags: "g", matches: [{ value: "a", index: 0 }, { value: "a", index: 1 }] });
  });

  it("builds highlight segments aligned with regex matches", () => {
    const { matches } = testRegex("\\d+", "g", "a12b3");
    expect(regexHighlightSegments("a12b3", matches)).toEqual([
      { text: "a", matched: false },
      { text: "12", matched: true },
      { text: "b", matched: false },
      { text: "3", matched: true },
    ]);
    expect(regexHighlightSegments("abc", [])).toEqual([{ text: "abc", matched: false }]);
    expect(regexHighlightSegments("", testRegex("x", "g", "").matches).some((segment) => segment.matched)).toBe(false);
  });

  it("formats JSON with a configurable indent and keeps compact mode unchanged", () => {
    expect(formatJsonText('{"a":{"b":1}}', false, 4)).toBe('{\n    "a": {\n        "b": 1\n    }\n}');
    expect(formatJsonText('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(formatJsonText('{ "a": 1 }', true)).toBe('{"a":1}');
  });

  it("optionally converts plus signs to spaces when decoding URLs", () => {
    expect(transformUrlText("a+b%20c", "decode-component", true)).toBe("a b c");
    expect(transformUrlText("a+b", "decode-component")).toBe("a+b");
    expect(transformUrlText("a+b%20c", "decode-uri", true)).toBe("a b c");
    expect(transformUrlText("a+b", "encode-component", true)).toBe("a%2Bb");
  });
});

// ticket #21a JSON 语法高亮：对齐本地版 jsonHighlight 五类着色语义（key/str/num/bool/null + plain）
describe("json highlight tokens (ticket #21a)", () => {
  it("classifies keys, strings, numbers, booleans and null in formatted JSON output", () => {
    const tokens = jsonHighlightTokens('{\n  "name": "工具箱",\n  "count": 42,\n  "ok": true,\n  "missing": null\n}');
    expect(tokens).toEqual([
      { text: "{\n  ", kind: "plain" },
      { text: '"name":', kind: "key" },
      { text: " ", kind: "plain" },
      { text: '"工具箱"', kind: "str" },
      { text: ",\n  ", kind: "plain" },
      { text: '"count":', kind: "key" },
      { text: " ", kind: "plain" },
      { text: "42", kind: "num" },
      { text: ",\n  ", kind: "plain" },
      { text: '"ok":', kind: "key" },
      { text: " ", kind: "plain" },
      { text: "true", kind: "bool" },
      { text: ",\n  ", kind: "plain" },
      { text: '"missing":', kind: "key" },
      { text: " ", kind: "plain" },
      { text: "null", kind: "null" },
      { text: "\n}", kind: "plain" },
    ]);
  });

  it("keeps escape sequences and non-ASCII keys inside a single token", () => {
    const tokens = jsonHighlightTokens('{"a":"he said \\"hi\\"\\nnext","工具":"\\u5de5\\u5177"}');
    expect(tokens).toEqual([
      { text: "{", kind: "plain" },
      { text: '"a":', kind: "key" },
      { text: '"he said \\"hi\\"\\nnext"', kind: "str" },
      { text: ",", kind: "plain" },
      { text: '"工具":', kind: "key" },
      { text: '"\\u5de5\\u5177"', kind: "str" },
      { text: "}", kind: "plain" },
    ]);
  });

  it("splits exponent and negative numbers without losing plain punctuation", () => {
    expect(jsonHighlightTokens("[1.5e10,-2.3E-4,0.5e+2]")).toEqual([
      { text: "[", kind: "plain" },
      { text: "1.5e10", kind: "num" },
      { text: ",", kind: "plain" },
      { text: "-2.3E-4", kind: "num" },
      { text: ",", kind: "plain" },
      { text: "0.5e+2", kind: "num" },
      { text: "]", kind: "plain" },
    ]);
  });

  it("handles nested structures, keeps tokens lossless and degrades on non-JSON text", () => {
    const nested = '{"o":{"arr":[1,true,null,"x"],"empty":{}}}';
    const tokens = jsonHighlightTokens(nested);
    expect(tokens.map(({ text }) => text).join("")).toBe(nested);
    expect(tokens.filter(({ kind }) => kind !== "plain")).toEqual([
      { text: '"o":', kind: "key" },
      { text: '"arr":', kind: "key" },
      { text: "1", kind: "num" },
      { text: "true", kind: "bool" },
      { text: "null", kind: "null" },
      { text: '"x"', kind: "str" },
      { text: '"empty":', kind: "key" },
    ]);
    expect(jsonHighlightTokens("not json at all")).toEqual([{ text: "not json at all", kind: "plain" }]);
  });
});

// ticket #23 hash 补缺：HMAC（WebCrypto subtle.sign，SHA-1/256/384/512；WebCrypto 无 MD5-HMAC）
describe("expanded tool utilities HMAC (ticket #23)", () => {
  it("reproduces RFC 4231 test vectors for HMAC-SHA-1/256", async () => {
    const blockKey = String.fromCharCode(0x0b).repeat(20);
    expect(await hmacHex("SHA-256", blockKey, "Hi There")).toBe("b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7");
    expect(await hmacHex("SHA-256", "Jefe", "what do ya want for nothing?")).toBe("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
    expect(await hmacHex("SHA-1", "Jefe", "what do ya want for nothing?")).toBe("effcdf6ae5eb2fa2d27416d5f184df9c259a7c79");
  });

  it("matches node:crypto HMAC for all supported algorithms with UTF-8 key and message", async () => {
    const { createHmac } = await import("node:crypto");
    const key = "s3cret-密钥";
    const message = "工具箱 · browser-local";
    for (const algorithm of ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const) {
      expect(await hmacHex(algorithm, key, message)).toBe(createHmac(algorithm.toLowerCase(), key).update(message, "utf8").digest("hex"));
    }
  });

  it("rejects an empty HMAC key per the WebCrypto spec", async () => {
    await expect(hmacHex("SHA-256", "", "message")).rejects.toThrow();
  });
});
