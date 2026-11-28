import { describe, expect, it } from "vitest";
import {
  bestDividerPairs,
  decadeExpand,
  E12,
  E24,
  E6,
  formatSI,
  nearestAbove,
  parseSI,
  SERIES_TOLERANCE,
  seriesBase,
  solveDivider,
  solveOhm,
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
});
