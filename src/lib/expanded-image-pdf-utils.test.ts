import { describe, expect, it } from "vitest";
import {
  calculateLongImageLayout,
  complementaryPalette,
  contrastRatio,
  createGridCells,
  createPlaceholderSvg,
  formatPageNumber,
  getCenteredCropRect,
  getRotatedDimensions,
  hslToRgb,
  parseAspectRatio,
  parseColor,
  rgbToHex,
  rgbToHsl,
  textToDataUri,
  wcagContrastLabel,
} from "./expanded-image-pdf-utils";

describe("expanded image and PDF pure utilities", () => {
  it("parses HEX, RGB and HSL colors", () => {
    expect(parseColor("#1266f5")).toMatchObject({ r: 18, g: 102, b: 245, a: 1 });
    expect(parseColor("rgb(18, 102, 245)")).toMatchObject({ r: 18, g: 102, b: 245, a: 1 });
    expect(parseColor("hsl(0 100% 50%)")).toMatchObject({ r: 255, g: 0, b: 0, a: 1 });
    expect(rgbToHex(parseColor("rgba(18 102 245 / 50%)"))).toBe("#1266f5");
  });

  it("round-trips RGB and HSL and reports WCAG contrast", () => {
    const hsl = rgbToHsl({ r: 18, g: 102, b: 245 });
    const rgb = hslToRgb(hsl);
    expect(rgbToHex(rgb)).toBe("#1266f5");
    const ratio = contrastRatio(parseColor("#000"), parseColor("#fff"));
    expect(ratio).toBeCloseTo(21, 5);
    expect(wcagContrastLabel(ratio)).toContain("AAA");
    expect(complementaryPalette(parseColor("#1266f5"))).toHaveLength(5);
  });

  it("calculates centered crop rectangles and rotated dimensions", () => {
    expect(parseAspectRatio("16:9")).toBeCloseTo(16 / 9);
    expect(getCenteredCropRect(1200, 800, 1)).toEqual({ x: 200, y: 0, width: 800, height: 800 });
    expect(getCenteredCropRect(1200, 800, null)).toEqual({ x: 0, y: 0, width: 1200, height: 800 });
    expect(getRotatedDimensions(1200, 800, 90)).toEqual({ width: 800, height: 1200 });
  });

  it("creates evenly spaced grid cells", () => {
    const cells = createGridCells(900, 600, 3, 2, 10);
    expect(cells).toHaveLength(6);
    expect(cells[0]).toMatchObject({ row: 0, column: 0, x: 0, y: 0, width: (900 - 20) / 3, height: (600 - 10) / 2 });
    expect(cells[5]).toMatchObject({ row: 1, column: 2 });
    expect(() => createGridCells(100, 100, 3, 3, 50)).toThrow("网格间距过大");
  });

  it("calculates vertical and horizontal long-image placements", () => {
    expect(calculateLongImageLayout([{ width: 100, height: 80 }, { width: 60, height: 120 }], "vertical", 10, "center")).toEqual({
      width: 100,
      height: 210,
      placements: [
        { index: 0, x: 0, y: 0, width: 100, height: 80 },
        { index: 1, x: 20, y: 90, width: 60, height: 120 },
      ],
    });
    expect(calculateLongImageLayout([{ width: 100, height: 80 }, { width: 60, height: 120 }], "horizontal", 10, "end").height).toBe(120);
  });

  it("creates escaped SVG placeholders and data URIs", () => {
    const svg = createPlaceholderSvg({ width: 320, height: 180, background: "#1266f5", foreground: "#fff", text: "<demo> & ready" });
    expect(svg).toContain('width="320"');
    expect(svg).toContain("&lt;demo&gt; &amp; ready");
    expect(textToDataUri(svg)).toMatch(/^data:image\/svg\+xml;charset=utf-8,/u);
  });

  it("formats page numbers for PDF overlays", () => {
    expect(formatPageNumber(2, 8, "plain")).toBe("2");
    expect(formatPageNumber(2, 8, "chinese")).toBe("第 2 页");
    expect(formatPageNumber(2, 8, "fraction")).toBe("2 / 8");
    expect(() => formatPageNumber(9, 8, "plain")).toThrow("有效范围");
  });

  it("accepts HEX color values without the leading hash (ticket #19)", () => {
    expect(parseColor("2FA8FF")).toMatchObject({ r: 47, g: 168, b: 255, a: 1 });
    expect(parseColor("FFF")).toMatchObject({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor("1266f5")).toMatchObject({ r: 18, g: 102, b: 245 });
    expect(() => parseColor("12zz")).toThrow();
  });
});
