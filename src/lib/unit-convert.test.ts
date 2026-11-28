import { describe, expect, it } from "vitest";
import { UNIT_CATEGORIES, convert, getUnitCategory } from "./unit-convert";

// lautung/online-toolbox#26：unit 工具从「长度 + SI 词头」扩为 11 类换算。
// 系数期望值全部取自票面给定的换算系数基准（独立于实现的已知真值），禁止用实现重算。
const REQUIRED_UNITS: Record<string, readonly string[]> = {
  length: ["mm", "cm", "m", "km", "in", "ft", "mi"],
  area: ["cm²", "m²", "ha", "km²", "ft²", "acre"],
  volume: ["mL", "L", "m³", "gal(US)", "ft³"],
  mass: ["mg", "g", "kg", "t", "oz", "lb"],
  temperature: ["°C", "°F", "K"],
  speed: ["m/s", "km/h", "mph", "knot"],
  pressure: ["Pa", "kPa", "MPa", "bar", "atm", "psi", "mmHg"],
  power: ["mW", "W", "kW", "MW", "hp"],
  energy: ["J", "kJ", "Wh", "kWh", "cal", "kcal"],
  density: ["kg/m³", "g/cm³", "kg/L", "lb/ft³"],
  data: ["B", "kB", "MB", "GB", "TB", "KiB", "MiB", "GiB", "TiB"],
};

describe("单位类别注册表", () => {
  it("共 11 类，id 与顺序符合票面类别表", () => {
    expect(UNIT_CATEGORIES.map((category) => category.id)).toEqual([
      "length", "area", "volume", "mass", "temperature", "speed",
      "pressure", "power", "energy", "density", "data",
    ]);
  });

  it("每类都有中文类别名、基准单位与默认换算对，且默认对属于该类", () => {
    for (const category of UNIT_CATEGORIES) {
      expect(category.label.length).toBeGreaterThan(0);
      const symbols = category.units.map((unit) => unit.symbol);
      expect(symbols).toContain(category.base);
      expect(symbols).toContain(category.defaultFrom);
      expect(symbols).toContain(category.defaultTo);
    }
    expect(getUnitCategory("length")).toMatchObject({ id: "length", base: "m", defaultFrom: "m", defaultTo: "cm" });
    expect(getUnitCategory("nope")).toBeUndefined();
  });

  it("每类的必需单位齐全且不缺不重", () => {
    for (const [id, required] of Object.entries(REQUIRED_UNITS)) {
      const category = getUnitCategory(id);
      expect(category, `类别 ${id} 应存在`).toBeDefined();
      const symbols = category!.units.map((unit) => unit.symbol);
      for (const symbol of required) expect(symbols, `${id} 缺 ${symbol}`).toContain(symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    }
  });

  it("每个单位都有中文标签；线性单位 factor 为正数", () => {
    for (const category of UNIT_CATEGORIES) {
      for (const unit of category.units) {
        expect(unit.label.length).toBeGreaterThan(0);
        if ("factor" in unit) expect(unit.factor).toBeGreaterThan(0);
      }
    }
  });

  it("精确约定系数与票面基准一致", () => {
    const factorOf = (id: string, symbol: string) => {
      const category = getUnitCategory(id);
      if (!category || category.kind !== "linear") throw new Error(`仅线性类别可查 factor：${id}`);
      return category.units.find((unit) => unit.symbol === symbol)!.factor;
    };
    // 精确约定值
    expect(factorOf("length", "in")).toBe(0.0254);
    expect(factorOf("length", "ft")).toBe(0.3048);
    expect(factorOf("length", "mi")).toBe(1609.344);
    expect(factorOf("mass", "lb")).toBe(0.45359237);
    expect(factorOf("mass", "oz")).toBe(0.028349523125);
    expect(factorOf("pressure", "bar")).toBe(1e5);
    expect(factorOf("pressure", "atm")).toBe(101325);
    expect(factorOf("energy", "cal")).toBe(4.184);
    expect(factorOf("energy", "kcal")).toBe(4184);
    expect(factorOf("energy", "Wh")).toBe(3600);
    expect(factorOf("energy", "kWh")).toBe(3.6e6);
    expect(factorOf("area", "ha")).toBe(1e4);
    expect(factorOf("volume", "gal(US)")).toBe(3.785411784e-3);
    expect(factorOf("speed", "mph")).toBe(0.44704);
    expect(factorOf("speed", "knot")).toBe(1852 / 3600);
    // 导出/惯例值（票面容差口径）
    expect(factorOf("pressure", "psi")).toBeCloseTo(6894.757293168, 9);
    expect(factorOf("pressure", "mmHg")).toBeCloseTo(133.322387415, 9);
    expect(factorOf("power", "hp")).toBeCloseTo(745.699871582, 9);
    expect(factorOf("area", "ft²")).toBe(0.09290304);
    expect(factorOf("area", "acre")).toBe(4046.8564224);
    expect(factorOf("volume", "ft³")).toBeCloseTo(0.028316846592, 12);
    expect(factorOf("density", "lb/ft³")).toBeCloseTo(16.0184634, 6);
  });
});

describe("线性类别 convert", () => {
  it("长度默认对 m→cm：1 m = 100 cm（既有行为回归）", () => {
    expect(convert(1, "m", "cm", "length")).toBe(100);
    expect(convert(2.5, "km", "m", "length")).toBe(2500);
  });

  it("英制精确系数抽查：1 mi = 1609.344 m，1 lb = 0.45359237 kg", () => {
    expect(convert(1, "mi", "m", "length")).toBe(1609.344);
    expect(convert(1, "lb", "kg", "mass")).toBe(0.45359237);
    expect(convert(1, "acre", "m²", "area")).toBe(4046.8564224);
    expect(convert(1, "gal(US)", "L", "volume")).toBe(3.785411784);
  });

  it("惯例约值抽查：1 psi ≈ 6894.757293168 Pa，1 hp ≈ 745.699871582 W", () => {
    expect(convert(1, "psi", "Pa", "pressure")).toBeCloseTo(6894.757293168, 9);
    expect(convert(1, "hp", "W", "power")).toBeCloseTo(745.699871582, 9);
    expect(convert(1, "atm", "kPa", "pressure")).toBeCloseTo(101.325, 9);
  });

  it("密度派生一致：1 lb / 1 ft³ 与密度表 lb/ft³ 系数一致（容差）", () => {
    const viaMassVolume = convert(1, "lb", "kg", "mass") / convert(1, "ft³", "m³", "volume");
    expect(convert(1, "lb/ft³", "kg/m³", "density")).toBeCloseTo(viaMassVolume, 6);
  });

  it("速度：1 knot = 1852 m/h ≈ 0.514444 m/s，60 km/h ≈ 16.666667 m/s", () => {
    expect(convert(1, "knot", "m/s", "speed")).toBeCloseTo(1852 / 3600, 12);
    expect(convert(60, "km/h", "m/s", "speed")).toBeCloseTo(60 / 3.6, 9);
  });
});

describe("温度仿射换算", () => {
  it("−40 °C ↔ −40 °F 相等（票面必须边界）", () => {
    expect(convert(-40, "°C", "°F", "temperature")).toBeCloseTo(-40, 9);
    expect(convert(-40, "°F", "°C", "temperature")).toBeCloseTo(-40, 9);
  });

  it("常用点：100 °C = 212 °F，0 °C = 273.15 K，32 °F = 0 °C", () => {
    expect(convert(100, "°C", "°F", "temperature")).toBeCloseTo(212, 9);
    expect(convert(0, "°C", "K", "temperature")).toBe(273.15);
    expect(convert(32, "°F", "°C", "temperature")).toBeCloseTo(0, 9);
  });

  it("0 K 恰好允许（−273.15 °C → 0 K）；低于绝对零度拒绝并提示", () => {
    expect(convert(-273.15, "°C", "K", "temperature")).toBe(0);
    expect(() => convert(-273.16, "°C", "K", "temperature")).toThrow(/绝对零度/);
    expect(() => convert(-1, "K", "°C", "temperature")).toThrow(/绝对零度/);
    expect(() => convert(-460, "°F", "°C", "temperature")).toThrow(/绝对零度/);
  });
});

describe("数据量双轨", () => {
  it("1 KiB = 1024 B 且 1 kB = 1000 B（口径差异），轨内幂次进位正确", () => {
    expect(convert(1, "KiB", "B", "data")).toBe(1024);
    expect(convert(1, "kB", "B", "data")).toBe(1000);
    expect(convert(1, "MiB", "KiB", "data")).toBe(1024);
    expect(convert(1, "TB", "GB", "data")).toBe(1000);
  });

  it("跨口径经基准 B 折算：1 GB ≈ 0.9313 GiB（500 GB 硬盘显示约 465 GB 的来源）", () => {
    expect(convert(1, "GB", "GiB", "data")).toBeCloseTo(1e9 / 1024 ** 3, 12);
    expect(convert(500, "GB", "GiB", "data")).toBeCloseTo((500 * 1e9) / 1024 ** 3, 9);
  });
});

describe("往返一致性与错误处理", () => {
  it("每类别每单位对：from→to→from 恢复原值（容差 1e-8）", () => {
    for (const category of UNIT_CATEGORIES) {
      const symbols = category.units.map((unit) => unit.symbol);
      for (const from of symbols) {
        for (const to of symbols) {
          const back = convert(convert(123.456, from, to, category.id), to, from, category.id);
          expect(back, `${category.id} ${from}→${to}→${from}`).toBeCloseTo(123.456, 8);
        }
      }
    }
  });

  it("未知类别与未知单位抛出可读错误", () => {
    expect(() => convert(1, "m", "cm", "currency")).toThrow(/未知单位类别/);
    expect(() => convert(1, "yd", "m", "length")).toThrow(/不支持单位/);
    expect(() => convert(1, "m", "nmi", "length")).toThrow(/不支持单位/);
  });

  it("非有限数值拒绝", () => {
    expect(() => convert(Number.NaN, "m", "cm", "length")).toThrow(/有限数值/);
    expect(() => convert(Number.POSITIVE_INFINITY, "m", "cm", "length")).toThrow(/有限数值/);
  });
});
