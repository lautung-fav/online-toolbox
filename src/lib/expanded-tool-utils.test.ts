import { describe, expect, it } from "vitest";
import {
  DEFAULT_SNOWFLAKE_EPOCH,
  HASH_FILE_MAX_BYTES,
  assertHashFileSize,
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
  hashBytes,
  hashText,
  hmacBytes,
  hmacHex,
  md5Bytes,
  md5Hex,
  jsonHighlightTokens,
  jsonToSchema,
  parseChmodMode,
  parseDelimitedText,
  parseJson,
  parseNdjson,
  parseUrlReference,
  regexHighlightTree,
  relativeTimestamp,
  type RegexHighlightNode,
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

  it("round-trips chmod and decodes Snowflake fields", () => {
    expect(parseChmodMode("755")).toBe(0o755);
    expect(formatChmodSymbolic(0o755)).toBe("rwxr-xr-x");
    expect(parseChmodMode("rwxr-xr-x")).toBe(0o755);
    expect(chmodInfo("4755")).toMatchObject({ octal: "4755", symbolic: "rwsr-xr-x", special: "4" });
    expect(chmodInfo("1755").symbolic).toBe("rwxr-xr-t");

    const timestampPart = BigInt(123456789);
    const snowflakeId = ((timestampPart << BigInt(22)) | (BigInt(7) << BigInt(17)) | (BigInt(12) << BigInt(12)) | BigInt(99)).toString();
    expect(decodeSnowflake(snowflakeId, DEFAULT_SNOWFLAKE_EPOCH)).toMatchObject({ datacenterId: 7, workerId: 12, sequence: 99, rawTimestamp: "123456789" });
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

  // ticket #21b：正则高亮预览改用树结构（整匹配 + 捕获组偏移），替换 #19 的平面分段 regexHighlightSegments。
  it("annotates each regex match with the input offsets of its capture groups (ticket #21b)", () => {
    const { matches } = testRegex("(工具)(箱|包)", "g", "工具箱和工具包");
    expect(matches[0].groupRanges).toEqual([{ index: 1, start: 0, end: 2 }, { index: 2, start: 2, end: 3 }]);
    expect(matches[1].groupRanges).toEqual([{ index: 1, start: 4, end: 6 }, { index: 2, start: 6, end: 7 }]);
    expect(testRegex("a", "g", "aa").matches[0].groupRanges).toEqual([]);
  });

  it("keeps unmatched capture groups out of groupRanges and aligns named groups (ticket #21b)", () => {
    const { matches } = testRegex("(a)|(b)", "g", "ab");
    expect(matches[0].captures).toEqual(["a", undefined]);
    expect(matches[0].groupRanges).toEqual([{ index: 1, start: 0, end: 1 }]);
    expect(matches[1].groupRanges).toEqual([{ index: 2, start: 1, end: 2 }]);
    const named = testRegex("(?<year>\\d{4})-(?<month>\\d{2})", "", "2026-11");
    expect(named.matches[0].groupRanges).toEqual([{ index: 1, start: 0, end: 4 }, { index: 2, start: 5, end: 7 }]);
    expect(testRegex("a", "dg", "aa").matches[0].groupRanges).toEqual([]);
  });

  it("builds a highlight tree with whole matches, capture groups and plain gaps (ticket #21b)", () => {
    const { matches } = testRegex("(工具)(箱|包)", "g", "工具箱和工具包");
    expect(regexHighlightTree("工具箱和工具包", matches)).toEqual([
      {
        text: "工具箱",
        kind: "match",
        children: [
          { text: "工具", kind: "group", groupIndex: 1 },
          { text: "箱", kind: "group", groupIndex: 2 },
        ],
      },
      { text: "和", kind: "plain" },
      {
        text: "工具包",
        kind: "match",
        children: [
          { text: "工具", kind: "group", groupIndex: 1 },
          { text: "包", kind: "group", groupIndex: 2 },
        ],
      },
    ]);
    expect(regexHighlightTree("abc", [])).toEqual([{ text: "abc", kind: "plain" }]);
  });

  it("nests capture groups recursively and keeps match-internal plain parts (ticket #21b)", () => {
    const { matches } = testRegex("((a)(b))c", "g", "abcXabc");
    const nestedChildren = [
      {
        text: "ab",
        kind: "group",
        groupIndex: 1,
        children: [
          { text: "a", kind: "group", groupIndex: 2 },
          { text: "b", kind: "group", groupIndex: 3 },
        ],
      },
      { text: "c", kind: "plain" },
    ];
    expect(regexHighlightTree("abcXabc", matches)).toEqual([
      { text: "abc", kind: "match", children: nestedChildren },
      { text: "X", kind: "plain" },
      { text: "abc", kind: "match", children: nestedChildren },
    ]);
  });

  it("keeps the tree lossless, skips empty matches, and degrades without group ranges (ticket #21b)", () => {
    const joinNodes = (nodes: RegexHighlightNode[]): string => nodes.map((node) => (node.children ? joinNodes(node.children) : node.text)).join("");
    const collectGroupIndexes = (nodes: RegexHighlightNode[]): number[] =>
      nodes.flatMap((node) => (node.kind === "group" ? [node.groupIndex as number, ...collectGroupIndexes(node.children ?? [])] : collectGroupIndexes(node.children ?? [])));
    const input = "箱a12b3箱🙂箱";
    const { matches } = testRegex("(\\d+)|(箱)|(🙂)", "g", input);
    const tree = regexHighlightTree(input, matches);
    expect(joinNodes(tree)).toBe(input);
    expect(tree.filter((node) => node.kind === "match").every((node) => node.groupIndex === undefined)).toBe(true);
    expect(collectGroupIndexes(tree)).toEqual([2, 1, 1, 2, 3, 2]);
    expect(regexHighlightTree("ab", testRegex("x*", "g", "ab").matches)).toEqual([{ text: "ab", kind: "plain" }]);
    expect(regexHighlightTree("", testRegex("x", "g", "").matches)).toEqual([]);
    expect(regexHighlightTree("ab", [{ value: "ab", index: 0, captures: ["ab"], namedCaptures: {}, groupRanges: [] }])).toEqual([{ text: "ab", kind: "match" }]);
  });

  it("keeps zero-distance nested groups (identical ranges) visible in the tree (ticket #21b)", () => {
    const { matches } = testRegex("工(具)((箱|包))", "g", "工具箱");
    expect(matches[0].groupRanges).toEqual([{ index: 1, start: 1, end: 2 }, { index: 2, start: 2, end: 3 }, { index: 3, start: 2, end: 3 }]);
    expect(regexHighlightTree("工具箱", matches)).toEqual([
      {
        text: "工具箱",
        kind: "match",
        children: [
          { text: "工", kind: "plain" },
          { text: "具", kind: "group", groupIndex: 1 },
          { text: "箱", kind: "group", groupIndex: 2, children: [{ text: "箱", kind: "group", groupIndex: 3 }] },
        ],
      },
    ]);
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

// ticket #25 hash 文件校验：字节入口（hashBytes/hmacBytes/md5Bytes 复用）与文件大小守卫
describe("expanded tool utilities hash file entries (ticket #25)", () => {
  it("hashes arbitrary bytes for all SHA algorithms, matching node:crypto digests", async () => {
    const { createHash } = await import("node:crypto");
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index); // 非 UTF-8 文本可表示的二进制形态
    for (const algorithm of ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const) {
      expect(await hashBytes(bytes, algorithm)).toBe(createHash(algorithm.toLowerCase()).update(bytes).digest("hex"));
    }
    expect(await hashBytes(new Uint8Array(0), "SHA-256")).toBe(createHash("sha256").update(new Uint8Array(0)).digest("hex"));
  });

  it("keeps hashText as the UTF-8 text facade over hashBytes", async () => {
    const text = "工具箱 · file checksum";
    expect(await hashText(text, "SHA-256")).toBe(await hashBytes(new TextEncoder().encode(text), "SHA-256"));
  });

  it("signs binary messages via hmacBytes with a UTF-8 key, matching node:crypto", async () => {
    const { createHmac } = await import("node:crypto");
    const key = "s3cret-密钥";
    const messages = [
      new Uint8Array([0x00, 0x01, 0xfe, 0xff]),
      Uint8Array.from({ length: 64 }, (_, index) => (index * 13 + 5) % 256),
    ];
    const byteKey = Uint8Array.from({ length: 131 }, () => 0xaa); // RFC 4231 case 6 密钥形态（大于 SHA-256 分组）
    for (const algorithm of ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const) {
      for (const message of messages) {
        expect(await hmacBytes(algorithm, key, message)).toBe(createHmac(algorithm.toLowerCase(), key).update(message).digest("hex"));
      }
      expect(await hmacBytes(algorithm, byteKey, messages[0])).toBe(createHmac(algorithm.toLowerCase(), byteKey).update(messages[0]).digest("hex"));
    }
    // RFC 4231 case 6：key 0xaa×131，message "Test Using Larger Than Block-Size Key - Hash Key First"
    expect(await hmacBytes("SHA-256", byteKey, new TextEncoder().encode("Test Using Larger Than Block-Size Key - Hash Key First"))).toBe(
      "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
    );
  });

  it("hashes binary messages with md5Bytes across padding-boundary lengths, matching node:crypto", async () => {
    const { createHash } = await import("node:crypto");
    const lengths = [55, 56, 63, 64, 65, 119, 120, 128, 1000];
    for (const length of lengths) {
      const bytes = Uint8Array.from({ length }, (_, index) => (index * 37 + 11) % 256);
      expect(md5Bytes(bytes)).toBe(createHash("md5").update(bytes).digest("hex"));
    }
  });

  it("enforces the file size guard with a clear error above the limit", () => {
    expect(HASH_FILE_MAX_BYTES).toBe(100 * 1024 * 1024);
    expect(() => assertHashFileSize(0)).not.toThrow();
    expect(() => assertHashFileSize(HASH_FILE_MAX_BYTES)).not.toThrow();
    expect(() => assertHashFileSize(HASH_FILE_MAX_BYTES + 1)).toThrow(/100MB/u);
    expect(() => assertHashFileSize(Number.NaN)).toThrow(/无法确定文件大小/u);
    expect(() => assertHashFileSize(-1)).toThrow(/无法确定文件大小/u);
  });
});
