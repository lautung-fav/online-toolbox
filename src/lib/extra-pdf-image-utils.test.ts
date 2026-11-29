import { describe, expect, it } from "vitest";
import {
  comparePdfText,
  createAsciiArt,
  createPdfPageOrder,
  faviconHtmlLinks,
  faviconSizes,
  imageLuminance,
  mosaicBlockSize,
  normalizePageOrder,
  normalizeRotation,
  parseJpegExif,
  parsePageRanges,
  pdfCompressionNotice,
  pixelToAscii,
  summarizePdfText,
} from "./extra-pdf-image-utils";
import { errorMessage, escapeXml, formatBytes } from "./format";

function buildSyntheticJpegExif(littleEndian: boolean): Uint8Array {
  // Build minimal JPEG SOI + APP1 Exif + TIFF header + 4 IFD entries (Orientation, Make, Model, DateTime)
  const make = "Canon\0";
  const model = "EOS R5\0";
  const dateTime = "2026:11:29 12:00:00\0";

  const tiffSize = 8 + 2 + 4 * 12 + 4 + make.length + model.length + dateTime.length;
  const app1Length = 2 + 6 + tiffSize;
  const totalLength = 2 + 2 + app1Length + 2;
  const bytes = new Uint8Array(totalLength);
  const view = new DataView(bytes.buffer);

  // SOI
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  // APP1
  bytes[2] = 0xff;
  bytes[3] = 0xe1;
  view.setUint16(4, app1Length, false);
  // "Exif\0\0"
  bytes.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6);

  const tiffStart = 12;
  bytes[tiffStart] = littleEndian ? 0x49 : 0x4d;
  bytes[tiffStart + 1] = littleEndian ? 0x49 : 0x4d;
  view.setUint16(tiffStart + 2, 42, littleEndian);
  view.setUint32(tiffStart + 4, 8, littleEndian);

  const ifdStart = tiffStart + 8;
  view.setUint16(ifdStart, 4, littleEndian);

  let dataOffset = 8 + 2 + 4 * 12 + 4;
  const writeString = (value: string) => {
    const start = dataOffset;
    for (let index = 0; index < value.length; index += 1) {
      bytes[tiffStart + start + index] = value.charCodeAt(index);
    }
    dataOffset += value.length;
    return start;
  };

  // Entry 0: Orientation (0x0112, SHORT=3, count=1, value=6)
  const e0 = ifdStart + 2;
  view.setUint16(e0, 0x0112, littleEndian);
  view.setUint16(e0 + 2, 3, littleEndian);
  view.setUint32(e0 + 4, 1, littleEndian);
  view.setUint16(e0 + 8, 6, littleEndian);

  // Entry 1: Make (0x010f, ASCII=2)
  const makeOffset = writeString(make);
  const e1 = e0 + 12;
  view.setUint16(e1, 0x010f, littleEndian);
  view.setUint16(e1 + 2, 2, littleEndian);
  view.setUint32(e1 + 4, make.length, littleEndian);
  view.setUint32(e1 + 8, makeOffset, littleEndian);

  // Entry 2: Model (0x0110, ASCII=2)
  const modelOffset = writeString(model);
  const e2 = e1 + 12;
  view.setUint16(e2, 0x0110, littleEndian);
  view.setUint16(e2 + 2, 2, littleEndian);
  view.setUint32(e2 + 4, model.length, littleEndian);
  view.setUint32(e2 + 8, modelOffset, littleEndian);

  // Entry 3: DateTime (0x0132, ASCII=2)
  const dateOffset = writeString(dateTime);
  const e3 = e2 + 12;
  view.setUint16(e3, 0x0132, littleEndian);
  view.setUint16(e3 + 2, 2, littleEndian);
  view.setUint32(e3 + 4, dateTime.length, littleEndian);
  view.setUint32(e3 + 8, dateOffset, littleEndian);

  // EOI
  bytes[totalLength - 2] = 0xff;
  bytes[totalLength - 1] = 0xd9;
  return bytes;
}

describe("extra-pdf-image-utils & format helpers", () => {
  it("parses PDF page ranges and rejects invalid syntax or bounds", () => {
    expect(parsePageRanges("1-3, 5, 2-4", 6)).toEqual([1, 2, 3, 4, 5]);
    expect(parsePageRanges("4", 4)).toEqual([4]);
    expect(() => parsePageRanges("", 4)).toThrow(/1 到 4/u);
    expect(() => parsePageRanges("5-2", 6)).toThrow(/1 到 6/u);
    expect(() => parsePageRanges("1-7", 6)).toThrow(/1 到 6/u);
    expect(() => parsePageRanges("1-a", 6)).toThrow(/1 到 6/u);
    expect(() => parsePageRanges("1", 0)).toThrow(/至少需要一页/u);
  });

  it("validates PDF page order, rotations, text summaries, and diffs", () => {
    expect(normalizeRotation(-90)).toBe(270);
    expect(() => normalizeRotation(45)).toThrow(/90 度/u);

    expect(createPdfPageOrder(3, [1], { 0: 90, 2: -90 })).toEqual([
      { sourceIndex: 0, rotation: 90 },
      { sourceIndex: 2, rotation: 270 },
    ]);
    expect(() => createPdfPageOrder(2, [2])).toThrow(/超出 PDF 范围/u);

    expect(normalizePageOrder([2, 0, 1], 3)).toEqual([2, 0, 1]);
    expect(() => normalizePageOrder([0, 0], 2)).toThrow(/恰好包含每个页面一次/u);

    const left = summarizePdfText([
      { pageNumber: 1, text: " hello " },
      { pageNumber: 2, text: "world" },
    ]);
    const right = summarizePdfText([
      { pageNumber: 1, text: "hello" },
      { pageNumber: 2, text: "changed" },
    ]);
    expect(left.text).toBe("hello\n\nworld");
    expect(comparePdfText(left, right)).toMatchObject({
      samePageCount: true,
      sameText: false,
      changedPages: [2],
    });
  });

  it("parses little-endian and big-endian JPEG EXIF safely and guards truncated buffers", () => {
    expect(parseJpegExif(buildSyntheticJpegExif(true))).toEqual({
      orientation: 6,
      make: "Canon",
      model: "EOS R5",
      dateTime: "2026:11:29 12:00:00",
    });

    expect(parseJpegExif(buildSyntheticJpegExif(false))).toEqual({
      orientation: 6,
      make: "Canon",
      model: "EOS R5",
      dateTime: "2026:11:29 12:00:00",
    });

    // Non-JPEG / empty / without APP1
    expect(parseJpegExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toEqual({});
    expect(parseJpegExif(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toEqual({});

    // Truncated APP1 Exif header (tiffStart + 8 > segmentEnd), even with trailing bytes after APP1,
    // must return {} instead of throwing RangeError or reading past segmentEnd
    const truncatedExifWithTrailing = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe1, 0x00, 0x0c, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x49, 0x49,
      0xff, 0xd9, 0x00, 0x00, 0x00, 0x00,
    ]);
    expect(parseJpegExif(truncatedExifWithTrailing)).toEqual({});

    // Invalid TIFF byte-order marker
    const badByteOrder = buildSyntheticJpegExif(true);
    badByteOrder[12] = 0x00;
    badByteOrder[13] = 0x00;
    expect(parseJpegExif(badByteOrder)).toEqual({});

    // Out-of-bounds IFD offset
    const badIfdOffset = buildSyntheticJpegExif(true);
    new DataView(badIfdOffset.buffer).setUint32(16, 9999, true);
    expect(parseJpegExif(badIfdOffset)).toEqual({});
  });

  it("converts image pixels to ASCII art and validates mosaic/favicon helpers", () => {
    expect(imageLuminance(255, 255, 255)).toBeCloseTo(255, 4);
    expect(pixelToAscii(0, 0, 0)).toBe(" ");
    expect(pixelToAscii(255, 255, 255)).toBe("@");
    expect(createAsciiArt([0, 0, 0, 255, 255, 255, 255, 255], 2, 1)).toBe(" @");
    expect(() => createAsciiArt([0, 0, 0], 1, 1)).toThrow(/像素数据长度不足/u);

    expect(mosaicBlockSize(16)).toBe(16);
    expect(() => mosaicBlockSize(1)).toThrow(/2 到 128/u);

    expect(faviconSizes([48, 16, 32, 32, 999])).toEqual([16, 32, 48]);
    expect(faviconHtmlLinks([{ size: 32, filename: "favicon-32.png" }])).toBe(
      '<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">',
    );
    expect(pdfCompressionNotice(2048, 1024)).toContain("2.0 KB → 1.0 KB");
  });

  it("provides consistent shared escapeXml, formatBytes, and errorMessage helpers", () => {
    expect(escapeXml(`<tag attr="1" alt='2'>a & b</tag>`)).toBe(
      "&lt;tag attr=&quot;1&quot; alt=&apos;2&apos;&gt;a &amp; b&lt;/tag&gt;",
    );
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MB");
    expect(formatBytes(3 * 1024 ** 3)).toBe("3.00 GB");
    expect(() => formatBytes(-1)).toThrow(/无效/u);
    expect(errorMessage(new Error("boom"), "fallback")).toBe("boom");
    expect(errorMessage("raw", "fallback")).toBe("fallback");
  });
});
