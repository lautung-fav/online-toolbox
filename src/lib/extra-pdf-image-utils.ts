export type PdfPageOrder = {
  sourceIndex: number;
  rotation: number;
};

export type PdfTextPage = {
  pageNumber: number;
  text: string;
};

export type PdfTextSummary = {
  pageCount: number;
  pages: PdfTextPage[];
  text: string;
};

export type PdfDiffSummary = {
  samePageCount: boolean;
  sameText: boolean;
  leftPageCount: number;
  rightPageCount: number;
  changedPages: number[];
  leftText: string;
  rightText: string;
};

export type ExifInfo = {
  orientation?: number;
  make?: string;
  model?: string;
  dateTime?: string;
};

export type ImageInfo = {
  name: string;
  type: string;
  size: number;
  width: number;
  height: number;
  exif: ExifInfo;
};

const ASCII_GRADIENT = "@%#*+=-:. ";

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function parsePageRanges(value: string, pageCount: number): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) throw new Error("PDF 至少需要一页。 ");
  const segments = value.split(",").map((segment) => segment.trim()).filter(Boolean);
  if (segments.length === 0) throw new Error(`页码范围必须在 1 到 ${pageCount} 之间。`);
  const pages = new Set<number>();
  for (const segment of segments) {
    const parts = segment.split("-").map((part) => part.trim());
    if (parts.length > 2 || parts.some((part) => !/^\d+$/u.test(part))) {
      throw new Error(`页码范围必须在 1 到 ${pageCount} 之间。`);
    }
    const firstValue = Number(parts[0]);
    const lastValue = parts.length === 2 ? Number(parts[1]) : firstValue;
    if (firstValue < 1 || lastValue < firstValue || lastValue > pageCount) {
      throw new Error(`页码范围必须在 1 到 ${pageCount} 之间。`);
    }
    for (let page = firstValue; page <= lastValue; page += 1) pages.add(page);
  }
  return Array.from(pages).sort((a, b) => a - b);
}

export function normalizeRotation(degrees: number): number {
  if (!Number.isFinite(degrees) || degrees % 90 !== 0) {
    throw new Error("PDF 旋转角度必须是 90 度的整数倍。 ");
  }
  return ((degrees % 360) + 360) % 360;
}

export function createPdfPageOrder(pageCount: number, deletedPages: readonly number[] = [], rotations: Readonly<Record<number, number>> = {}): PdfPageOrder[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) throw new Error("PDF 至少需要一页。 ");
  const deleted = new Set(deletedPages);
  for (const page of deleted) {
    if (!Number.isInteger(page) || page < 0 || page >= pageCount) throw new Error("删除页码超出 PDF 范围。 ");
  }
  return Array.from({ length: pageCount }, (_, sourceIndex) => ({
    sourceIndex,
    rotation: normalizeRotation(rotations[sourceIndex] ?? 0),
  })).filter((page) => !deleted.has(page.sourceIndex));
}

export function normalizePageOrder(order: readonly number[], pageCount: number): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) throw new Error("PDF 至少需要一页。 ");
  if (order.length !== pageCount || new Set(order).size !== pageCount || order.some((index) => !Number.isInteger(index) || index < 0 || index >= pageCount)) {
    throw new Error("重排顺序必须恰好包含每个页面一次。 ");
  }
  return [...order];
}

export function summarizePdfText(pages: readonly PdfTextPage[]): PdfTextSummary {
  const normalized = pages.map((page, index) => ({ pageNumber: page.pageNumber || index + 1, text: page.text.trim() }));
  return {
    pageCount: normalized.length,
    pages: normalized,
    text: normalized.map((page) => page.text).filter(Boolean).join("\n\n"),
  };
}

export function comparePdfText(left: PdfTextSummary, right: PdfTextSummary): PdfDiffSummary {
  const count = Math.max(left.pages.length, right.pages.length);
  const changedPages = Array.from({ length: count }, (_, index) => index + 1).filter((pageNumber) => (left.pages[pageNumber - 1]?.text ?? "") !== (right.pages[pageNumber - 1]?.text ?? ""));
  return {
    samePageCount: left.pageCount === right.pageCount,
    sameText: left.text === right.text,
    leftPageCount: left.pageCount,
    rightPageCount: right.pageCount,
    changedPages,
    leftText: left.text,
    rightText: right.text,
  };
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  return new TextDecoder("latin1").decode(bytes.slice(start, start + length)).replace(/\0+$/u, "").trim();
}

function readTiffValue(
  bytes: Uint8Array,
  view: DataView,
  littleEndian: boolean,
  type: number,
  count: number,
  valueOffset: number,
  entryOffset: number,
  limit: number,
): number[] {
  const size = type === 3 ? 2 : type === 4 ? 4 : 1;
  const total = size * count;
  const offset = total <= 4 ? entryOffset + 8 : valueOffset;
  if (offset < 0 || offset + total > limit) return [];
  return Array.from({ length: count }, (_, index) => type === 3 ? view.getUint16(offset + index * 2, littleEndian) : type === 4 ? view.getUint32(offset + index * 4, littleEndian) : bytes[offset + index]);
}

export function parseJpegExif(bytes: Uint8Array): ExifInfo {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return {};
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const segmentLength = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const segmentEnd = offset + 2 + segmentLength;
    if (segmentLength < 2 || segmentEnd > bytes.length) break;
    if (marker === 0xe1 && readAscii(bytes, offset + 4, 6) === "Exif") {
      const tiffStart = offset + 10;
      if (tiffStart + 8 > segmentEnd) return {};
      const isLittle = bytes[tiffStart] === 0x49 && bytes[tiffStart + 1] === 0x49;
      const isBig = bytes[tiffStart] === 0x4d && bytes[tiffStart + 1] === 0x4d;
      if (!isLittle && !isBig) return {};
      const littleEndian = isLittle;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const magic = view.getUint16(tiffStart + 2, littleEndian);
      if (magic !== 42) return {};
      const ifdOffset = view.getUint32(tiffStart + 4, littleEndian);
      const ifdStart = tiffStart + ifdOffset;
      if (ifdStart < tiffStart || ifdStart + 2 > segmentEnd) return {};
      const count = view.getUint16(ifdStart, littleEndian);
      const result: ExifInfo = {};
      const tags: Record<number, keyof ExifInfo> = { 0x0112: "orientation", 0x010f: "make", 0x0110: "model", 0x0132: "dateTime" };
      for (let index = 0; index < count; index += 1) {
        const entry = ifdStart + 2 + index * 12;
        if (entry + 12 > segmentEnd) break;
        const tag = view.getUint16(entry, littleEndian);
        const type = view.getUint16(entry + 2, littleEndian);
        const valueCount = view.getUint32(entry + 4, littleEndian);
        const values = readTiffValue(bytes, view, littleEndian, type, valueCount, tiffStart + view.getUint32(entry + 8, littleEndian), entry, segmentEnd);
        const field = tags[tag];
        if (!field || values.length === 0) continue;
        if (field === "orientation") result.orientation = values[0];
        else result[field] = new TextDecoder("latin1").decode(Uint8Array.from(values)).replace(/\0+$/u, "").trim();
      }
      return result;
    }
    offset = segmentEnd;
  }
  return {};
}

export function imageLuminance(red: number, green: number, blue: number): number {
  return clamp(0.2126 * red + 0.7152 * green + 0.0722 * blue, 0, 255);
}

export function pixelToAscii(red: number, green: number, blue: number, gradient = ASCII_GRADIENT): string {
  if (!gradient) throw new Error("ASCII 字符集不能为空。 ");
  const index = Math.round((255 - imageLuminance(red, green, blue)) * (gradient.length - 1) / 255);
  return gradient[clamp(index, 0, gradient.length - 1)];
}

export function createAsciiArt(pixels: readonly number[], width: number, height: number, gradient = ASCII_GRADIENT): string {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error("ASCII 图片尺寸无效。 ");
  if (pixels.length < width * height * 4) throw new Error("像素数据长度不足。 ");
  const rows: string[] = [];
  for (let y = 0; y < height; y += 1) {
    let row = "";
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      row += pixelToAscii(pixels[offset], pixels[offset + 1], pixels[offset + 2], gradient);
    }
    rows.push(row);
  }
  return rows.join("\n");
}

export function mosaicBlockSize(value: number): number {
  if (!Number.isInteger(value) || value < 2 || value > 128) throw new Error("马赛克块大小必须是 2 到 128 的整数。 ");
  return value;
}

export function faviconSizes(input: readonly number[] = [16, 32, 48]): number[] {
  const result = [...new Set(input)].filter((size) => Number.isInteger(size) && size > 0 && size <= 512).sort((a, b) => a - b);
  if (result.length === 0) throw new Error("至少选择一个有效的 favicon 尺寸。 ");
  return result;
}

export function faviconHtmlLinks(files: readonly { size: number; filename: string }[]): string {
  return files.map(({ size, filename }) => `<link rel="icon" type="image/png" sizes="${size}x${size}" href="${filename}">`).join("\n");
}

import { formatBytes } from "./format";

export function pdfCompressionNotice(originalBytes: number, outputBytes: number): string {
  if (outputBytes < originalBytes) return `已重新保存：${formatBytes(originalBytes)} → ${formatBytes(outputBytes)}。这不是保证性的压缩算法。`;
  return `已重新保存：${formatBytes(originalBytes)} → ${formatBytes(outputBytes)}。PDF 结构可能没有变小，当前工具不保证压缩率。`;
}
