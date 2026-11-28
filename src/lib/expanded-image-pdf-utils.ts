export interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GridCell extends CropRect {
  index: number;
  row: number;
  column: number;
}

export interface ImageSize {
  width: number;
  height: number;
}

export type LongImageDirection = "vertical" | "horizontal";
export type LongImageAlignment = "start" | "center" | "end";

export interface LongImagePlacement extends ImageSize {
  index: number;
  x: number;
  y: number;
}

export interface LongImageLayout extends ImageSize {
  placements: LongImagePlacement[];
}

export interface PlaceholderSvgOptions {
  width: number;
  height: number;
  background: string;
  foreground: string;
  text: string;
  fontSize?: number;
  fontFamily?: string;
}

export type PageNumberFormat = "plain" | "chinese" | "fraction";

const MAX_CANVAS_DIMENSION = 32_767;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function assertPositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label} 必须是大于 0 的数字。`);
}

function assertCanvasDimension(value: number, label: string): void {
  assertPositive(value, label);
  if (value > MAX_CANVAS_DIMENSION) throw new Error(`${label} 不能超过 ${MAX_CANVAS_DIMENSION} 像素。`);
}

function parseNumericToken(token: string, label: string): number {
  const value = Number(token.trim());
  if (!Number.isFinite(value)) throw new Error(`${label} 不是有效数字。`);
  return value;
}

function parseRgbChannel(token: string): number {
  const trimmed = token.trim();
  if (trimmed.endsWith("%")) return clamp(parseNumericToken(trimmed.slice(0, -1), "RGB 百分比") * 2.55, 0, 255);
  return clamp(parseNumericToken(trimmed, "RGB 通道"), 0, 255);
}

function parseAlpha(token: string): number {
  const trimmed = token.trim();
  if (trimmed.endsWith("%")) return clamp(parseNumericToken(trimmed.slice(0, -1), "透明度百分比") / 100, 0, 1);
  return clamp(parseNumericToken(trimmed, "透明度"), 0, 1);
}

function parseFunctionTokens(body: string): string[] {
  if (body.includes(",")) return body.split(",").map((part) => part.trim()).filter(Boolean);
  return body.replace(/\s*\/\s*/gu, " / ").trim().split(/\s+/u).filter(Boolean);
}

function parseHue(token: string): number {
  const trimmed = token.trim().toLowerCase();
  if (trimmed.endsWith("turn")) return parseNumericToken(trimmed.slice(0, -4), "HSL 色相") * 360;
  if (trimmed.endsWith("rad")) return parseNumericToken(trimmed.slice(0, -3), "HSL 色相") * 180 / Math.PI;
  if (trimmed.endsWith("deg")) return parseNumericToken(trimmed.slice(0, -3), "HSL 色相");
  return parseNumericToken(trimmed, "HSL 色相");
}

function parseHslPercent(token: string, label: string): number {
  const trimmed = token.trim();
  const value = trimmed.endsWith("%") ? parseNumericToken(trimmed.slice(0, -1), label) : parseNumericToken(trimmed, label);
  return clamp(value, 0, 100);
}

function parseHexColor(value: string): RgbColor | null {
  if (!value.startsWith("#")) return null;
  const hex = value.slice(1);
  if (![3, 4, 6, 8].includes(hex.length) || !/^[\da-f]+$/iu.test(hex)) return null;
  const expanded = hex.length <= 4 ? hex.split("").map((part) => part + part).join("") : hex;
  const channel = (start: number) => Number.parseInt(expanded.slice(start, start + 2), 16);
  return {
    r: channel(0),
    g: channel(2),
    b: channel(4),
    a: expanded.length === 8 ? channel(6) / 255 : 1,
  };
}

export function parseColor(input: string): RgbColor {
  const value = input.trim().toLowerCase();
  // ticket #19：允许省略 # 前缀（对齐本地版 colorconv；纯 3–8 位十六进制按 HEX 处理）。
  const hex = parseHexColor(value.startsWith("#") ? value : `#${value}`);
  if (hex) return hex;

  const functionMatch = /^(rgba?|hsla?)\((.*)\)$/iu.exec(value);
  if (!functionMatch) throw new Error("请输入 HEX、RGB 或 HSL 颜色，例如 #1266f5、rgb(18 102 245) 或 hsl(216 92% 52%)。 ");

  const functionName = functionMatch[1].toLowerCase();
  const tokens = parseFunctionTokens(functionMatch[2]);
  const slashIndex = tokens.indexOf("/");
  const alphaToken = slashIndex >= 0 ? tokens[slashIndex + 1] : tokens.length === 4 ? tokens[3] : undefined;
  const channels = slashIndex >= 0 ? tokens.slice(0, slashIndex) : tokens.slice(0, functionName.startsWith("rgba") || functionName.startsWith("hsla") ? 3 : tokens.length);
  if (channels.length !== 3 || alphaToken === "") throw new Error("颜色函数必须包含 3 个通道。 ");
  const alpha = alphaToken === undefined ? 1 : parseAlpha(alphaToken);

  if (functionName.startsWith("rgb")) return { r: parseRgbChannel(channels[0]), g: parseRgbChannel(channels[1]), b: parseRgbChannel(channels[2]), a: alpha };
  return hslToRgb({ h: parseHue(channels[0]), s: parseHslPercent(channels[1], "HSL 饱和度"), l: parseHslPercent(channels[2], "HSL 明度") }, alpha);
}

export function rgbToHex(color: Pick<RgbColor, "r" | "g" | "b">): string {
  const channel = (value: number) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");
  return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}

export function rgbToCss(color: RgbColor, includeAlpha = false): string {
  if (includeAlpha && color.a < 1) return `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${Number(color.a.toFixed(3))})`;
  return `rgb(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)})`;
}

export function rgbToHsl(color: Pick<RgbColor, "r" | "g" | "b">): HslColor {
  const red = clamp(color.r, 0, 255) / 255;
  const green = clamp(color.g, 0, 255) / 255;
  const blue = clamp(color.b, 0, 255) / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const lightness = (maximum + minimum) / 2;
  const difference = maximum - minimum;
  if (difference === 0) return { h: 0, s: 0, l: lightness * 100 };

  const saturation = difference / (1 - Math.abs(2 * lightness - 1));
  let hue = 0;
  if (maximum === red) hue = ((green - blue) / difference) % 6;
  else if (maximum === green) hue = (blue - red) / difference + 2;
  else hue = (red - green) / difference + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return { h: hue, s: saturation * 100, l: lightness * 100 };
}

export function hslToRgb(color: HslColor, alpha = 1): RgbColor {
  const hue = ((color.h % 360) + 360) % 360 / 360;
  const saturation = clamp(color.s, 0, 100) / 100;
  const lightness = clamp(color.l, 0, 100) / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const section = hue * 6;
  const x = chroma * (1 - Math.abs((section % 2) - 1));
  const match = lightness - chroma / 2;
  let red = 0;
  let green = 0;
  let blue = 0;
  if (section < 1) [red, green, blue] = [chroma, x, 0];
  else if (section < 2) [red, green, blue] = [x, chroma, 0];
  else if (section < 3) [red, green, blue] = [0, chroma, x];
  else if (section < 4) [red, green, blue] = [0, x, chroma];
  else if (section < 5) [red, green, blue] = [x, 0, chroma];
  else [red, green, blue] = [chroma, 0, x];
  return { r: (red + match) * 255, g: (green + match) * 255, b: (blue + match) * 255, a: clamp(alpha, 0, 1) };
}

function luminanceChannel(value: number): number {
  const normalized = clamp(value, 0, 255) / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: Pick<RgbColor, "r" | "g" | "b">): number {
  return 0.2126 * luminanceChannel(color.r) + 0.7152 * luminanceChannel(color.g) + 0.0722 * luminanceChannel(color.b);
}

export function contrastRatio(first: Pick<RgbColor, "r" | "g" | "b">, second: Pick<RgbColor, "r" | "g" | "b">): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

export function wcagContrastLabel(ratio: number): string {
  if (ratio >= 7) return "AAA（普通文字）";
  if (ratio >= 4.5) return "AA（普通文字）";
  if (ratio >= 3) return "AA（大号文字）";
  return "未达到 WCAG AA";
}

export function complementaryPalette(color: Pick<RgbColor, "r" | "g" | "b">): string[] {
  const hsl = rgbToHsl(color);
  return [0, 30, 180, 210, 330].map((offset) => rgbToHex(hslToRgb({ h: hsl.h + offset, s: hsl.s, l: hsl.l })));
}

export function parseAspectRatio(input: string): number {
  const parts = input.trim().split(/[\/:]/u).map((part) => Number(part.trim()));
  if (parts.length !== 2 || !parts.every((part) => Number.isFinite(part) && part > 0)) throw new Error("裁剪比例必须写成例如 16:9 或 4/3。 ");
  return parts[0] / parts[1];
}

export function normalizeQuarterTurns(degrees: number): number {
  if (!Number.isFinite(degrees) || degrees % 90 !== 0) throw new Error("旋转角度只能是 0、90、180 或 270 度。 ");
  return ((degrees / 90) % 4 + 4) % 4;
}

export function getRotatedDimensions(width: number, height: number, degrees: number): ImageSize {
  assertCanvasDimension(width, "图片宽度");
  assertCanvasDimension(height, "图片高度");
  const turns = normalizeQuarterTurns(degrees);
  return turns % 2 === 0 ? { width, height } : { width: height, height: width };
}

export function getCenteredCropRect(sourceWidth: number, sourceHeight: number, aspectRatio: number | null): CropRect {
  assertCanvasDimension(sourceWidth, "画布宽度");
  assertCanvasDimension(sourceHeight, "画布高度");
  if (aspectRatio !== null && (!Number.isFinite(aspectRatio) || aspectRatio <= 0)) throw new Error("裁剪比例必须大于 0。 ");
  if (aspectRatio === null) return { x: 0, y: 0, width: sourceWidth, height: sourceHeight };
  const sourceRatio = sourceWidth / sourceHeight;
  if (sourceRatio > aspectRatio) {
    const width = sourceHeight * aspectRatio;
    return { x: (sourceWidth - width) / 2, y: 0, width, height: sourceHeight };
  }
  const height = sourceWidth / aspectRatio;
  return { x: 0, y: (sourceHeight - height) / 2, width: sourceWidth, height };
}

export function createGridCells(width: number, height: number, columns: number, rows: number, gap = 0): GridCell[] {
  assertCanvasDimension(width, "图片宽度");
  assertCanvasDimension(height, "图片高度");
  if (!Number.isInteger(columns) || columns < 1 || !Number.isInteger(rows) || rows < 1) throw new Error("网格行数和列数必须是正整数。 ");
  if (!Number.isFinite(gap) || gap < 0) throw new Error("网格间距不能小于 0。 ");
  const availableWidth = width - gap * (columns - 1);
  const availableHeight = height - gap * (rows - 1);
  if (availableWidth <= 0 || availableHeight <= 0) throw new Error("网格间距过大，无法生成切片。 ");
  const cellWidth = availableWidth / columns;
  const cellHeight = availableHeight / rows;
  return Array.from({ length: rows * columns }, (_, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    return { index, row, column, x: column * (cellWidth + gap), y: row * (cellHeight + gap), width: cellWidth, height: cellHeight };
  });
}

export function calculateLongImageLayout(
  images: readonly ImageSize[],
  direction: LongImageDirection,
  gap = 0,
  alignment: LongImageAlignment = "center",
): LongImageLayout {
  if (images.length === 0) throw new Error("至少需要一张图片才能拼成长图。 ");
  if (!Number.isFinite(gap) || gap < 0) throw new Error("图片间距不能小于 0。 ");
  images.forEach((image, index) => {
    assertCanvasDimension(image.width, `第 ${index + 1} 张图片宽度`);
    assertCanvasDimension(image.height, `第 ${index + 1} 张图片高度`);
  });
  if (!["start", "center", "end"].includes(alignment)) throw new Error("图片对齐方式无效。 ");
  const isVertical = direction === "vertical";
  const primarySizes = images.map((image) => isVertical ? image.height : image.width);
  const secondarySize = Math.max(...images.map((image) => isVertical ? image.width : image.height));
  const primaryTotal = primarySizes.reduce((total, size) => total + size, 0) + gap * Math.max(0, images.length - 1);
  let offset = 0;
  const placements = images.map((image, index) => {
    const primary = primarySizes[index];
    const secondary = isVertical ? image.width : image.height;
    const secondaryOffset = alignment === "start" ? 0 : alignment === "end" ? secondarySize - secondary : (secondarySize - secondary) / 2;
    const placement = isVertical
      ? { index, x: secondaryOffset, y: offset, width: image.width, height: image.height }
      : { index, x: offset, y: secondaryOffset, width: image.width, height: image.height };
    offset += primary + gap;
    return placement;
  });
  return isVertical ? { width: secondarySize, height: primaryTotal, placements } : { width: primaryTotal, height: secondarySize, placements };
}

function escapeXml(value: string): string {
  return value.replace(/[&<>'"]/gu, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&apos;", '"': "&quot;" }[character] ?? character));
}

export function createPlaceholderSvg(options: PlaceholderSvgOptions): string {
  assertCanvasDimension(options.width, "占位图宽度");
  assertCanvasDimension(options.height, "占位图高度");
  const fontSize = options.fontSize ?? Math.max(12, Math.round(Math.min(options.width, options.height) / 8));
  if (!Number.isFinite(fontSize) || fontSize <= 0) throw new Error("占位图字号必须大于 0。 ");
  const family = options.fontFamily ?? "Arial, sans-serif";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${options.width}" height="${options.height}" viewBox="0 0 ${options.width} ${options.height}" role="img" aria-label="${escapeXml(options.text)}"><rect width="100%" height="100%" fill="${escapeXml(options.background)}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${escapeXml(options.foreground)}" font-family="${escapeXml(family)}" font-size="${fontSize}px">${escapeXml(options.text)}</text></svg>`;
}

export function textToDataUri(text: string, mimeType = "image/svg+xml"): string {
  return `data:${mimeType};charset=utf-8,${encodeURIComponent(text)}`;
}

export function formatPageNumber(page: number, total: number, format: PageNumberFormat): string {
  if (!Number.isInteger(page) || !Number.isInteger(total) || page < 1 || total < page) throw new Error("页码必须在有效范围内。 ");
  if (format === "fraction") return `${page} / ${total}`;
  if (format === "chinese") return `第 ${page} 页`;
  return String(page);
}
