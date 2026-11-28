import { describe, expect, it } from "vitest";
import {
  bandListForward,
  bestDividerPairs,
  decadeExpand,
  DIGIT_COLORS,
  EE_FORMULA_NOTES,
  EE_FORMULA_ROWS,
  escapeHtmlEntities,
  filterHttpCodes,
  HTTP_CODES,
  E12,
  E24,
  E6,
  fmtMult,
  formatFloatValue,
  formatPercent,
  formatSI,
  formatSignificant,
  GOLD,
  groupDigits,
  multColor,
  nearestAbove,
  parseBigIntRadix,
  parseBigPrefixed,
  parseSI,
  RC_TAU_TABLE,
  SERIES_TOLERANCE,
  seriesBase,
  SILVER,
  solveAwg,
  solveBigint,
  solveBitops,
  solveDivider,
  solveEnergy,
  solveEseries,
  solveFloat754,
  solveLed,
  solveOhm,
  solvePcbTrace,
  solveResistorForward,
  solveReactance,
  solveResistorReverse,
  solveRc,
  solveTimer555,
  TC_DIGIT,
  tolColor,
  unescapeHtmlEntities,
  valueToBands,
  type BitopsInputs,
  type ToolRow,
} from "./ee-utils";

describe("ee-utils parseSI：SI 工程写法解析", () => {
  it("解析中点工程写法 4k7 / 1M5 / 3V3", () => {
    expect(parseSI("4k7")).toBe(4700);
    expect(parseSI("1M5")).toBe(1_500_000);
    expect(parseSI("3V3")).toBe(3.3);
    expect(parseSI("10R")).toBe(10);
  });

  it("解析普通数值与十进制指数", () => {
    expect(parseSI("5")).toBe(5);
    expect(parseSI("3.3")).toBe(3.3);
    expect(parseSI("1e-6")).toBe(1e-6);
    expect(parseSI("-2.5")).toBe(-2.5);
    expect(parseSI(" .5 ")).toBe(0.5);
  });

  it("解析词头：k/K/m/M/u/U/n/N/p/P/T/G 大小写映射", () => {
    expect(parseSI("10k")).toBe(10_000);
    expect(parseSI("10K")).toBe(10_000);
    expect(parseSI("10m")).toBe(0.01);
    expect(parseSI("10M")).toBe(10_000_000);
    expect(parseSI("100n")).toBeCloseTo(1e-7, 15);
    // 本地版正则字符类 [TGMkKmuUnnpPRAWFVHS] 无大写 N（PFX_MULT 的 N 条目不可达），
    // 大写 N 输入与本地版一致返回 NaN；大写 P 可用。
    expect(Number.isNaN(parseSI("100N"))).toBe(true);
    expect(parseSI("4P7")).toBeCloseTo(4.7e-12, 18);
    expect(parseSI("2G2")).toBe(2.2e9);
    expect(parseSI("1T")).toBe(1e12);
  });

  it("归一 µ 与 μ 为 u（微）", () => {
    expect(parseSI("10µ")).toBeCloseTo(1e-5, 15);
    expect(parseSI("10μ")).toBeCloseTo(1e-5, 15);
    expect(parseSI("10u")).toBeCloseTo(1e-5, 15);
    expect(parseSI("10U")).toBeCloseTo(1e-5, 15);
    expect(parseSI("10µF")).toBeCloseTo(1e-5, 15);
  });

  it("剥离末尾单位词：Ω / ohm / Hz / F / H / V / A / W / S / s", () => {
    expect(parseSI("4.7kΩ")).toBe(4700);
    expect(parseSI("1kohm")).toBe(1000);
    expect(parseSI("20mA")).toBe(0.02);
    expect(parseSI("5V")).toBe(5);
    expect(parseSI("500mW")).toBe(0.5);
    expect(parseSI("1MHz")).toBe(1e6);
    expect(parseSI("100nF")).toBeCloseTo(1e-7, 15);
    expect(parseSI("10mH")).toBe(0.01);
    expect(parseSI("1MS")).toBe(1e6);
  });

  it("支持 2R2 / 0R1 小数点简写", () => {
    expect(parseSI("2R2")).toBe(2.2);
    expect(parseSI("0R1")).toBe(0.1);
    expect(parseSI("0R01")).toBe(0.01);
  });

  it("允许数字间空白（会被移除）", () => {
    expect(parseSI("4 k 7")).toBe(4700);
    expect(parseSI(" 10 u ")).toBeCloseTo(1e-5, 15);
  });

  it("非法输入一律返回 NaN 而不抛异常", () => {
    expect(Number.isNaN(parseSI(""))).toBe(true);
    expect(Number.isNaN(parseSI("   "))).toBe(true);
    expect(Number.isNaN(parseSI("abc"))).toBe(true);
    expect(Number.isNaN(parseSI("k"))).toBe(true);
    expect(Number.isNaN(parseSI("4k75"))).toBe(true);
    expect(Number.isNaN(parseSI("R2"))).toBe(true);
    expect(Number.isNaN(parseSI(null))).toBe(true);
    expect(Number.isNaN(parseSI(undefined))).toBe(true);
    expect(Number.isNaN(parseSI("1.2.3"))).toBe(true);
    expect(Number.isNaN(parseSI("4k7.5"))).toBe(true);
  });

  it("保留本地版副作用：末尾单位 s 大小写不敏感剥离（5s → 5）", () => {
    expect(parseSI("5s")).toBe(5);
    expect(parseSI("5S")).toBe(5);
  });
});

describe("ee-utils formatSI：工程记数格式化", () => {
  it("默认 4 位有效数字并自动选词头", () => {
    expect(formatSI(4700, "Ω")).toBe("4.7 kΩ");
    expect(formatSI(1e-7, "F")).toBe("100 nF");
    expect(formatSI(5, "V")).toBe("5 V");
    expect(formatSI(0.02, "A")).toBe("20 mA");
    expect(formatSI(0.5, "W")).toBe("500 mW");
  });

  it("0 与非有限值", () => {
    expect(formatSI(0, "V")).toBe("0 V");
    expect(formatSI(NaN, "V")).toBe("—");
    expect(formatSI(Infinity, "Ω")).toBe("—");
  });

  it("负数与去尾零", () => {
    expect(formatSI(-4700, "Ω")).toBe("-4.7 kΩ");
    expect(formatSI(1000, "Ω")).toBe("1 kΩ");
    expect(formatSI(1500000)).toBe("1.5 M");
  });

  it("舍入后 mantissa ≥ 1000 自动升级词头（999.99k → 1M）", () => {
    expect(formatSI(999_990)).toBe("1 M");
    expect(formatSI(999_500)).toBe("999.5 k");
  });

  it("小值落到最小词头 p（10^-12）不再降级", () => {
    expect(formatSI(4.7e-13, "F")).toBe("0.47 pF");
    expect(formatSI(1e-12, "F")).toBe("1 pF");
  });

  it("超大值 T 封顶（1e15 → 1000 T）", () => {
    expect(formatSI(1e15, "Ω")).toBe("1000 TΩ");
  });

  it("可指定有效位数（分压工具用 5 位）", () => {
    expect(formatSI(2.5, "V", 5)).toBe("2.5 V");
    expect(formatSI(3333.3333, "Ω", 5)).toBe("3.3333 kΩ");
    expect(formatSI(1234567, "Ω", 5)).toBe("1.2346 MΩ");
  });
});

describe("ee-utils solveOhm：欧姆定律", () => {
  it("V·I → 求 R 与 P（V=5、I=20m → R=250 Ω、P=100 mW）", () => {
    const result = solveOhm({ v: "5", i: "20m", r: "", p: "" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "电压 V（输入）=5 V",
      "电流 I（输入）=20 mA",
      "电阻 R（计算）=250 Ω",
      "功率 P（计算）=100 mW",
    ]);
    expect(result.notes).toEqual([]);
  });

  it("V·R → 求 I 与 P", () => {
    const result = solveOhm({ v: "5", i: "", r: "1k", p: "" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "电压 V（输入）=5 V",
      "电流 I（计算）=5 mA",
      "电阻 R（输入）=1 kΩ",
      "功率 P（计算）=25 mW",
    ]);
  });

  it("I·R → 求 V 与 P（20m × 4k7 = 94 V / 1.88 W）", () => {
    const result = solveOhm({ v: "", i: "20m", r: "4k7", p: "" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "电压 V（计算）=94 V",
      "电流 I（输入）=20 mA",
      "电阻 R（输入）=4.7 kΩ",
      "功率 P（计算）=1.88 W",
    ]);
  });

  it("V·P → 求 I 与 R", () => {
    const result = solveOhm({ v: "5", i: "", r: "", p: "1" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "电压 V（输入）=5 V",
      "电流 I（计算）=200 mA",
      "电阻 R（计算）=25 Ω",
      "功率 P（输入）=1 W",
    ]);
  });

  it("I·P → 求 V 与 R", () => {
    const result = solveOhm({ v: "", i: "20m", r: "", p: "1" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "电压 V（计算）=50 V",
      "电流 I（输入）=20 mA",
      "电阻 R（计算）=2.5 kΩ",
      "功率 P（输入）=1 W",
    ]);
  });

  it("R·P → 求 V 与 I（sqrt）", () => {
    const result = solveOhm({ v: "", i: "", r: "100", p: "1" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "电压 V（计算）=10 V",
      "电流 I（计算）=100 mA",
      "电阻 R（输入）=100 Ω",
      "功率 P（输入）=1 W",
    ]);
  });

  it("少于 2 个输入时提示写法示例且不输出结果行", () => {
    const result = solveOhm({ v: "5", i: "", r: "", p: "" });
    expect(result.rows).toEqual([]);
    expect(result.notes).toEqual([
      { text: "请至少输入两个量（支持 4k7 / 100n / 2R2 等写法）。", warn: false },
    ]);
  });

  it("全部输入为空时提示写法示例", () => {
    const result = solveOhm({ v: "", i: "", r: "", p: "" });
    expect(result.rows).toEqual([]);
    expect(result.notes).toHaveLength(1);
    expect(result.notes[0].warn).toBe(false);
  });

  it("除以零或无效输入时对应量给 warn（V=5、I=0 → R 无法计算）", () => {
    const result = solveOhm({ v: "5", i: "0", r: "", p: "" });
    expect(result.notes).toEqual([
      { text: "电阻 R 无法计算（除以零或输入无效）。", warn: true },
    ]);
    expect(result.rows.map((row) => row.label)).toEqual([
      "电压 V（输入）", "电流 I（输入）", "功率 P（计算）",
    ]);
    expect(result.rows.find((row) => row.label === "功率 P（计算）")?.value).toBe("0 W");
  });

  it("非法输入字符串被忽略而非报错", () => {
    const result = solveOhm({ v: "5", i: "abc", r: "250", p: "" });
    expect(result.rows.map((row) => row.label)).toEqual([
      "电压 V（输入）", "电流 I（计算）", "电阻 R（输入）", "功率 P（计算）",
    ]);
    expect(result.notes).toEqual([]);
  });

  it("≥3 个输入且偏差超 2% 时对给定值逐项 warn（与本地一致：以第一组配对解为准）", () => {
    const result = solveOhm({ v: "5", i: "20m", r: "1k", p: "" });
    const texts = result.notes.filter((note) => note.warn).map((note) => note.text);
    expect(texts).toEqual([
      "⚠ 输入的 电阻 R（1 k）与由其余量推算的值（250 ）偏差超过 2%，请检查。",
    ]);
  });

  it("≥3 个输入且一致或偏差 ≤2% 时无 warn", () => {
    expect(solveOhm({ v: "5", i: "20m", r: "250", p: "" }).notes).toEqual([]);
    expect(solveOhm({ v: "5", i: "20m", r: "252", p: "" }).notes).toEqual([]);
  });
});

describe("ee-utils E 系列辅助（分压建议与后续 eseries 工具共用）", () => {
  it("E6/E12/E24 基准值与本地一致", () => {
    expect(E6).toEqual([1.0, 1.5, 2.2, 3.3, 4.7, 6.8]);
    expect(E12).toEqual([1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2]);
    expect(E24).toEqual([1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0,
      3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1]);
    expect(SERIES_TOLERANCE[24]).toBe("±5%");
    expect(SERIES_TOLERANCE[96]).toBe("±1%");
  });

  it("seriesBase：n ≤ 24 查表，n > 24 生成 10^(k/n) 三位有效", () => {
    expect(seriesBase(24)).toEqual(E24);
    const e96 = seriesBase(96);
    expect(e96).toHaveLength(96);
    expect(e96[0]).toBe(1);
    expect(e96[1]).toBe(1.02); // 10^(1/96) ≈ 1.0243 → 1.02
  });

  it("decadeExpand：十进制展开并按容差过滤、升序返回", () => {
    const expanded = decadeExpand(E24, 1, 1e7);
    expect(expanded).toHaveLength(169); // 7 个十进位 × 24 + 1e7
    expect(expanded[0]).toBe(1);
    expect(expanded).toContain(4700);
    expect(expanded).toContain(470);
    expect(expanded[expanded.length - 1]).toBe(1e7);
    for (let i = 1; i < expanded.length; i += 1) expect(expanded[i]).toBeGreaterThan(expanded[i - 1]);
  });

  it("nearestAbove：找 ≥ 目标的最近标称值，越界回落末位", () => {
    expect(nearestAbove([1, 2.2, 4.7], 2.5)).toBe(4.7);
    expect(nearestAbove([1, 2.2, 4.7], 2.2)).toBe(2.2);
    expect(nearestAbove([1, 2.2, 4.7], 100)).toBe(4.7);
  });
});

describe("ee-utils solveDivider：分压/反馈", () => {
  it("out 模式：Vin=5、R1=10k、R2=10k → Vout=2.5（5 位）+ 分压比/电流/功耗", () => {
    const result = solveDivider("out", { vin: "5", r1: "10k", r2: "10k", vout: "3.3", vref: "1.25", r2b: "10k" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "输出电压 Vout=2.5 V",
      "分压比 Vout/Vin=50.00%",
      "流过电流=250 µA",
      "总功耗=1.25 mW",
    ]);
    expect(result.notes).toEqual([]);
    expect(result.suggestions.length).toBe(5);
    expect(result.suggestions[0]).toMatchObject({ r1: 1000, r2: 1000, ratio: 0.5, error: 0 });
  });

  it("out 模式缺输入时提示", () => {
    const result = solveDivider("out", { vin: "", r1: "10k", r2: "10k", vout: "", vref: "", r2b: "" });
    expect(result.rows).toEqual([]);
    expect(result.notes).toEqual([{ text: "请输入 Vin、R1、R2。", warn: false }]);
  });

  it("r2 模式：Vin=5、R1=10k、Vout=3.3 → R2 精确值 19.412 kΩ + 最近 E24 20 kΩ", () => {
    const result = solveDivider("r2", { vin: "5", r1: "10k", r2: "10k", vout: "3.3", vref: "1.25", r2b: "10k" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "R2 精确值=19.412 kΩ",
      "≥ 精确值的最近 E24=20 kΩ",
      "用该 E24 时的 Vout=3.333 V",
    ]);
    expect(result.notes).toEqual([]);
    expect(result.suggestions.length).toBeGreaterThan(0);
  });

  it("r2 模式：Vout ≥ Vin → warn；Vout ≤ 0 → warn", () => {
    const atOrAbove = solveDivider("r2", { vin: "5", r1: "10k", r2: "", vout: "5", vref: "", r2b: "" });
    expect(atOrAbove.rows).toEqual([]);
    expect(atOrAbove.notes).toEqual([{ text: "⚠ 目标输出需低于输入电压。", warn: true }]);
    const nonPositive = solveDivider("r2", { vin: "5", r1: "10k", r2: "", vout: "0", vref: "", r2b: "" });
    expect(nonPositive.notes).toEqual([{ text: "目标输出需大于 0。", warn: true }]);
  });

  it("r2 模式缺输入时提示", () => {
    const result = solveDivider("r2", { vin: "", r1: "10k", r2: "", vout: "3.3", vref: "", r2b: "" });
    expect(result.notes).toEqual([{ text: "请输入 Vin、R1 与目标 Vout。", warn: false }]);
  });

  it("ldo 模式：Vout=3.3、Vref=1.25、R2=10k → R1 精确值 16.4 kΩ + E96 上下取", () => {
    const result = solveDivider("ldo", { vin: "5", r1: "10k", r2: "", vout: "3.3", vref: "1.25", r2b: "10k" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "R1（上臂）精确值=16.4 kΩ",
      "分压比 R1/R2=1.640",
      "E96 向下取：16.2 kΩ → Vout=3.275 V（误差 0.76%）",
      "E96 向上取：16.5 kΩ → Vout=3.313 V（误差 0.38%）",
    ]);
    expect(result.notes).toEqual([
      { text: "输出精度同时受 Vref 精度影响；上臂静态电流 ≈ Vref/R2。", warn: false },
    ]);
  });

  it("ldo 模式：Vout ≤ Vref 或 Vref ≤ 0 时提示", () => {
    const invalid = solveDivider("ldo", { vin: "", r1: "", r2: "", vout: "1.25", vref: "1.25", r2b: "10k" });
    expect(invalid.rows).toEqual([]);
    expect(invalid.notes).toEqual([
      { text: "请输入目标 Vout、Vref（Vout > Vref）与反馈下臂 R2。", warn: false },
    ]);
  });

  it("bestDividerPairs：1k–1M 穷举，按误差升序取前 N", () => {
    const pairs = bestDividerPairs(0.5, 5);
    expect(pairs).toHaveLength(5);
    expect(pairs.every((pair) => pair.error === 0)).toBe(true); // R1=R2 精确 0.5
    for (let i = 1; i < pairs.length; i += 1) {
      expect(pairs[i].error).toBeGreaterThanOrEqual(pairs[i - 1].error);
    }
    const loose = bestDividerPairs(0.42, 3);
    expect(loose).toHaveLength(3);
    expect(Math.abs(loose[0].ratio - 0.42)).toBeLessThanOrEqual(Math.abs(loose[1].ratio - 0.42));
  });

  it("formats 6-significant-digit values without exponent notation (ticket #19)", () => {
    expect(formatSignificant(4.7e9, 6)).toBe("4700000000");
    expect(formatSignificant(0.1, 6)).toBe("0.1");
    expect(formatSignificant(1 / 3, 6)).toBe("0.333333");
    expect(formatSignificant(4700, 6)).toBe("4700");
    expect(formatSignificant(Number.NaN, 6)).toBe("—");
  });
});

describe("ee-utils solveLed：LED 限流电阻", () => {
  it("Vs=5、Vf=2.0（黄/橙预设）、N=1、If=20m → 精确 150Ω、推荐 E24 150Ω、实际 20 mA", () => {
    const result = solveLed({ vs: "5", vfPreset: "2.0", vfCustom: "2.5", count: "1", current: "20m" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "限流电阻精确值=150 Ω",
      "推荐标称（E24，电流不超）=150 Ω",
      "实际电流（用标称值）=20 mA",
      "电阻功耗=60 mW",
      "LED 总压降=2 V",
      "LED 总功耗=40 mW",
      "电路总功耗=100 mW",
    ]);
    expect(result.notes).toEqual([
      { text: "建议选 1% 精度电阻；实际电流会随 Vf 温漂与批次变化。", warn: false },
    ]);
  });

  it("N=2：精确值 50Ω → 推荐 E24 51Ω，实际电流 19.6 mA（不超 20 mA）", () => {
    const result = solveLed({ vs: "5", vfPreset: "2.0", vfCustom: "", count: "2", current: "20m" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "限流电阻精确值=50 Ω",
      "推荐标称（E24，电流不超）=51 Ω",
      "实际电流（用标称值）=19.6 mA",
      "电阻功耗=20 mW",
      "LED 总压降=4 V",
      "LED 总功耗=80 mW",
      "电路总功耗=100 mW",
    ]);
  });

  it("Vf=custom 时用自定义压降解析；2.5V/10mA → 精确 250Ω，E24 无 2.5 → 推荐 270Ω", () => {
    const result = solveLed({ vs: "5", vfPreset: "custom", vfCustom: "2.5", count: "1", current: "10m" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "限流电阻精确值=250 Ω",
      "推荐标称（E24，电流不超）=270 Ω",
      "实际电流（用标称值）=9.26 mA",
      "电阻功耗=25 mW",
      "LED 总压降=2.5 V",
      "LED 总功耗=25 mW",
      "电路总功耗=50 mW",
    ]);
  });

  it("Vs ≤ N·Vf → warn（含恰好相等边界）", () => {
    const insufficient = solveLed({ vs: "5", vfPreset: "2.0", vfCustom: "", count: "3", current: "20m" });
    expect(insufficient.rows).toEqual([]);
    expect(insufficient.notes).toEqual([
      { text: "⚠ 电源电压不足：3 颗 LED 串联需 Vs ≥ 6 V，当前 Vs = 5 V。", warn: true },
    ]);
    const boundary = solveLed({ vs: "6", vfPreset: "2.0", vfCustom: "", count: "3", current: "20m" });
    expect(boundary.rows).toEqual([]);
    expect(boundary.notes[0].warn).toBe(true);
  });

  it("缺输入或 Vf/If ≤ 0 时提示且不输出结果行", () => {
    const empty = solveLed({ vs: "", vfPreset: "2.0", vfCustom: "", count: "1", current: "" });
    expect(empty.rows).toEqual([]);
    expect(empty.notes).toEqual([{ text: "请输入电源电压、Vf 与工作电流。", warn: false }]);
    const zeroIf = solveLed({ vs: "5", vfPreset: "2.0", vfCustom: "", count: "1", current: "0" });
    expect(zeroIf.rows).toEqual([]);
    expect(zeroIf.notes).toEqual([{ text: "请输入电源电压、Vf 与工作电流。", warn: false }]);
  });

  it("串联数量非法时按 1 颗处理（parseInt || 1）", () => {
    const result = solveLed({ vs: "5", vfPreset: "2.0", vfCustom: "", count: "abc", current: "20m" });
    expect(result.rows.find((row) => row.label === "LED 总压降")?.value).toBe("2 V");
  });
});

describe("ee-utils 色环颜色表（对齐本地 app.js:94-109）", () => {
  it("DIGIT_COLORS 10 色标签与色值与本地一致", () => {
    expect(DIGIT_COLORS.map((color) => color.label)).toEqual(
      ["黑", "棕", "红", "橙", "黄", "绿", "蓝", "紫", "灰", "白"],
    );
    expect(DIGIT_COLORS.map((color) => color.hex)).toEqual(
      ["#181818", "#6d4c41", "#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#8e24aa", "#9e9e9e", "#eeeeee"],
    );
    expect(GOLD).toEqual({ label: "金", hex: "#c9a227" });
    expect(SILVER).toEqual({ label: "银", hex: "#c8c8c8" });
  });

  it("multColor：≤−2 银、−1 金、其余数字色", () => {
    expect(multColor(-2)).toBe(SILVER);
    expect(multColor(-1)).toBe(GOLD);
    expect(multColor(0)).toBe(DIGIT_COLORS[0]);
    expect(multColor(2)).toBe(DIGIT_COLORS[2]);
    expect(multColor(9)).toBe(DIGIT_COLORS[9]);
  });

  it("tolColor：公差码 → 颜色，20% 与未知码为 null（无色）", () => {
    expect(tolColor(0.5)).toBe(DIGIT_COLORS[5]);
    expect(tolColor(0.25)).toBe(DIGIT_COLORS[6]);
    expect(tolColor(0.1)).toBe(DIGIT_COLORS[7]);
    expect(tolColor(0.05)).toBe(DIGIT_COLORS[8]);
    expect(tolColor(1)).toBe(DIGIT_COLORS[1]);
    expect(tolColor(2)).toBe(DIGIT_COLORS[2]);
    expect(tolColor(5)).toBe(GOLD);
    expect(tolColor(10)).toBe(SILVER);
    expect(tolColor(20)).toBeNull();
    expect(tolColor(7)).toBeNull();
  });

  it("TC_DIGIT 温漂 ppm/K → 第 6 环数字色", () => {
    expect(TC_DIGIT).toEqual({ 100: 1, 50: 2, 15: 3, 25: 4, 10: 6, 5: 7 });
  });

  it("fmtMult：倍率文本", () => {
    expect(fmtMult(-2)).toBe("×0.01");
    expect(fmtMult(-1)).toBe("×0.1");
    expect(fmtMult(0)).toBe("×10^0");
    expect(fmtMult(2)).toBe("×10^2");
    expect(fmtMult(9)).toBe("×10^9");
  });
});

describe("ee-utils valueToBands：阻值反推色环（对齐本地 app.js:326-339）", () => {
  it("4 环 4.7k → 数字 [4,7] 倍率 2", () => {
    expect(valueToBands(4700, 4, 5)).toEqual({ digits: [4, 7], mult: 2, tol: 5, fellBack: false, exact: 4700 });
  });

  it("5 环 4.7k → 数字 [4,7,0] 倍率 1", () => {
    expect(valueToBands(4700, 5, 5)).toEqual({ digits: [4, 7, 0], mult: 1, tol: 5, fellBack: false, exact: 4700 });
  });

  it("0.1Ω：4 环直接表示，5 环回落 4 环（fellBack）", () => {
    expect(valueToBands(0.1, 4, 5)).toEqual({ digits: [1, 0], mult: -2, tol: 5, fellBack: false, exact: 0.1 });
    expect(valueToBands(0.1, 5, 5)).toEqual({ digits: [1, 0], mult: -2, tol: 5, fellBack: true, exact: 0.1 });
  });

  it("0.05Ω：5 环回落 4 环后仍越界 → underflow", () => {
    expect(valueToBands(0.05, 5, 1)).toEqual({ underflow: true });
    expect(valueToBands(0.05, 4, 1)).toEqual({ underflow: true });
  });

  it("99G 恰好可表示，1e11 → overflow", () => {
    expect(valueToBands(99e9, 4, 5)).toEqual({ digits: [9, 9], mult: 9, tol: 5, fellBack: false, exact: 99e9 });
    expect(valueToBands(1e11, 4, 5)).toEqual({ overflow: true });
  });

  it("尾数四舍五入：4.75k/4 环 → 48×10² = 4.8k；9960/4 环进位 → 10×10³", () => {
    expect(valueToBands(4750, 4, 5)).toEqual({ digits: [4, 8], mult: 2, tol: 5, fellBack: false, exact: 4800 });
    expect(valueToBands(9960, 4, 5)).toEqual({ digits: [1, 0], mult: 3, tol: 5, fellBack: false, exact: 10000 });
  });

  it("非正数或无法解析 → null", () => {
    expect(valueToBands(0, 4, 5)).toBeNull();
    expect(valueToBands(-5, 4, 5)).toBeNull();
    expect(valueToBands(Number.NaN, 4, 5)).toBeNull();
  });

  it("2.2M/5 环/±1% → [2,2,0] ×10^4", () => {
    expect(valueToBands(2.2e6, 5, 1)).toEqual({ digits: [2, 2, 0], mult: 4, tol: 1, fellBack: false, exact: 2.2e6 });
  });
});

describe("ee-utils bandListForward：正向色环条（对齐本地 app.js:307-317）", () => {
  it("4 环：数字×2 + 倍率/公差 gap", () => {
    const list = bandListForward(4, 4, 7, 0, 2, 5, 100);
    expect(list).toEqual([
      { color: DIGIT_COLORS[4], gapBefore: false },
      { color: DIGIT_COLORS[7], gapBefore: false },
      { color: DIGIT_COLORS[2], gapBefore: true },
      { color: GOLD, gapBefore: true },
    ]);
  });

  it("5 环：含第 3 数字环", () => {
    const list = bandListForward(5, 4, 7, 0, 1, 1, 100);
    expect(list).toEqual([
      { color: DIGIT_COLORS[4], gapBefore: false },
      { color: DIGIT_COLORS[7], gapBefore: false },
      { color: DIGIT_COLORS[0], gapBefore: false },
      { color: DIGIT_COLORS[1], gapBefore: true },
      { color: DIGIT_COLORS[1], gapBefore: true },
    ]);
  });

  it("6 环：含第 3 数字环 + 温漂环；20% 公差为 ghost（color null）", () => {
    const list = bandListForward(6, 4, 7, 0, 2, 5, 50);
    expect(list).toEqual([
      { color: DIGIT_COLORS[4], gapBefore: false },
      { color: DIGIT_COLORS[7], gapBefore: false },
      { color: DIGIT_COLORS[0], gapBefore: false },
      { color: DIGIT_COLORS[2], gapBefore: true },
      { color: GOLD, gapBefore: true },
      { color: DIGIT_COLORS[TC_DIGIT[50]], gapBefore: true },
    ]);
    const ghost = bandListForward(4, 4, 7, 0, 2, 20, 100);
    expect(ghost[3]).toEqual({ color: null, gapBefore: true });
  });
});

describe("ee-utils solveResistorForward：色环 → 阻值", () => {
  it("4 环 黄紫红金 → 4.7 kΩ ±5%，范围与色环组成文字与本地一致", () => {
    const result = solveResistorForward({ bandCount: "4", d1: "4", d2: "7", d3: "0", multExp: "2", tol: "5", tc: "100" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "阻值=4.7 kΩ",
      "标称范围=4.46 kΩ ~ 4.93 kΩ",
      "公差=±5%",
      "色环组成=黄(4) · 紫(7) · 红(×10^2) · 金(±5%)",
    ]);
    expect(result.notes).toEqual([]);
    expect(result.bands).toHaveLength(4);
  });

  it("5 环 黄紫黑棕棕 → 4.7 kΩ ±1%", () => {
    const result = solveResistorForward({ bandCount: "5", d1: "4", d2: "7", d3: "0", multExp: "1", tol: "1", tc: "100" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "阻值=4.7 kΩ",
      "标称范围=4.65 kΩ ~ 4.75 kΩ",
      "公差=±1%",
      "色环组成=黄(4) · 紫(7) · 黑(0) · 棕(×10^1) · 棕(±1%)",
    ]);
    expect(result.bands).toHaveLength(5);
  });

  it("6 环：额外输出温度系数与温漂环", () => {
    const result = solveResistorForward({ bandCount: "6", d1: "4", d2: "7", d3: "0", multExp: "1", tol: "5", tc: "50" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "阻值=4.7 kΩ",
      "标称范围=4.46 kΩ ~ 4.93 kΩ",
      "公差=±5%",
      "温度系数=50 ppm/K",
      "色环组成=黄(4) · 紫(7) · 黑(0) · 棕(×10^1) · 金(±5%) · 红(50ppm/K)",
    ]);
    expect(result.bands).toHaveLength(6);
  });

  it("数字环全 0 → 阻值 0 warn，倍率/公差仍渲染", () => {
    const result = solveResistorForward({ bandCount: "4", d1: "0", d2: "0", d3: "0", multExp: "0", tol: "20", tc: "100" });
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "阻值=0 Ω",
      "标称范围=0 Ω ~ 0 Ω",
      "公差=±20%",
      "色环组成=黑(0) · 黑(0) · 黑(×10^0) · 无色(±20%)",
    ]);
    expect(result.notes).toEqual([{ text: "阻值为 0，请检查数字环。", warn: true }]);
    expect(result.bands[3]).toEqual({ color: null, gapBefore: true });
  });
});

describe("ee-utils solveResistorReverse：阻值 → 色环", () => {
  it("4.7k/4 环/金 → 黄(4) 紫(7) 红(×10^2) 金(±5%)，精确匹配", () => {
    const result = solveResistorReverse("4.7k", "4", "5");
    expect(result.chips).toEqual([
      { color: DIGIT_COLORS[4], text: "4" },
      { color: DIGIT_COLORS[7], text: "7" },
      { color: DIGIT_COLORS[2], text: "×10^2" },
      { color: GOLD, text: "±5%" },
    ]);
    expect(result.note).toBe(" 精确匹配 4.7 kΩ。");
  });

  it("4.7k/5 环 → 黄紫黑 ×10^1", () => {
    const result = solveResistorReverse("4.7k", "5", "5");
    expect(result.chips.map((chip) => chip.text)).toEqual(["4", "7", "0", "×10^1", "±5%"]);
    expect(result.note).toBe(" 精确匹配 4.7 kΩ。");
  });

  it("4.75k/4 环 → 最近可表示值 4.8k 提示", () => {
    const result = solveResistorReverse("4.75k", "4", "5");
    expect(result.chips.map((chip) => chip.text)).toEqual(["4", "8", "×10^2", "±5%"]);
    expect(result.note).toBe(" 最近可表示值为 4.8 kΩ，目标 4.75 kΩ。");
  });

  it("0.1Ω/5 环 → 回落 4 环并注明（0.1 Ω 按 SI 显示为 100 mΩ）", () => {
    const result = solveResistorReverse("0.1", "5", "5");
    expect(result.chips.map((chip) => chip.text)).toEqual(["1", "0", "×0.01", "±5%"]);
    expect(result.note).toBe("（5 环无法表示该阻值，已按 4 环给出） 精确匹配 100 mΩ。");
  });

  it("低于范围（50m）与超出范围（1e11）的边界提示", () => {
    const under = solveResistorReverse("50m", "5", "1");
    expect(under.chips).toEqual([]);
    expect(under.note).toBe("低于色环可表示范围（4 环最低 0.1 Ω，建议用采样电阻）。");
    const over = solveResistorReverse("1e11", "4", "5");
    expect(over.chips).toEqual([]);
    expect(over.note).toBe("超出色环可表示范围（最高 99 × 10⁹）。");
  });

  it("20% 无色环 chip 为 null 色块；非法输入提示", () => {
    const result = solveResistorReverse("4.7k", "4", "20");
    expect(result.chips[3]).toEqual({ color: null, text: "±20%" });
    const invalid = solveResistorReverse("abc", "4", "5");
    expect(invalid.chips).toEqual([]);
    expect(invalid.note).toBe("请输入有效阻值。");
  });
});

describe("ee-utils solveEseries：E 系列查询（对齐本地 app.js:400-447）", () => {
  it("4.7k/E24 → 最接近 4.7 kΩ（误差 0.00%），上下相邻均为自身", () => {
    const result = solveEseries("4.7k", 24);
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "最接近的标准值=4.7 kΩ（误差 0.00%）",
      "向下相邻=4.7 kΩ",
      "向上相邻=4.7 kΩ",
    ]);
    expect(result.notes).toEqual([{ text: "E24 系列标称公差 ±5%；值 = 10^(k/24)。", warn: false }]);
  });

  it("4.32k/E24 → 最接近 4.3 kΩ（误差 0.46%），向下 4.3k / 向上 4.7k", () => {
    const result = solveEseries("4.32k", 24);
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "最接近的标准值=4.3 kΩ（误差 0.46%）",
      "向下相邻=4.3 kΩ",
      "向上相邻=4.7 kΩ",
    ]);
  });

  it("4.32k/E96 → 精确命中 4.32 kΩ", () => {
    const result = solveEseries("4.32k", 96);
    expect(result.rows.map((row) => `${row.label}=${row.value}`)).toEqual([
      "最接近的标准值=4.32 kΩ（误差 0.00%）",
      "向下相邻=4.32 kΩ",
      "向上相邻=4.32 kΩ",
    ]);
  });

  it("E6 公差注释为 ±20%", () => {
    const result = solveEseries("4.7k", 6);
    expect(result.notes).toEqual([{ text: "E6 系列标称公差 ±20%；值 = 10^(k/6)。", warn: false }]);
  });

  it("两只 E24 串/并联逼近（10Ω–1MΩ，i≤j 穷举各取前 3）：4.7k 的表与本地一致", () => {
    const result = solveEseries("4.7k", 24);
    expect(result.seriesPairs.map((pair) => `${formatSI(pair.a, "Ω")}+${formatSI(pair.b, "Ω")}=${formatSI(pair.v, "Ω", 5)}（${formatPercent(pair.error)}）`)).toEqual([
      "1.1 kΩ+3.6 kΩ=4.7 kΩ（0.00%）",
      "2 kΩ+2.7 kΩ=4.7 kΩ（0.00%）",
      "10 Ω+4.7 kΩ=4.71 kΩ（0.21%）",
    ]);
    expect(result.parallelPairs.map((pair) => `${formatSI(pair.a, "Ω")}∥${formatSI(pair.b, "Ω")}=${formatSI(pair.v, "Ω", 5)}（${formatPercent(pair.error)}）`)).toEqual([
      "8.2 kΩ∥11 kΩ=4.6979 kΩ（-0.04%）",
      "5.1 kΩ∥62 kΩ=4.7124 kΩ（0.26%）",
      "5.6 kΩ∥30 kΩ=4.7191 kΩ（0.41%）",
    ]);
  });

  it("目标值非法或 ≤ 0 → 提示且无表格", () => {
    const empty = solveEseries("", 24);
    expect(empty.rows).toEqual([]);
    expect(empty.notes).toEqual([{ text: "请输入目标阻值（如 4k7）。", warn: false }]);
    expect(empty.seriesPairs).toEqual([]);
    expect(empty.parallelPairs).toEqual([]);
    const zero = solveEseries("0", 24);
    expect(zero.rows).toEqual([]);
    expect(zero.notes).toEqual([{ text: "请输入目标阻值（如 4k7）。", warn: false }]);
    const negative = solveEseries("-1k", 24);
    expect(negative.rows).toEqual([]);
  });
});

// ---------- 储能 / RC 电路 / 阻抗谐振（ticket #15，期望值取自本地 app.js 的 node vm 直跑输出） ----------

describe("ee-utils solveEnergy：电容/电感储能", () => {
  it("默认 C=100u V=5 L=1m I=1 → 1.25 mJ / 500 µC / 500 µJ", () => {
    const result = solveEnergy({ c: "100u", v: "5", l: "1m", i: "1" });
    expect(result.rows).toEqual([
      { label: "电容储能 ½CV²", value: "1.25 mJ" },
      { label: "电容电荷 Q = CV", value: "500 µC" },
      { label: "电感储能 ½LI²", value: "500 µJ" },
    ]);
    expect(result.notes).toEqual([]);
  });

  it("只给 C 与 V → 只出电容两行", () => {
    const result = solveEnergy({ c: "100u", v: "5", l: "", i: "" });
    expect(result.rows).toEqual([
      { label: "电容储能 ½CV²", value: "1.25 mJ" },
      { label: "电容电荷 Q = CV", value: "500 µC" },
    ]);
  });

  it("只给 L 与 I → 只出电感一行", () => {
    const result = solveEnergy({ c: "", v: "", l: "1m", i: "1" });
    expect(result.rows).toEqual([{ label: "电感储能 ½LI²", value: "500 µJ" }]);
  });

  it("全空或非法输入 → 提示「请输入 C 与 V，或 L 与 I。」", () => {
    const empty = solveEnergy({ c: "", v: "", l: "", i: "" });
    expect(empty.rows).toEqual([]);
    expect(empty.notes).toEqual([{ text: "请输入 C 与 V，或 L 与 I。", warn: false }]);
    const bad = solveEnergy({ c: "abc", v: "5", l: "", i: "" });
    expect(bad.rows).toEqual([]);
    expect(bad.notes).toEqual([{ text: "请输入 C 与 V，或 L 与 I。", warn: false }]);
  });

  it("另一组工程写法：C=1m F V=12 → 72 mJ / 12 mC；L=10m I=2 → 20 mJ", () => {
    const result = solveEnergy({ c: "1m", v: "12", l: "10m", i: "2" });
    expect(result.rows.map((row) => row.value)).toEqual(["72 mJ", "12 mC", "20 mJ"]);
  });
});

describe("ee-utils solveRc：RC 电路", () => {
  it("默认 R=10k C=100n → τ=1 ms、fc=159.2 Hz、90%/10% 时间=2.303 ms", () => {
    const result = solveRc({ r: "10k", c: "100n" });
    expect(result.rows).toEqual([
      { label: "时间常数 τ", value: "1 ms" },
      { label: "截止频率 fc", value: "159.2 Hz" },
      { label: "充到 90% / 放到 10% 所需时间", value: "2.303 ms" },
    ]);
    expect(result.notes).toEqual([]);
  });

  it("R=1k C=10n → τ=10 µs、fc=15.92 kHz、2.303 ms 换算为 23.03 µs", () => {
    const result = solveRc({ r: "1k", c: "10n" });
    expect(result.rows.map((row) => row.value)).toEqual(["10 µs", "15.92 kHz", "23.03 µs"]);
  });

  it("缺 C 或非法输入 → 提示「请输入 R 与 C（如 10k、100n）。」", () => {
    const missing = solveRc({ r: "10k", c: "" });
    expect(missing.rows).toEqual([]);
    expect(missing.notes).toEqual([{ text: "请输入 R 与 C（如 10k、100n）。", warn: false }]);
    const zero = solveRc({ r: "0", c: "100n" });
    expect(zero.notes).toEqual([{ text: "请输入 R 与 C（如 10k、100n）。", warn: false }]);
  });

  it("1τ–5τ 充放电百分比表为本地版的固定文案", () => {
    expect(RC_TAU_TABLE.charge).toEqual(["63.2%", "86.5%", "95.0%", "98.2%", "99.3%"]);
    expect(RC_TAU_TABLE.discharge).toEqual(["36.8%", "13.5%", "5.0%", "1.8%", "0.7%"]);
  });
});

describe("ee-utils solveReactance：阻抗/谐振", () => {
  it("默认 f=1k C=100n L=10m R=100 → 六行结果 + 容性 note", () => {
    const result = solveReactance({ f: "1k", c: "100n", l: "10m", r: "100" });
    expect(result.rows).toEqual([
      { label: "容抗 |Xc|", value: "1.592 kΩ" },
      { label: "感抗 |XL|", value: "62.83 Ω" },
      { label: "谐振频率 f0", value: "5.033 kHz" },
      { label: "串联总阻抗 |Z|", value: "1.532 kΩ" },
      { label: "阻抗角 φ", value: "-86.3°" },
      { label: "品质因数 Q", value: "15.29" },
    ]);
    expect(result.notes).toEqual([{ text: "当前频率下电路呈容性（Xc > XL）。", warn: false }]);
  });

  it("R 留空 → 只出 Xc/XL/f0 三行，不输出阻抗角与品质因数，note 保留", () => {
    const result = solveReactance({ f: "1k", c: "100n", l: "10m", r: "" });
    expect(result.rows.map((row) => row.label)).toEqual(["容抗 |Xc|", "感抗 |XL|", "谐振频率 f0"]);
    expect(result.notes).toEqual([{ text: "当前频率下电路呈容性（Xc > XL）。", warn: false }]);
  });

  it("只有 C → 只出容抗一行且无 note；只有 L → 只出感抗一行且无 note", () => {
    const onlyC = solveReactance({ f: "1k", c: "100n", l: "", r: "100" });
    expect(onlyC.rows).toEqual([{ label: "容抗 |Xc|", value: "1.592 kΩ" }]);
    expect(onlyC.notes).toEqual([]);
    const onlyL = solveReactance({ f: "1k", c: "", l: "10m", r: "100" });
    expect(onlyL.rows).toEqual([{ label: "感抗 |XL|", value: "62.83 Ω" }]);
    expect(onlyL.notes).toEqual([]);
  });

  it("无 f 或全空 → 提示「请输入频率 f，以及 C / L（可再加串联 R）。」", () => {
    const noF = solveReactance({ f: "", c: "100n", l: "10m", r: "100" });
    expect(noF.rows).toEqual([]);
    expect(noF.notes).toEqual([{ text: "请输入频率 f，以及 C / L（可再加串联 R）。", warn: false }]);
    const allEmpty = solveReactance({ f: "", c: "", l: "", r: "" });
    expect(allEmpty.rows).toEqual([]);
    expect(allEmpty.notes).toEqual([{ text: "请输入频率 f，以及 C / L（可再加串联 R）。", warn: false }]);
  });

  it("f=5032.921210448703（恰为 LC 谐振点）→ φ=0.0°、Q=0.00、|Z|=R、note 谐振", () => {
    const result = solveReactance({ f: "5032.921210448703", c: "100n", l: "10m", r: "100" });
    expect(result.rows).toEqual([
      { label: "容抗 |Xc|", value: "316.2 Ω" },
      { label: "感抗 |XL|", value: "316.2 Ω" },
      { label: "谐振频率 f0", value: "5.033 kHz" },
      { label: "串联总阻抗 |Z|", value: "100 Ω" },
      { label: "阻抗角 φ", value: "0.0°" },
      { label: "品质因数 Q", value: "0.00" },
    ]);
    expect(result.notes).toEqual([{ text: "当前频率恰为谐振点（XL = Xc）。", warn: false }]);
  });

  it("f=20k → 感性（XL > Xc），|Z|=1.181 kΩ、φ=85.1°、Q=11.77", () => {
    const result = solveReactance({ f: "20k", c: "100n", l: "10m", r: "100" });
    expect(result.rows.map((row) => row.value)).toEqual([
      "79.58 Ω", "1.257 kΩ", "5.033 kHz", "1.181 kΩ", "85.1°", "11.77",
    ]);
    expect(result.notes).toEqual([{ text: "当前频率下电路呈感性（XL > Xc）。", warn: false }]);
  });
});

describe("ee-utils solveTimer555：555 定时器", () => {
  it("astable 默认 C=1u R1=4.7k R2=47k → 五行结果，无 note（占空比 52.4% > 50%）", () => {
    const result = solveTimer555("astable", { c: "1u", r1: "4.7k", r2: "47k", rm: "10k" });
    expect(result.rows).toEqual([
      { label: "频率 f", value: "14.62 Hz" },
      { label: "周期 T", value: "68.4 ms" },
      { label: "占空比", value: "52.4%" },
      { label: "高电平时间", value: "35.83 ms" },
      { label: "低电平时间", value: "32.57 ms" },
    ]);
    expect(result.notes).toEqual([]);
  });

  it("astable R1=R2=10k C=1u → 48.1 Hz / 占空比 66.7%", () => {
    const result = solveTimer555("astable", { c: "1u", r1: "10k", r2: "10k", rm: "10k" });
    expect(result.rows.map((row) => row.value)).toEqual([
      "48.1 Hz", "20.79 ms", "66.7%", "13.86 ms", "6.93 ms",
    ]);
    expect(result.notes).toEqual([]);
  });

  it("astable R1=0（占空比恰 50%）→ 触发标准接法 warn", () => {
    const result = solveTimer555("astable", { c: "1u", r1: "0", r2: "10k", rm: "10k" });
    expect(result.rows.map((row) => row.value)).toEqual([
      "72.15 Hz", "13.86 ms", "50.0%", "6.93 ms", "6.93 ms",
    ]);
    expect(result.notes).toEqual([
      { warn: true, text: "⚠ 标准接法占空比恒 > 50%；需要 < 50% 时用二极管旁路 R2（充电仅经 R1）。" },
    ]);
  });

  it("astable C 无效 → 提示「请输入 R1、R2、C。」", () => {
    const result = solveTimer555("astable", { c: "", r1: "4.7k", r2: "47k", rm: "10k" });
    expect(result.rows).toEqual([]);
    expect(result.notes).toEqual([{ warn: false, text: "请输入 R1、R2、C。" }]);
  });

  it("mono 默认 R=10k C=1u → 脉宽 11 ms、等效频率 90.91 Hz + 型号限制 note", () => {
    const result = solveTimer555("mono", { c: "1u", r1: "4.7k", r2: "47k", rm: "10k" });
    expect(result.rows).toEqual([
      { label: "单稳脉冲宽度 t", value: "11 ms" },
      { label: "等效频率 1/t", value: "90.91 Hz" },
    ]);
    expect(result.notes).toEqual([
      { warn: false, text: "触发脉宽需远小于 t；t 范围受 555 型号限制（典型 µs ~ 分钟级）。" },
    ]);
  });

  it("mono R=1M C=10u → 11 s / 90.91 mHz", () => {
    const result = solveTimer555("mono", { c: "10u", r1: "4.7k", r2: "47k", rm: "1M" });
    expect(result.rows.map((row) => row.value)).toEqual(["11 s", "90.91 mHz"]);
  });

  it("mono R=0 → 提示「请输入 R、C。」", () => {
    const result = solveTimer555("mono", { c: "1u", r1: "4.7k", r2: "47k", rm: "0" });
    expect(result.rows).toEqual([]);
    expect(result.notes).toEqual([{ warn: false, text: "请输入 R、C。" }]);
  });
});

describe("ee-utils solvePcbTrace：PCB 走线宽度（IPC-2221）", () => {
  it("默认外层 1oz 1A ΔT10 长度 50mm → 六行结果 + IPC note", () => {
    const result = solvePcbTrace({ i: "1", dt: "10", oz: "1", layer: "ext", len: "50" });
    expect(result.rows).toEqual([
      { label: "建议线宽", value: "11.8 mil（0.300 mm）" },
      { label: "导体截面积", value: "16.3 mil²（0.0105 mm²）" },
      { label: "铜厚", value: "0.035 mm（1 oz）" },
      { label: "走线电阻 @20°C", value: "82.46 mΩ" },
      { label: "压降", value: "82.46 mV" },
      { label: "功耗", value: "82.46 mW" },
    ]);
    expect(result.notes).toEqual([
      { warn: false, text: "IPC-2221 经验公式（外层 k=0.048，内层 k=0.024），结果偏保守；大电流请再核对 IPC-2152。" },
    ]);
  });

  it("内层 2oz 3A ΔT20 长度 0 → 只出三行（无电阻/压降/功耗）", () => {
    const result = solvePcbTrace({ i: "3", dt: "20", oz: "2", layer: "int", len: "0" });
    expect(result.rows).toEqual([
      { label: "建议线宽", value: "46.0 mil（1.167 mm）" },
      { label: "导体截面积", value: "126.7 mil²（0.0817 mm²）" },
      { label: "铜厚", value: "0.070 mm（2 oz）" },
    ]);
    expect(result.notes).toEqual([
      { warn: false, text: "IPC-2221 经验公式（外层 k=0.048，内层 k=0.024），结果偏保守；大电流请再核对 IPC-2152。" },
    ]);
  });

  it("3oz 内层 5A ΔT30 长度 100mm → 48.5 mil、电阻 13.41 mΩ", () => {
    const result = solvePcbTrace({ i: "5", dt: "30", oz: "3", layer: "int", len: "100" });
    expect(result.rows.map((row) => row.value)).toEqual([
      "48.5 mil（1.231 mm）", "200.4 mil²（0.1293 mm²）", "0.104 mm（3 oz）",
      "13.41 mΩ", "67.07 mV", "335.3 mW",
    ]);
  });

  it("0.2A → 线宽 1.3 mil 低于 6 mil 工艺下限 → warn + IPC note 仍保留", () => {
    const result = solvePcbTrace({ i: "0.2", dt: "10", oz: "1", layer: "ext", len: "50" });
    expect(result.rows[0]).toEqual({ label: "建议线宽", value: "1.3 mil（0.033 mm）" });
    expect(result.notes).toEqual([
      { warn: true, text: "⚠ 计算线宽 1.3 mil 低于常见工艺下限（6 mil），请确认板厂能力。" },
      { warn: false, text: "IPC-2221 经验公式（外层 k=0.048，内层 k=0.024），结果偏保守；大电流请再核对 IPC-2152。" },
    ]);
  });

  it("电流为空 → 提示「请输入电流与允许温升。」", () => {
    const result = solvePcbTrace({ i: "", dt: "10", oz: "1", layer: "ext", len: "50" });
    expect(result.rows).toEqual([]);
    expect(result.notes).toEqual([{ warn: false, text: "请输入电流与允许温升。" }]);
  });

  it("0.5oz 外层 0.5A 长度 50.8mm → 9.1 mil、电阻 218 mΩ", () => {
    const result = solvePcbTrace({ i: "0.5", dt: "10", oz: "0.5", layer: "ext", len: "50.8" });
    expect(result.rows.map((row) => row.value)).toEqual([
      "9.1 mil（0.231 mm）", "6.3 mil²（0.0040 mm²）", "0.017 mm（0.5 oz）",
      "218 mΩ", "109 mV", "54.49 mW",
    ]);
  });
});

describe("ee-utils solveAwg：AWG 线规", () => {
  it("默认 n=20 → 线径 0.812 mm / 0.518 mm² / 33.31 Ω/km / 4.64 kg/km + 载流量 note", () => {
    const result = solveAwg("20");
    expect(result.rows).toEqual([
      { label: "线径", value: "0.812 mm（0.0320 in）" },
      { label: "截面积", value: "0.518 mm²" },
      { label: "铜阻 @20°C", value: "33.31 Ω/km" },
      { label: "铜重", value: "4.64 kg/km" },
    ]);
    expect(result.notes).toEqual([
      { warn: false, text: "AWG 20：载流量与绝缘、散热强相关，经验值约 3–8 A/mm²（短时可更高），请按场景降额。" },
    ]);
  });

  it("n=0 → 8.251 mm / 53.475 mm² / 479.14 kg/km", () => {
    const result = solveAwg("0");
    expect(result.rows.map((row) => row.value)).toEqual([
      "8.251 mm（0.3249 in）", "53.475 mm²", "0.32 Ω/km", "479.14 kg/km",
    ]);
    expect(result.notes[0].text.startsWith("AWG 0：")).toBe(true);
    expect(result.notes).toHaveLength(1);
  });

  it("n=-1（00/2/0）→ 名称 2/0 AWG + 编号解释 note", () => {
    const result = solveAwg("-1");
    expect(result.rows.map((row) => row.value)).toEqual([
      "9.266 mm（0.3648 in）", "67.431 mm²", "0.26 Ω/km", "604.18 kg/km",
    ]);
    expect(result.notes).toEqual([
      { warn: false, text: "2/0 AWG：载流量与绝缘、散热强相关，经验值约 3–8 A/mm²（短时可更高），请按场景降额。" },
      { warn: false, text: "编号 −1 / −2 / −3 对应 00（2/0）、000（3/0）、0000（4/0）。" },
    ]);
  });

  it("n=-2 / n=-3 → 名称 3/0 与 4/0 AWG", () => {
    expect(solveAwg("-2").notes[0].text.startsWith("3/0 AWG：")).toBe(true);
    expect(solveAwg("-3").notes[0].text.startsWith("4/0 AWG：")).toBe(true);
    expect(solveAwg("-3").rows[0].value).toBe("11.684 mm（0.4600 in）");
  });

  it("n=40 → 0.080 mm / 3441.07 Ω/km", () => {
    const result = solveAwg("40");
    expect(result.rows.map((row) => row.value)).toEqual([
      "0.080 mm（0.0031 in）", "0.005 mm²", "3441.07 Ω/km", "0.04 kg/km",
    ]);
  });

  it("n=10 → 2.588 mm / 5.261 mm² / 3.28 Ω/km / 47.14 kg/km", () => {
    const result = solveAwg("10");
    expect(result.rows.map((row) => row.value)).toEqual([
      "2.588 mm（0.1019 in）", "5.261 mm²", "3.28 Ω/km", "47.14 kg/km",
    ]);
  });

  it("范围外 n=41 / n=-4 / 空 → 提示「请输入 −3 ~ 40 的 AWG 编号（00 = −1）。」", () => {
    for (const n of ["41", "-4", ""]) {
      const result = solveAwg(n);
      expect(result.rows).toEqual([]);
      expect(result.notes).toEqual([{ warn: false, text: "请输入 −3 ~ 40 的 AWG 编号（00 = −1）。" }]);
    }
  });
});

// ---------- 大整数运算（对齐本地 toolBigint，app.js:797-836） ----------

describe("ee-utils 大整数运算：parseBigPrefixed 与 groupDigits", () => {
  it("解析 0x/0b/0o 前缀、下划线与空白分隔、正负号", () => {
    expect(parseBigPrefixed("0xFF")).toBe(BigInt(255));
    expect(parseBigPrefixed("0b1010")).toBe(BigInt(10));
    expect(parseBigPrefixed("0o777")).toBe(BigInt(511));
    expect(parseBigPrefixed("  1_000  ")).toBe(BigInt(1000));
    expect(parseBigPrefixed("+42")).toBe(BigInt(42));
    expect(parseBigPrefixed("-5")).toBe(BigInt(-5));
    expect(parseBigPrefixed("123456789")).toBe(BigInt(123456789));
    // 空白分隔符在解析前剥除：12 34 → 1234
    expect(parseBigPrefixed("12 34")).toBe(BigInt(1234));
  });

  it("负号与前缀组合（本地版此处抛 SyntaxError，移植修复为返回正确值）", () => {
    expect(parseBigPrefixed("-0x10")).toBe(BigInt(-16));
    expect(parseBigPrefixed("-0b101")).toBe(BigInt(-5));
    expect(parseBigPrefixed("-0o7")).toBe(BigInt(-7));
  });

  it("非法与空输入返回 null", () => {
    for (const raw of ["abc", "1.5", "", "0x", "1z", "0b12"]) {
      expect(parseBigPrefixed(raw)).toBeNull();
    }
  });

  it("groupDigits：千位 3 位分组、负号前置、4 位十六进制分组", () => {
    expect(groupDigits("121932631112635269", 3)).toBe("121 932 631 112 635 269");
    expect(groupDigits("-15", 3)).toBe("-15");
    expect(groupDigits("1234567", 4)).toBe("123 4567");
    expect(groupDigits("255", 4)).toBe("255");
    expect(groupDigits("00000000", 4)).toBe("0000 0000");
  });
});

describe("ee-utils 大整数运算：solveBigint", () => {
  it("乘法 123456789 × 987654321 → 十进制/十六进制/位数三行", () => {
    const result = solveBigint("123456789", "mul", "987654321");
    expect(result.rows).toEqual([
      { label: "结果（十进制）", value: "121 932 631 112 635 269" },
      { label: "结果（十六进制）", value: "0x1B1 3114 FBFF 5385" },
      { label: "结果位数（十进制）", value: "18 位" },
    ]);
    expect(result.notes).toEqual([]);
  });

  it("十六进制操作数加法 → 0x 前缀 + 4 位分组大写；负结果负号前置", () => {
    expect(solveBigint("0xDEADBEEF", "add", "0x1").rows[1].value).toBe("0xDEAD BEF0");
    expect(solveBigint("-5", "sub", "10").rows[0].value).toBe("-15");
    expect(solveBigint("-5", "sub", "10").rows[1].value).toBe("-0xF");
  });

  it("div 整除（向零截断）与 mod", () => {
    expect(solveBigint("-7", "div", "2").rows[0].value).toBe("-3");
    expect(solveBigint("123", "mod", "45").rows[0].value).toBe("33");
  });

  it("除数为 0 / 模数为 0 → warn", () => {
    expect(solveBigint("1", "div", "0").notes).toEqual([{ text: "✗ 除数为 0。", warn: true }]);
    expect(solveBigint("1", "mod", "0").notes).toEqual([{ text: "✗ 模数为 0。", warn: true }]);
    expect(solveBigint("1", "div", "0").rows).toEqual([]);
  });

  it("操作数无法解析 → 提示支持十进制与 0x/0b/0o 前缀", () => {
    expect(solveBigint("abc", "add", "1").notes).toEqual([
      { text: "操作数无法解析（支持十进制与 0x/0b/0o 前缀）。", warn: true },
    ]);
  });

  it("pow：2^4096 可显示（1234 位），2^4097 → 指数过大", () => {
    const ok = solveBigint("2", "pow", "4096");
    expect(ok.notes).toEqual([]);
    expect(ok.rows[0].value.replace(/ /gu, "").length).toBe(1234);
    expect(ok.rows[0].value.startsWith("1 044 388 881")).toBe(true);
    expect(ok.rows[1].value.startsWith("0x1 0000")).toBe(true);
    expect(ok.rows[2].value).toBe("1234 位");
    expect(solveBigint("2", "pow", "4097").notes).toEqual([{ text: "✗ 指数过大（≤ 4096）。", warn: true }]);
  });

  it("pow：负指数与结果位数过大 → 各自提示", () => {
    expect(solveBigint("2", "pow", "-1").notes).toEqual([{ text: "✗ 不支持负指数。", warn: true }]);
    expect(solveBigint("12345678901234567890", "pow", "4096").notes).toEqual([
      { text: "✗ 结果位数过大，已放弃显示。", warn: true },
    ]);
  });

  it("pow 边界：结果恰好 20000 位可显示，20001 位放弃（含负数按本地含符号计数）", () => {
    expect(solveBigint(`1${"0".repeat(19999)}`, "pow", "1").rows[2].value).toBe("20000 位");
    expect(solveBigint(`1${"0".repeat(20000)}`, "pow", "1").notes).toEqual([
      { text: "✗ 结果位数过大，已放弃显示。", warn: true },
    ]);
  });
});

// ---------- 位运算（对齐本地 toolBitops，app.js:710-740） ----------

describe("ee-utils 位运算：parseBigIntRadix", () => {
  it("按进制解析，去空白与下划线，前缀按进制剥除", () => {
    expect(parseBigIntRadix("0xF0", 16)).toBe(BigInt(240));
    expect(parseBigIntRadix("FF", 16)).toBe(BigInt(255));
    expect(parseBigIntRadix("10_10", 16)).toBe(BigInt(4112));
    // 本地版行为：base 16 只剥 0x，"0b11" 按十六进制逐位解析（0·16³+b·16²+1·16+1）
    expect(parseBigIntRadix("0b11", 16)).toBe(BigInt(2833));
    expect(parseBigIntRadix("12", 16)).toBe(BigInt(18));
    expect(parseBigIntRadix("-1", 10)).toBe(BigInt(-1));
    expect(parseBigIntRadix("1010", 2)).toBe(BigInt(10));
    expect(parseBigIntRadix("377", 8)).toBe(BigInt(255));
    expect(parseBigIntRadix("-0x1", 16)).toBe(BigInt(-1));
  });

  it("非法与空输入返回 null", () => {
    expect(parseBigIntRadix("zz", 16)).toBeNull();
    expect(parseBigIntRadix("0x", 16)).toBeNull();
    expect(parseBigIntRadix("2", 2)).toBeNull();
    expect(parseBigIntRadix("8", 8)).toBeNull();
    expect(parseBigIntRadix("", 10)).toBeNull();
  });
});

describe("ee-utils 位运算：solveBitops", () => {
  const defaultInputs: BitopsInputs = { a: "0xF0", aBase: 16, b: "0x3C", bBase: 16, width: 8, shift: "2" };
  const rowsText = (rows: ToolRow[]) => rows.map((row) => `${row.label} = ${row.value}`);

  it("8 位默认向量：AND/OR/XOR/NOT/移位七行 + 掩码 note", () => {
    const result = solveBitops(defaultInputs);
    expect(rowsText(result.rows)).toEqual([
      "A AND B = 0x30 · 48 · 0011 0000B",
      "A OR B = 0xFC · -4 · 1111 1100B",
      "A XOR B = 0xCC · -52 · 1100 1100B",
      "NOT A = 0x0F · 15 · 0000 1111B",
      "A << 2 = 0xC0 · -64 · 1100 0000B",
      "A >> 2（算术） = 0xFC · -4 · 1111 1100B",
      "A >>> 2（逻辑） = 0x3C · 60 · 0011 1100B",
    ]);
    expect(result.notes).toEqual([{ text: "输入已按 8 位掩码截断；十进制列为补码（有符号）解释。", warn: false }]);
  });

  it("16 位：NOT 全零、算术/逻辑移位差异", () => {
    const result = solveBitops({ a: "0xFFFF", aBase: 16, b: "1", bBase: 10, width: 16, shift: "4" });
    expect(rowsText(result.rows)).toEqual([
      "A AND B = 0x0001 · 1 · 0000 0000 0000 0001B",
      "A OR B = 0xFFFF · -1 · 1111 1111 1111 1111B",
      "A XOR B = 0xFFFE · -2 · 1111 1111 1111 1110B",
      "NOT A = 0x0000 · 0 · 0000 0000 0000 0000B",
      "A << 4 = 0xFFF0 · -16 · 1111 1111 1111 0000B",
      "A >> 4（算术） = 0xFFFF · -1 · 1111 1111 1111 1111B",
      "A >>> 4（逻辑） = 0x0FFF · 4095 · 0000 1111 1111 1111B",
    ]);
  });

  it("32 位：最高位为 1 时算术移位补 1、逻辑移位补 0", () => {
    const result = solveBitops({ a: "0x80000000", aBase: 16, b: "1", bBase: 10, width: 32, shift: "1" });
    expect(rowsText(result.rows)).toEqual([
      "A AND B = 0x00000000 · 0 · 0000 0000 0000 0000 0000 0000 0000 0000B",
      "A OR B = 0x80000001 · -2147483647 · 1000 0000 0000 0000 0000 0000 0000 0001B",
      "A XOR B = 0x80000001 · -2147483647 · 1000 0000 0000 0000 0000 0000 0000 0001B",
      "NOT A = 0x7FFFFFFF · 2147483647 · 0111 1111 1111 1111 1111 1111 1111 1111B",
      "A << 1 = 0x00000000 · 0 · 0000 0000 0000 0000 0000 0000 0000 0000B",
      "A >> 1（算术） = 0xC0000000 · -1073741824 · 1100 0000 0000 0000 0000 0000 0000 0000B",
      "A >>> 1（逻辑） = 0x40000000 · 1073741824 · 0100 0000 0000 0000 0000 0000 0000 0000B",
    ]);
  });

  it("64 位：0x8000000000000000 与补码十进制", () => {
    const result = solveBitops({ a: "0x8000000000000000", aBase: 16, b: "1", bBase: 10, width: 64, shift: "1" });
    expect(rowsText(result.rows)).toEqual([
      "A AND B = 0x0000000000000000 · 0 · 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000B",
      "A OR B = 0x8000000000000001 · -9223372036854775807 · 1000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0001B",
      "A XOR B = 0x8000000000000001 · -9223372036854775807 · 1000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0001B",
      "NOT A = 0x7FFFFFFFFFFFFFFF · 9223372036854775807 · 0111 1111 1111 1111 1111 1111 1111 1111 1111 1111 1111 1111 1111 1111 1111 1111B",
      "A << 1 = 0x0000000000000000 · 0 · 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000B",
      "A >> 1（算术） = 0xC000000000000000 · -4611686018427387904 · 1100 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000B",
      "A >>> 1（逻辑） = 0x4000000000000000 · 4611686018427387904 · 0100 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000B",
    ]);
  });

  it("十进制负操作数：-1 按补码回绕为 0xFF", () => {
    const result = solveBitops({ a: "-1", aBase: 10, b: "255", bBase: 10, width: 8, shift: "1" });
    expect(rowsText(result.rows)).toEqual([
      "A AND B = 0xFF · -1 · 1111 1111B",
      "A OR B = 0xFF · -1 · 1111 1111B",
      "A XOR B = 0x00 · 0 · 0000 0000B",
      "NOT A = 0x00 · 0 · 0000 0000B",
      "A << 1 = 0xFE · -2 · 1111 1110B",
      "A >> 1（算术） = 0xFF · -1 · 1111 1111B",
      "A >>> 1（逻辑） = 0x7F · 127 · 0111 1111B",
    ]);
  });

  it("二进制与八进制操作数输入", () => {
    const bin = solveBitops({ a: "1010", aBase: 2, b: "0011", bBase: 2, width: 8, shift: "0" });
    expect(rowsText(bin.rows)).toEqual([
      "A AND B = 0x02 · 2 · 0000 0010B",
      "A OR B = 0x0B · 11 · 0000 1011B",
      "A XOR B = 0x09 · 9 · 0000 1001B",
      "NOT A = 0xF5 · -11 · 1111 0101B",
      "A << 0 = 0x0A · 10 · 0000 1010B",
      "A >> 0（算术） = 0x0A · 10 · 0000 1010B",
      "A >>> 0（逻辑） = 0x0A · 10 · 0000 1010B",
    ]);
    const oct = solveBitops({ a: "377", aBase: 8, b: "1", bBase: 8, width: 8, shift: "1" });
    expect(oct.rows[1].value).toBe("0xFF · -1 · 1111 1111B");
  });

  it("移位量 clamp 到 0–128：999 → 128，非数字 → 0", () => {
    const clamped = solveBitops({ ...defaultInputs, shift: "999" });
    expect(clamped.rows[4].label).toBe("A << 128");
    expect(clamped.rows[4].value).toBe("0x00 · 0 · 0000 0000B");
    expect(clamped.rows[5].value).toBe("0xFF · -1 · 1111 1111B");
    const zero = solveBitops({ ...defaultInputs, shift: "abc" });
    expect(zero.rows[4].label).toBe("A << 0");
    expect(zero.rows[4].value).toBe("0xF0 · -16 · 1111 0000B");
  });

  it("输入超位宽 → 按 w 位掩码截断（0x1FF → 0xFF）", () => {
    const result = solveBitops({ a: "0x1FF", aBase: 16, b: "1", bBase: 10, width: 8, shift: "0" });
    expect(rowsText(result.rows)).toEqual([
      "A AND B = 0x01 · 1 · 0000 0001B",
      "A OR B = 0xFF · -1 · 1111 1111B",
      "A XOR B = 0xFE · -2 · 1111 1110B",
      "NOT A = 0x00 · 0 · 0000 0000B",
      "A << 0 = 0xFF · -1 · 1111 1111B",
      "A >> 0（算术） = 0xFF · -1 · 1111 1111B",
      "A >>> 0（逻辑） = 0xFF · -1 · 1111 1111B",
    ]);
  });

  it("操作数无法解析 → warn", () => {
    const result = solveBitops({ ...defaultInputs, a: "zz" });
    expect(result.rows).toEqual([]);
    expect(result.notes).toEqual([{ text: "操作数无法解析。", warn: true }]);
  });
});

// ---------- IEEE 754（对齐本地 toolFloat，app.js:745-795） ----------

describe("ee-utils IEEE 754：formatFloatValue", () => {
  it("NaN / ±Infinity / 有限值的字符串化", () => {
    expect(formatFloatValue(Number.NaN)).toBe("NaN");
    expect(formatFloatValue(Number.POSITIVE_INFINITY)).toBe("Infinity");
    expect(formatFloatValue(Number.NEGATIVE_INFINITY)).toBe("-Infinity");
    expect(formatFloatValue(-0.5)).toBe("-0.5");
    expect(formatFloatValue(0)).toBe("0");
  });
});

describe("ee-utils IEEE 754：solveFloat754", () => {
  const pairs = (rows: ToolRow[]) => rows.map((row) => [row.label, row.value] as const);

  it("3.14 → float32/float64 HEX、实际表示值、拆解与小端内存字节", () => {
    const result = solveFloat754({ num: "3.14", hex32: "", hex64: "" });
    expect(pairs(result.rows)).toEqual([
      ["float32 HEX", "4048F5C3"],
      ["float64 HEX", "40091EB851EB851F"],
      ["float32 实际表示值", "3.140000104904175"],
      ["float32 拆解", "规格化数 · 符号 + · 指数 128 · 尾数 0x48F5C3"],
      ["float32 内存字节（小端）", "C3 F5 48 40"],
    ]);
    expect(result.notes).toEqual([]);
  });

  it("NaN / ±Infinity 特判", () => {
    expect(pairs(solveFloat754({ num: "NaN", hex32: "", hex64: "" }).rows)).toEqual([
      ["float32 HEX", "7FC00000"],
      ["float64 HEX", "7FF8000000000000"],
      ["float32 实际表示值", "NaN"],
      ["float32 拆解", "NaN · 符号 + · 指数 255 · 尾数 0x400000"],
      ["float32 内存字节（小端）", "00 00 C0 7F"],
    ]);
    expect(pairs(solveFloat754({ num: "Infinity", hex32: "", hex64: "" }).rows)).toEqual([
      ["float32 HEX", "7F800000"],
      ["float64 HEX", "7FF0000000000000"],
      ["float32 实际表示值", "Infinity"],
      ["float32 拆解", "无穷大 · 符号 + · 指数 255 · 尾数 0x000000"],
      ["float32 内存字节（小端）", "00 00 80 7F"],
    ]);
    expect(pairs(solveFloat754({ num: "-Infinity", hex32: "", hex64: "" }).rows)).toEqual([
      ["float32 HEX", "FF800000"],
      ["float64 HEX", "FFF0000000000000"],
      ["float32 实际表示值", "-Infinity"],
      ["float32 拆解", "无穷大 · 符号 - · 指数 255 · 尾数 0x000000"],
      ["float32 内存字节（小端）", "00 00 80 FF"],
    ]);
  });

  it("-0 / 0 → 零分类并保留符号；1e-40 → float32 非规格化数", () => {
    expect(pairs(solveFloat754({ num: "-0", hex32: "", hex64: "" }).rows)).toEqual([
      ["float32 HEX", "80000000"],
      ["float64 HEX", "8000000000000000"],
      ["float32 实际表示值", "0"],
      ["float32 拆解", "零 · 符号 - · 指数 0 · 尾数 0x000000"],
      ["float32 内存字节（小端）", "00 00 00 80"],
    ]);
    expect(pairs(solveFloat754({ num: "0", hex32: "", hex64: "" }).rows)).toEqual([
      ["float32 HEX", "00000000"],
      ["float64 HEX", "0000000000000000"],
      ["float32 实际表示值", "0"],
      ["float32 拆解", "零 · 符号 + · 指数 0 · 尾数 0x000000"],
      ["float32 内存字节（小端）", "00 00 00 00"],
    ]);
    expect(pairs(solveFloat754({ num: "1e-40", hex32: "", hex64: "" }).rows)).toEqual([
      ["float32 HEX", "000116C2"],
      ["float64 HEX", "37A16C262777579C"],
      ["float32 实际表示值", "9.99994610111476e-41"],
      ["float32 拆解", "非规格化数 · 符号 + · 指数 0 · 尾数 0x0116C2"],
      ["float32 内存字节（小端）", "C2 16 01 00"],
    ]);
  });

  it("-0.5 → 规格化负数", () => {
    expect(pairs(solveFloat754({ num: "-0.5", hex32: "", hex64: "" }).rows)).toEqual([
      ["float32 HEX", "BF000000"],
      ["float64 HEX", "BFE0000000000000"],
      ["float32 实际表示值", "-0.5"],
      ["float32 拆解", "规格化数 · 符号 - · 指数 126 · 尾数 0x000000"],
      ["float32 内存字节（小端）", "00 00 00 BF"],
    ]);
  });

  it("HEX 反向注入：0x 前缀与裸十六进制均可（本地版裸值误判无效，移植修复）", () => {
    expect(pairs(solveFloat754({ num: "", hex32: "0x4048F5C3", hex64: "" }).rows)).toEqual([
      ["HEX → float32 值", "3.140000104904175"],
    ]);
    expect(pairs(solveFloat754({ num: "", hex32: "4048F5C3", hex64: "" }).rows)).toEqual([
      ["HEX → float32 值", "3.140000104904175"],
    ]);
    expect(pairs(solveFloat754({ num: "", hex32: "C0000000", hex64: "" }).rows)).toEqual([
      ["HEX → float32 值", "-2"],
    ]);
    expect(pairs(solveFloat754({ num: "", hex32: "", hex64: "0x40091EB851EB851F" }).rows)).toEqual([
      ["HEX → float64 值", "3.14"],
    ]);
    expect(pairs(solveFloat754({ num: "", hex32: "", hex64: "40091EB851EB851F" }).rows)).toEqual([
      ["HEX → float64 值", "3.14"],
    ]);
  });

  it("HEX 非法格式 → 各自 warn（超长、非十六进制、空 0x）", () => {
    expect(solveFloat754({ num: "", hex32: "123456789", hex64: "" }).notes).toEqual([
      { text: "float32 HEX 格式无效（应为 ≤8 位十六进制）。", warn: true },
    ]);
    expect(solveFloat754({ num: "", hex32: "XYZ", hex64: "" }).notes).toEqual([
      { text: "float32 HEX 格式无效（应为 ≤8 位十六进制）。", warn: true },
    ]);
    expect(solveFloat754({ num: "", hex32: "0x", hex64: "" }).notes).toEqual([
      { text: "float32 HEX 格式无效（应为 ≤8 位十六进制）。", warn: true },
    ]);
    expect(solveFloat754({ num: "", hex32: "", hex64: "123456789ABCDEF01" }).notes).toEqual([
      { text: "float64 HEX 格式无效（应为 ≤16 位十六进制）。", warn: true },
    ]);
    expect(solveFloat754({ num: "", hex32: "", hex64: "GHOST" }).notes).toEqual([
      { text: "float64 HEX 格式无效（应为 ≤16 位十六进制）。", warn: true },
    ]);
  });

  it("num 与 HEX 同填 → 两组结果按序输出", () => {
    const result = solveFloat754({ num: "3.14", hex32: "0x4048F5C3", hex64: "" });
    expect(pairs(result.rows)).toEqual([
      ["float32 HEX", "4048F5C3"],
      ["float64 HEX", "40091EB851EB851F"],
      ["float32 实际表示值", "3.140000104904175"],
      ["float32 拆解", "规格化数 · 符号 + · 指数 128 · 尾数 0x48F5C3"],
      ["float32 内存字节（小端）", "C3 F5 48 40"],
      ["HEX → float32 值", "3.140000104904175"],
    ]);
  });

  it("全空 → 提示任填一侧；非法数值 → 无法解析", () => {
    expect(solveFloat754({ num: "", hex32: "", hex64: "" }).rows).toEqual([]);
    expect(solveFloat754({ num: "", hex32: "", hex64: "" }).notes).toEqual([
      { text: "请输入十进制数值或 HEX（任一侧即可）。", warn: false },
    ]);
    expect(solveFloat754({ num: "abc", hex32: "", hex64: "" }).notes).toEqual([
      { text: "无法解析数值。", warn: true },
    ]);
    // "nan" 大小写不敏感地按 NaN 接受
    expect(solveFloat754({ num: "nan", hex32: "", hex64: "" }).rows[2].value).toBe("NaN");
  });
});

describe("HTML 实体转义/还原", () => {
  it("转义默认样例：五个特殊字符全部处理，单引号用数字实体 &#39;", () => {
    expect(escapeHtmlEntities('a < b && c > d "quoted"')).toBe(
      "a &lt; b &amp;&amp; c &gt; d &quot;quoted&quot;",
    );
    expect(escapeHtmlEntities("it's")).toBe("it&#39;s");
    expect(escapeHtmlEntities('<div class="x">&</div>')).toBe(
      "&lt;div class=&quot;x&quot;&gt;&amp;&lt;/div&gt;",
    );
    // 其余字符（含中文、emoji）原样不动
    expect(escapeHtmlEntities("你好 EE 🙂")).toBe("你好 EE 🙂");
    expect(escapeHtmlEntities("")).toBe("");
  });

  it("反转义：命名 + 十进制 + 十六进制实体", () => {
    expect(unescapeHtmlEntities("&lt;p&gt; &quot;q&quot; &apos;a&apos;")).toBe(`<p> "q" 'a'`);
    // 本地版把 &nbsp; 还原为普通空格（不是 U+00A0）
    expect(unescapeHtmlEntities("A&nbsp;B")).toBe("A B");
    expect(unescapeHtmlEntities("&#65;&#x41;&#x27;&#39;")).toBe("AA''");
    expect(unescapeHtmlEntities("中文 &#20013; &#x4E2D;")).toBe("中文 中 中");
    // 非 BMP 码点（代理对）也可还原
    expect(unescapeHtmlEntities("&#x1F600;")).toBe("\u{1F600}");
  });

  it("反转义最后替换 &amp;：&amp;lt; 保持字面 &lt;，不二次解码", () => {
    expect(unescapeHtmlEntities("&amp;lt;")).toBe("&lt;");
    expect(unescapeHtmlEntities("&amp;#65;")).toBe("&#65;");
    expect(unescapeHtmlEntities("&amp;")).toBe("&");
  });

  it("非法码点原样保留：越界（>0x10FFFF）与代理区（D800–DFFF）", () => {
    expect(unescapeHtmlEntities("&#55296;")).toBe("&#55296;"); // 0xD800 代理区下界
    expect(unescapeHtmlEntities("&#57343;")).toBe("&#57343;"); // 0xDFFF 代理区上界
    expect(unescapeHtmlEntities("&#1114112;")).toBe("&#1114112;"); // 0x10FFFF + 1
    expect(unescapeHtmlEntities("&#x110000;")).toBe("&#x110000;");
    expect(unescapeHtmlEntities("&#99999999999999999999;")).toBe("&#99999999999999999999;");
    expect(unescapeHtmlEntities("&#xGG;")).toBe("&#xGG;"); // 非十六进制不匹配
    // 边界上的合法码点正常还原
    expect(unescapeHtmlEntities("&#0;")).toBe("\u0000");
    expect(unescapeHtmlEntities("&#1114111;")).toBe("\u{10FFFF}");
    expect(unescapeHtmlEntities("&#x10FFFF;")).toBe("\u{10FFFF}");
  });

  it("escape → unescape 双向 round-trip", () => {
    const samples = [
      'a < b && c > d "quoted"',
      "it's",
      "<script>alert(1)</script>",
      "中文 & 特殊字符 🎛️",
      "",
    ];
    for (const sample of samples) {
      expect(unescapeHtmlEntities(escapeHtmlEntities(sample))).toBe(sample);
    }
  });
});

describe("HTTP 状态码", () => {
  it("HTTP_CODES 共 35 条，码点顺序与本地版一致", () => {
    expect(HTTP_CODES).toHaveLength(35);
    expect(HTTP_CODES.map(([code]) => code)).toEqual([
      100, 101, 200, 201, 202, 204, 206, 301, 302, 303, 304, 307, 308, 400, 401, 403, 404, 405,
      408, 409, 410, 413, 414, 415, 418, 422, 429, 431, 451, 500, 501, 502, 503, 504, 505,
    ]);
  });

  it("关键条目内容与本地版一致（首条、418 彩蛋、451、末条）", () => {
    expect(HTTP_CODES[0]).toEqual([100, "Continue", "继续：已收到请求头，客户端应继续发送主体"]);
    expect(HTTP_CODES).toContainEqual([418, "I'm a teapot", "我是一个茶壶（彩蛋）"]);
    expect(HTTP_CODES).toContainEqual([451, "Unavailable For Legal Reasons", "因法律原因不可用"]);
    expect(HTTP_CODES[HTTP_CODES.length - 1]).toEqual([
      505, "HTTP Version Not Supported", "HTTP 版本不支持",
    ]);
  });

  it("筛选：数字 / 英文短语 / 中文说明，大小写不敏感", () => {
    expect(filterHttpCodes("404").map(([code]) => code)).toEqual([404]);
    expect(filterHttpCodes("not found").map(([code]) => code)).toEqual([404]);
    expect(filterHttpCodes("TEAPOT").map(([code]) => code)).toEqual([418]);
    expect(filterHttpCodes("重定向").map(([code]) => code)).toEqual([301, 302, 307, 308]);
    expect(filterHttpCodes("redirect").map(([code]) => code)).toEqual([307, 308]);
    expect(filterHttpCodes("限流").map(([code]) => code)).toEqual([429]);
    expect(filterHttpCodes("40").map(([code]) => code)).toEqual([
      400, 401, 403, 404, 405, 408, 409,
    ]);
  });

  it("空查询（含纯空白）返回全表；2xx 无命中（与本地版一致）", () => {
    expect(filterHttpCodes("")).toHaveLength(35);
    expect(filterHttpCodes("   ")).toHaveLength(35);
    expect(filterHttpCodes("2xx")).toEqual([]);
  });
});

describe("公式速查数据", () => {
  it("11 个主题与本地版公式页一致", () => {
    expect(EE_FORMULA_ROWS).toHaveLength(11);
    expect(EE_FORMULA_ROWS.map((row) => row.topic)).toEqual([
      "欧姆定律",
      "电阻串并联",
      "分压 / 分流",
      "RC / RL",
      "电抗 / 谐振",
      "555 定时器",
      "储能",
      "PCB 线宽（IPC-2221）",
      "AWG 线规",
      "常用常数",
      "常用换算",
    ]);
  });

  it("关键公式与数据内容存在", () => {
    const all = EE_FORMULA_ROWS.map((row) => row.segments.map((segment) => segment.text).join("")).join("\n");
    expect(all).toContain("V = I·R");
    expect(all).toContain("P = V·I = I²R = V²/R");
    expect(all).toContain("Vout = Vin·R2/(R1+R2)");
    expect(all).toContain("fc = 1/(2πRC)");
    expect(all).toContain("f0 = 1/(2π√(LC))");
    expect(all).toContain("f = 1.44/((R1+2R2)·C)");
    expect(all).toContain("E = ½CV²");
    expect(all).toContain("I = k·ΔT^0.44·A^0.725");
    expect(all).toContain("0.127·92^((36−n)/39)");
    expect(all).toContain("V_T(300K) ≈ 26 mV");
    expect(all).toContain("1 mil = 25.4 µm");
  });

  it("三条 note：封装功率 / 逻辑电平 / 小阻值采样电阻（R050 为代码段）", () => {
    expect(EE_FORMULA_NOTES).toHaveLength(3);
    const notes = EE_FORMULA_NOTES.map((segments) => segments.map((segment) => segment.text).join(""));
    expect(notes[0]).toContain("0201 1/20W");
    expect(notes[0]).toContain("2512 1W");
    expect(notes[1]).toContain("74HC");
    expect(notes[2]).toContain("R050");
    expect(EE_FORMULA_NOTES[2].some((segment) => segment.code && segment.text === "R050")).toBe(true);
  });
});
