"use client";

import { useMemo, useState } from "react";
import {
  DIGIT_COLORS,
  EE_FORMULA_NOTES,
  EE_FORMULA_ROWS,
  escapeHtmlEntities,
  filterHttpCodes,
  formatPercent,
  formatSI,
  HTTP_CODES,
  RC_TAU_TABLE,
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
  solveRc,
  solveReactance,
  solveResistorForward,
  solveResistorReverse,
  solveTimer555,
  unescapeHtmlEntities,
  type AwgResult,
  type BandColor,
  type BandSegment,
  type BigintOp,
  type BitopsInputs,
  type DividerInputs,
  type DividerMode,
  type EnergyInputs,
  type FormulaSegment,
  type LedInputs,
  type OhmInputs,
  type PcbTraceInputs,
  type RcInputs,
  type ReactanceInputs,
  type ResistorForwardInputs,
  type Timer555Inputs,
  type Timer555Mode,
} from "@/lib/ee-utils";
import { CopyButton, ToolError, ToolLabel } from "./shared";

export const EE_TOOL_IDS = [
  "ohms-law",
  "voltage-divider",
  "led-resistor",
  "resistor-color-code",
  "e-series",
  "energy-storage",
  "rc-time-constant",
  "reactance-resonance",
  "timer-555",
  "pcb-trace-width",
  "awg-wire-gauge",
  "bigint-calc",
  "bitwise-ops",
  "ieee754-inspect",
  "html-entities",
  "http-status-codes",
  "ee-formulas",
] as const;

export function EETools({ toolId }: { toolId: string }) {
  if (toolId === "ohms-law") return <OhmsLawTool />;
  if (toolId === "voltage-divider") return <VoltageDividerTool />;
  if (toolId === "led-resistor") return <LedResistorTool />;
  if (toolId === "resistor-color-code") return <ResistorColorCodeTool />;
  if (toolId === "e-series") return <ESeriesTool />;
  if (toolId === "energy-storage") return <EnergyStorageTool />;
  if (toolId === "rc-time-constant") return <RcTimeConstantTool />;
  if (toolId === "reactance-resonance") return <ReactanceResonanceTool />;
  if (toolId === "timer-555") return <Timer555Tool />;
  if (toolId === "pcb-trace-width") return <PcbTraceWidthTool />;
  if (toolId === "awg-wire-gauge") return <AwgWireGaugeTool />;
  if (toolId === "bigint-calc") return <BigintCalcTool />;
  if (toolId === "bitwise-ops") return <BitwiseOpsTool />;
  if (toolId === "ieee754-inspect") return <Ieee754InspectTool />;
  if (toolId === "html-entities") return <HtmlEntitiesTool />;
  if (toolId === "http-status-codes") return <HttpStatusCodesTool />;
  if (toolId === "ee-formulas") return <EeFormulasTool />;
  return null;
}

const ohmFields: { key: keyof OhmInputs; label: string; placeholder: string }[] = [
  { key: "v", label: "电压 V（V）", placeholder: "如 5 / 3V3" },
  { key: "i", label: "电流 I（A）", placeholder: "如 20m" },
  { key: "r", label: "电阻 R（Ω）", placeholder: "如 4k7" },
  { key: "p", label: "功率 P（W）", placeholder: "如 500m" },
];

function OhmsLawTool() {
  const [values, setValues] = useState<OhmInputs>({ v: "5", i: "", r: "1k", p: "" });
  const result = useMemo(() => solveOhm(values), [values]);
  const copyText = useMemo(
    () => result.rows.map((row) => `${row.label}：${row.value}`).join("\n"),
    [result],
  );
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <div className="field-grid">
          {ohmFields.map((field) => (
            <div key={field.key}>
              <ToolLabel htmlFor={`ohm-${field.key}`}>{field.label}</ToolLabel>
              <input
                className="tool-input"
                id={`ohm-${field.key}`}
                inputMode="decimal"
                onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                placeholder={field.placeholder}
                value={values[field.key]}
              />
            </div>
          ))}
        </div>
        <p>输入任意两个量，其余两个自动算出；≥3 个输入时做 2% 一致性检查。支持 4k7、0R1、10µ、3V3 等工程写法，输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">至少输入两个量后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

const dividerModeOptions: { value: DividerMode; label: string }[] = [
  { value: "out", label: "已知 R1 / R2 求输出" },
  { value: "r2", label: "已知目标 Vout 求 R2" },
  { value: "ldo", label: "LDO 反馈分压求 R1" },
];

const dividerFields: { key: keyof DividerInputs; label: string; modes: readonly DividerMode[] }[] = [
  { key: "vin", label: "输入电压 Vin（V）", modes: ["out", "r2"] },
  { key: "r1", label: "上臂 R1（Ω）", modes: ["out", "r2"] },
  { key: "r2", label: "下臂 R2（Ω）", modes: ["out"] },
  { key: "vout", label: "目标输出 Vout（V）", modes: ["r2", "ldo"] },
  { key: "vref", label: "基准电压 Vref（V）", modes: ["ldo"] },
  { key: "r2b", label: "反馈下臂 R2（Ω）", modes: ["ldo"] },
];

function VoltageDividerTool() {
  const [mode, setMode] = useState<DividerMode>("out");
  const [values, setValues] = useState<DividerInputs>({ vin: "5", r1: "10k", r2: "10k", vout: "3.3", vref: "1.25", r2b: "10k" });
  const result = useMemo(() => solveDivider(mode, values), [mode, values]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    result.suggestions.forEach((pair, index) => {
      lines.push(`#${index + 1} R1=${formatSI(pair.r1, "Ω")} R2=${formatSI(pair.r2, "Ω")} 比例=${formatPercent(pair.ratio)} 误差=${formatPercent(pair.error)}`);
    });
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="dv-mode">模式</ToolLabel>
        <select
          className="tool-select"
          id="dv-mode"
          onChange={(event) => setMode(event.target.value as DividerMode)}
          value={mode}
        >
          {dividerModeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        {dividerFields.filter((field) => field.modes.includes(mode)).map((field) => (
          <div key={field.key}>
            <ToolLabel htmlFor={`dv-${field.key}`}>{field.label}</ToolLabel>
            <input
              className="tool-input"
              id={`dv-${field.key}`}
              inputMode="decimal"
              onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
              value={values[field.key]}
            />
          </div>
        ))}
        <p>支持 4k7、10k、10µ 等工程写法；切换模式时字段随之显隐，输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">按所选模式输入参数后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        {result.suggestions.length > 0 && (
          <>
            <ToolLabel>E24 组合建议（1k–1M）</ToolLabel>
            <div className="resource-table-wrap">
              <table className="resource-table">
                <thead>
                  <tr><th>方案</th><th>R1（上）</th><th>R2（下）</th><th>输出比例</th><th>误差</th></tr>
                </thead>
                <tbody>
                  {result.suggestions.map((pair, index) => (
                    <tr key={`${pair.r1}-${pair.r2}`}>
                      <td>#{index + 1}</td>
                      <td>{formatSI(pair.r1, "Ω")}</td>
                      <td>{formatSI(pair.r2, "Ω")}</td>
                      <td>{formatPercent(pair.ratio)}</td>
                      <td>{formatPercent(pair.error)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- LED 限流电阻 ----------

// 与本地 led.html 相同的下拉（两枚 3.2 选项同值不同色，key 用 label 区分）。
const ledVfOptions: readonly { value: string; label: string }[] = [
  { value: "1.2", label: "红外 ≈1.2 V" },
  { value: "1.8", label: "红色 ≈1.8 V" },
  { value: "2.0", label: "黄/橙 ≈2.0 V" },
  { value: "2.1", label: "绿色 ≈2.1 V" },
  { value: "3.2", label: "蓝色 ≈3.2 V" },
  { value: "3.2", label: "白色 ≈3.2 V" },
  { value: "custom", label: "自定义…" },
];

function LedResistorTool() {
  const [vs, setVs] = useState("5");
  const [vfPreset, setVfPreset] = useState("2.0");
  const [vfCustom, setVfCustom] = useState("2.5");
  const [count, setCount] = useState("1");
  const [current, setCurrent] = useState("20m");
  const inputs: LedInputs = useMemo(
    () => ({ vs, vfPreset, vfCustom, count, current }),
    [vs, vfPreset, vfCustom, count, current],
  );
  const result = useMemo(() => solveLed(inputs), [inputs]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="led-vs">电源电压 Vs（V）</ToolLabel>
        <input
          className="tool-input"
          id="led-vs"
          inputMode="decimal"
          onChange={(event) => setVs(event.target.value)}
          placeholder="如 5 / 3V3"
          value={vs}
        />
        <ToolLabel htmlFor="led-vf">LED 正向压降 Vf</ToolLabel>
        <select
          className="tool-select"
          id="led-vf"
          onChange={(event) => setVfPreset(event.target.value)}
          value={vfPreset}
        >
          {ledVfOptions.map((option) => <option key={option.label} value={option.value}>{option.label}</option>)}
        </select>
        {vfPreset === "custom" && (
          <>
            <ToolLabel htmlFor="led-vfc">自定义 Vf（V）</ToolLabel>
            <input
              className="tool-input"
              id="led-vfc"
              inputMode="decimal"
              onChange={(event) => setVfCustom(event.target.value)}
              value={vfCustom}
            />
          </>
        )}
        <ToolLabel htmlFor="led-n">串联数量 N</ToolLabel>
        <input
          className="tool-input"
          id="led-n"
          min={1}
          onChange={(event) => setCount(event.target.value)}
          step={1}
          type="number"
          value={count}
        />
        <ToolLabel htmlFor="led-if">工作电流 If（A）</ToolLabel>
        <input
          className="tool-input"
          id="led-if"
          inputMode="decimal"
          onChange={(event) => setCurrent(event.target.value)}
          placeholder="如 20m"
          value={current}
        />
        <p>R = (Vs − N·Vf) / If。推荐不小于精确值的最接近 E24 标称阻值（保证电流不超标）；支持 20m、3V3 等工程写法，输入即时计算。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入电源电压、Vf 与工作电流后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- 色环电阻（双向） ----------

const resistorBandCountOptions = [
  { value: "4", label: "4 环" },
  { value: "5", label: "5 环" },
  { value: "6", label: "6 环" },
];

const digitOptions: readonly { value: string; label: string }[] = DIGIT_COLORS.map((color, digit) => ({
  value: String(digit),
  label: `${digit} — ${color.label}`,
}));

const multOptions: readonly { value: string; label: string }[] = [
  { value: "-2", label: "银 ×0.01" },
  { value: "-1", label: "金 ×0.1" },
  { value: "0", label: "黑 ×1" },
  { value: "1", label: "棕 ×10" },
  { value: "2", label: "红 ×100" },
  { value: "3", label: "橙 ×1k" },
  { value: "4", label: "黄 ×10k" },
  { value: "5", label: "绿 ×100k" },
  { value: "6", label: "蓝 ×1M" },
  { value: "7", label: "紫 ×10M" },
  { value: "8", label: "灰 ×100M" },
  { value: "9", label: "白 ×1G" },
];

const toleranceOptions: readonly { value: string; label: string }[] = [
  { value: "0.5", label: "绿 ±0.5%" },
  { value: "0.25", label: "蓝 ±0.25%" },
  { value: "0.1", label: "紫 ±0.1%" },
  { value: "0.05", label: "灰 ±0.05%" },
  { value: "1", label: "棕 ±1%" },
  { value: "2", label: "红 ±2%" },
  { value: "5", label: "金 ±5%" },
  { value: "10", label: "银 ±10%" },
  { value: "20", label: "无色 ±20%" },
];

const tcOptions: readonly { value: string; label: string }[] = [
  { value: "100", label: "棕 100 ppm/K" },
  { value: "50", label: "红 50 ppm/K" },
  { value: "15", label: "橙 15 ppm/K" },
  { value: "25", label: "黄 25 ppm/K" },
  { value: "10", label: "蓝 10 ppm/K" },
  { value: "5", label: "紫 5 ppm/K" },
];

function BandStrip({ bands }: { bands: BandSegment[] }) {
  return (
    <div aria-label="色环示意" style={{ alignItems: "center", display: "flex", gap: 8, margin: "2px 0 6px" }}>
      <div style={{ background: "var(--line-strong)", flex: 1, height: 2 }} />
      <div
        style={{
          alignItems: "center",
          background: "var(--surface-subtle)",
          border: "1px solid var(--line-strong)",
          borderRadius: 14,
          display: "flex",
          gap: 4,
          padding: "11px 12px",
        }}
      >
        {bands.map((band, index) => (
          <div
            key={index}
            style={{
              background: band.color?.hex ?? "transparent",
              border: band.color ? "none" : "1px dashed var(--line-strong)",
              borderRadius: 2,
              boxShadow: band.color ? "inset 0 0 0 1px rgba(0,0,0,0.14)" : "none",
              height: 24,
              marginLeft: band.gapBefore ? 8 : 0,
              width: 12,
            }}
            title={band.color?.label ?? "无色"}
          />
        ))}
      </div>
      <div style={{ background: "var(--line-strong)", flex: 1, height: 2 }} />
    </div>
  );
}

function BandChip({ color, text }: { color: BandColor | null; text: string }) {
  return (
    <span
      style={{
        alignItems: "center",
        background: "var(--surface-subtle)",
        border: "1px solid var(--line)",
        borderRadius: 999,
        display: "inline-flex",
        fontSize: 13,
        gap: 6,
        padding: "3px 10px",
      }}
    >
      <span
        style={{
          background: color?.hex ?? "transparent",
          border: color ? "none" : "1px dashed var(--text-muted)",
          borderRadius: 3,
          boxShadow: color ? "inset 0 0 0 1px rgba(0,0,0,0.14)" : "none",
          display: "inline-block",
          height: 12,
          width: 12,
        }}
      />
      {text}
    </span>
  );
}

function ResistorColorCodeTool() {
  const [forward, setForward] = useState<ResistorForwardInputs>({
    bandCount: "4", d1: "4", d2: "7", d3: "0", multExp: "2", tol: "5", tc: "100",
  });
  const [revValue, setRevValue] = useState("4.7k");
  const [revBands, setRevBands] = useState("4");
  const [revTol, setRevTol] = useState("5");

  const forwardResult = useMemo(() => solveResistorForward(forward), [forward]);
  const reverseResult = useMemo(() => solveResistorReverse(revValue, revBands, revTol), [revValue, revBands, revTol]);

  const forwardCopy = useMemo(() => {
    const lines = forwardResult.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of forwardResult.notes) lines.push(note.text);
    return lines.join("\n");
  }, [forwardResult]);

  const bandCount = Number.parseInt(forward.bandCount, 10);
  const digitSelect = (key: "d1" | "d2" | "d3", id: string, label: string) => (
    <div key={key}>
      <ToolLabel htmlFor={id}>{label}</ToolLabel>
      <select
        className="tool-select"
        id={id}
        onChange={(event) => setForward((current) => ({ ...current, [key]: event.target.value }))}
        value={forward[key]}
      >
        {digitOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  );

  return (
    <>
      <div className="tool-workspace-grid">
        <div className="tool-panel">
          <ToolLabel>正向：色环 → 阻值</ToolLabel>
          <ToolLabel htmlFor="res-bands">环数</ToolLabel>
          <select
            className="tool-select"
            id="res-bands"
            onChange={(event) => setForward((current) => ({ ...current, bandCount: event.target.value }))}
            value={forward.bandCount}
          >
            {resistorBandCountOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          {digitSelect("d1", "res-b1", "第 1 位数字")}
          {digitSelect("d2", "res-b2", "第 2 位数字")}
          {bandCount >= 5 && digitSelect("d3", "res-b3", "第 3 位数字")}
          <ToolLabel htmlFor="res-mult">倍率</ToolLabel>
          <select
            className="tool-select"
            id="res-mult"
            onChange={(event) => setForward((current) => ({ ...current, multExp: event.target.value }))}
            value={forward.multExp}
          >
            {multOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <ToolLabel htmlFor="res-tol">公差</ToolLabel>
          <select
            className="tool-select"
            id="res-tol"
            onChange={(event) => setForward((current) => ({ ...current, tol: event.target.value }))}
            value={forward.tol}
          >
            {toleranceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          {bandCount === 6 && (
            <>
              <ToolLabel htmlFor="res-tc">温度系数（第 6 环）</ToolLabel>
              <select
                className="tool-select"
                id="res-tc"
                onChange={(event) => setForward((current) => ({ ...current, tc: event.target.value }))}
                value={forward.tc}
              >
                {tcOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </>
          )}
          <p>4 / 5 / 6 环双向换算：选色环得到阻值、公差与温度系数，输入即时计算。</p>
        </div>
        <div className="tool-panel">
          <ToolLabel>阻值结果</ToolLabel>
          {forwardResult.rows.length ? (
            <div className="match-list">
              {forwardResult.rows.map((row) => (
                <div className="match-item" key={row.label}>
                  <strong>{row.label}</strong>
                  <span> · {row.value}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="result-box muted">选择色环后，结果会显示在这里。</div>
          )}
          <BandStrip bands={forwardResult.bands} />
          {forwardResult.notes.map((note) => note.warn
            ? <ToolError key={note.text}>{note.text}</ToolError>
            : <p key={note.text}>{note.text}</p>)}
          <div className="tool-actions"><CopyButton text={forwardCopy} /></div>
        </div>
      </div>
      <div className="tool-workspace-grid" style={{ marginTop: 16 }}>
        <div className="tool-panel">
          <ToolLabel>反向：阻值 → 色环</ToolLabel>
          <ToolLabel htmlFor="rev-val">阻值（Ω）</ToolLabel>
          <input
            className="tool-input"
            id="rev-val"
            inputMode="decimal"
            onChange={(event) => setRevValue(event.target.value)}
            placeholder="如 4k7"
            value={revValue}
          />
          <ToolLabel htmlFor="rev-bands">环数</ToolLabel>
          <select
            className="tool-select"
            id="rev-bands"
            onChange={(event) => setRevBands(event.target.value)}
            value={revBands}
          >
            <option value="4">4 环</option>
            <option value="5">5 环</option>
          </select>
          <ToolLabel htmlFor="rev-tol">公差</ToolLabel>
          <select
            className="tool-select"
            id="rev-tol"
            onChange={(event) => setRevTol(event.target.value)}
            value={revTol}
          >
            {toleranceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <p>支持 4k7、0R1、2M2 等工程写法；5 环无法表示时自动按 4 环给出，超出范围时给出提示。</p>
        </div>
        <div className="tool-panel">
          <ToolLabel>色环序列</ToolLabel>
          {reverseResult.chips.length ? (
            <div style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 8 }}>
              {reverseResult.chips.map((chip, index) => <BandChip color={chip.color} key={index} text={chip.text} />)}
            </div>
          ) : (
            <div className="result-box muted">输入有效阻值后，色环序列会显示在这里。</div>
          )}
          {reverseResult.note && <p>{reverseResult.note}</p>}
        </div>
      </div>
    </>
  );
}

// ---------- E 系列 ----------

const eseriesOptions: readonly { value: string; label: string }[] = [
  { value: "6", label: "E6 ±20%" },
  { value: "12", label: "E12 ±10%" },
  { value: "24", label: "E24 ±5%" },
  { value: "48", label: "E48 ±2%" },
  { value: "96", label: "E96 ±1%" },
  { value: "192", label: "E192 ±0.5%" },
];

function ESeriesTool() {
  const [value, setValue] = useState("4.7k");
  const [series, setSeries] = useState("24");
  const result = useMemo(() => solveEseries(value, Number.parseInt(series, 10)), [value, series]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    const tableLines = (pairs: typeof result.seriesPairs, op: string) => pairs.map((pair, index) =>
      `#${index + 1} Ra=${formatSI(pair.a, "Ω")} Rb=${formatSI(pair.b, "Ω")} ${op}=${formatSI(pair.v, "Ω", 5)} 误差=${formatPercent(pair.error)}`);
    lines.push("串联逼近（两只 E24）", ...tableLines(result.seriesPairs, "合成值"));
    lines.push("并联逼近（两只 E24）", ...tableLines(result.parallelPairs, "合成值"));
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="es-val">目标阻值（Ω）</ToolLabel>
        <input
          className="tool-input"
          id="es-val"
          inputMode="decimal"
          onChange={(event) => setValue(event.target.value)}
          placeholder="如 4k7"
          value={value}
        />
        <ToolLabel htmlFor="es-sel">系列</ToolLabel>
        <select
          className="tool-select"
          id="es-sel"
          onChange={(event) => setSeries(event.target.value)}
          value={series}
        >
          {eseriesOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <p>值 = 10^(k/n)，在 E6–E192 中查找最近标准阻值与上下相邻值，并给出两只 E24 电阻串/并联逼近方案（10 Ω–1 M Ω）。支持 4k7 等工程写法。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>查询结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入目标阻值后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        {result.seriesPairs.length > 0 && (
          <>
            <ToolLabel>串联逼近（两只 E24）</ToolLabel>
            <div className="resource-table-wrap">
              <table className="resource-table">
                <thead>
                  <tr><th>方案</th><th>Ra</th><th>Rb</th><th>合成值</th><th>误差</th></tr>
                </thead>
                <tbody>
                  {result.seriesPairs.map((pair, index) => (
                    <tr key={`${pair.a}-${pair.b}`}>
                      <td>#{index + 1}</td>
                      <td>{formatSI(pair.a, "Ω")}</td>
                      <td>{formatSI(pair.b, "Ω")}</td>
                      <td>{formatSI(pair.v, "Ω", 5)}</td>
                      <td>{formatPercent(pair.error)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ToolLabel>并联逼近（两只 E24）</ToolLabel>
            <div className="resource-table-wrap">
              <table className="resource-table">
                <thead>
                  <tr><th>方案</th><th>Ra</th><th>Rb</th><th>合成值</th><th>误差</th></tr>
                </thead>
                <tbody>
                  {result.parallelPairs.map((pair, index) => (
                    <tr key={`${pair.a}-${pair.b}`}>
                      <td>#{index + 1}</td>
                      <td>{formatSI(pair.a, "Ω")}</td>
                      <td>{formatSI(pair.b, "Ω")}</td>
                      <td>{formatSI(pair.v, "Ω", 5)}</td>
                      <td>{formatPercent(pair.error)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- 电容/电感储能 ----------

function EnergyStorageTool() {
  const [values, setValues] = useState<EnergyInputs>({ c: "100u", v: "5", l: "1m", i: "1" });
  const result = useMemo(() => solveEnergy(values), [values]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  const fields: { key: keyof EnergyInputs; id: string; label: string; placeholder: string }[] = [
    { key: "c", id: "en-c", label: "电容 C（F）", placeholder: "如 100u" },
    { key: "v", id: "en-v", label: "电容电压 V（V）", placeholder: "如 5 / 3V3" },
    { key: "l", id: "en-l", label: "电感 L（H）", placeholder: "如 1m" },
    { key: "i", id: "en-i", label: "电感电流 I（A）", placeholder: "如 1 / 500m" },
  ];
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <div className="field-grid">
          {fields.map((field) => (
            <div key={field.key}>
              <ToolLabel htmlFor={field.id}>{field.label}</ToolLabel>
              <input
                className="tool-input"
                id={field.id}
                inputMode="decimal"
                onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                placeholder={field.placeholder}
                value={values[field.key]}
              />
            </div>
          ))}
        </div>
        <p>E = ½CV² · Q = CV · E = ½LI²。电容与电感两组独立计算，可只填其中一组（适合估算掉电保持、浪涌与续流能量）。支持 100u、4k7、10m 等工程写法，输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入 C 与 V，或 L 与 I 后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- RC 电路 ----------

function RcTimeConstantTool() {
  const [values, setValues] = useState<RcInputs>({ r: "10k", c: "100n" });
  const result = useMemo(() => solveRc(values), [values]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    if (result.rows.length) {
      lines.push(`充电 1τ–5τ：${RC_TAU_TABLE.charge.join(" / ")}`);
      lines.push(`放电 1τ–5τ：${RC_TAU_TABLE.discharge.join(" / ")}`);
    }
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="rc-r">电阻 R（Ω）</ToolLabel>
        <input
          className="tool-input"
          id="rc-r"
          inputMode="decimal"
          onChange={(event) => setValues((current) => ({ ...current, r: event.target.value }))}
          placeholder="如 10k"
          value={values.r}
        />
        <ToolLabel htmlFor="rc-c">电容 C（F）</ToolLabel>
        <input
          className="tool-input"
          id="rc-c"
          inputMode="decimal"
          onChange={(event) => setValues((current) => ({ ...current, c: event.target.value }))}
          placeholder="如 100n"
          value={values.c}
        />
        <p>τ = RC · fc = 1/(2πRC)。充到 90% / 放到 10% 所需时间为 τ·ln10；常用于定时与滤波设计。支持 10k、100n 等工程写法，输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入 R 与 C 后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <ToolLabel>1τ–5τ 充放电节点</ToolLabel>
        <div className="resource-table-wrap">
          <table className="resource-table">
            <thead>
              <tr><th>t</th>{RC_TAU_TABLE.charge.map((_, index) => <th key={index}>{index + 1}τ</th>)}</tr>
            </thead>
            <tbody>
              <tr>
                <td>充电至</td>
                {RC_TAU_TABLE.charge.map((cell, index) => <td key={index}>{cell}</td>)}
              </tr>
              <tr>
                <td>放电至</td>
                {RC_TAU_TABLE.discharge.map((cell, index) => <td key={index}>{cell}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- 阻抗/谐振 ----------

function ReactanceResonanceTool() {
  const [values, setValues] = useState<ReactanceInputs>({ f: "1k", c: "100n", l: "10m", r: "100" });
  const result = useMemo(() => solveReactance(values), [values]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  const fields: { key: keyof ReactanceInputs; id: string; label: string; placeholder: string }[] = [
    { key: "f", id: "rx-f", label: "频率 f（Hz）", placeholder: "如 1k" },
    { key: "c", id: "rx-c", label: "电容 C（F）", placeholder: "如 100n（可留空）" },
    { key: "l", id: "rx-l", label: "电感 L（H）", placeholder: "如 10m（可留空）" },
    { key: "r", id: "rx-r", label: "串联电阻 R（Ω）", placeholder: "如 100（可留空）" },
  ];
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <div className="field-grid">
          {fields.map((field) => (
            <div key={field.key}>
              <ToolLabel htmlFor={field.id}>{field.label}</ToolLabel>
              <input
                className="tool-input"
                id={field.id}
                inputMode="decimal"
                onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                placeholder={field.placeholder}
                value={values[field.key]}
              />
            </div>
          ))}
        </div>
        <p>Xc = 1/(2πfC) · XL = 2πfL。C / L / R 均可留空按语义计算：C 与 L 同时给出时输出谐振频率与总阻抗，R 给出时输出阻抗角与品质因数。支持 1k、100n、10m 等工程写法，输入即时计算。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入频率与 C / L 后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- 555 定时器 ----------

const timer555ModeOptions: readonly { value: Timer555Mode; label: string }[] = [
  { value: "astable", label: "无稳态（方波振荡）" },
  { value: "mono", label: "单稳态（定长脉冲）" },
];

function Timer555Tool() {
  const [mode, setMode] = useState<Timer555Mode>("astable");
  const [values, setValues] = useState<Timer555Inputs>({ c: "1u", r1: "4.7k", r2: "47k", rm: "10k" });
  const result = useMemo(() => solveTimer555(mode, values), [mode, values]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="t555-mode">模式</ToolLabel>
        <select
          className="tool-select"
          id="t555-mode"
          onChange={(event) => setMode(event.target.value as Timer555Mode)}
          value={mode}
        >
          {timer555ModeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ToolLabel htmlFor="t555-c">定时电容 C（F）</ToolLabel>
        <input
          className="tool-input"
          id="t555-c"
          inputMode="decimal"
          onChange={(event) => setValues((current) => ({ ...current, c: event.target.value }))}
          placeholder="如 1u"
          value={values.c}
        />
        {mode === "astable" ? (
          <>
            <ToolLabel htmlFor="t555-r1">R1（Ω）</ToolLabel>
            <input
              className="tool-input"
              id="t555-r1"
              inputMode="decimal"
              onChange={(event) => setValues((current) => ({ ...current, r1: event.target.value }))}
              placeholder="如 4.7k"
              value={values.r1}
            />
            <ToolLabel htmlFor="t555-r2">R2（Ω）</ToolLabel>
            <input
              className="tool-input"
              id="t555-r2"
              inputMode="decimal"
              onChange={(event) => setValues((current) => ({ ...current, r2: event.target.value }))}
              placeholder="如 47k"
              value={values.r2}
            />
          </>
        ) : (
          <>
            <ToolLabel htmlFor="t555-rm">R（Ω）</ToolLabel>
            <input
              className="tool-input"
              id="t555-rm"
              inputMode="decimal"
              onChange={(event) => setValues((current) => ({ ...current, rm: event.target.value }))}
              placeholder="如 10k"
              value={values.rm}
            />
          </>
        )}
        <p>f = 1.44/((R1+2R2)C) · t_H = 0.693(R1+R2)C · t_L = 0.693·R2·C · 单稳 t = 1.1RC。标准接法占空比恒 &gt; 50%，低于 50% 时会给出二极管旁路提示。支持 1u、4.7k 等工程写法，输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">按所选模式输入参数后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- PCB 走线宽度 ----------

const pcbOzOptions: readonly { value: string; label: string }[] = [
  { value: "0.5", label: "0.5 oz（17.4 µm）" },
  { value: "1", label: "1 oz（34.8 µm）" },
  { value: "2", label: "2 oz（69.6 µm）" },
  { value: "3", label: "3 oz（104 µm）" },
];

const pcbLayerOptions: readonly { value: string; label: string }[] = [
  { value: "ext", label: "外层（表层）" },
  { value: "int", label: "内层" },
];

function PcbTraceWidthTool() {
  const [values, setValues] = useState<PcbTraceInputs>({ i: "1", dt: "10", oz: "1", layer: "ext", len: "50" });
  const result = useMemo(() => solvePcbTrace(values), [values]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="pcb-i">电流 I（A）</ToolLabel>
        <input
          className="tool-input"
          id="pcb-i"
          inputMode="decimal"
          onChange={(event) => setValues((current) => ({ ...current, i: event.target.value }))}
          placeholder="如 1 / 500m"
          value={values.i}
        />
        <ToolLabel htmlFor="pcb-dt">允许温升 ΔT（°C）</ToolLabel>
        <input
          className="tool-input"
          id="pcb-dt"
          inputMode="decimal"
          onChange={(event) => setValues((current) => ({ ...current, dt: event.target.value }))}
          placeholder="如 10"
          value={values.dt}
        />
        <ToolLabel htmlFor="pcb-oz">铜厚</ToolLabel>
        <select
          className="tool-select"
          id="pcb-oz"
          onChange={(event) => setValues((current) => ({ ...current, oz: event.target.value }))}
          value={values.oz}
        >
          {pcbOzOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ToolLabel htmlFor="pcb-layer">所在层</ToolLabel>
        <select
          className="tool-select"
          id="pcb-layer"
          onChange={(event) => setValues((current) => ({ ...current, layer: event.target.value }))}
          value={values.layer}
        >
          {pcbLayerOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ToolLabel htmlFor="pcb-len">走线长度（mm，可选）</ToolLabel>
        <input
          className="tool-input"
          id="pcb-len"
          inputMode="decimal"
          onChange={(event) => setValues((current) => ({ ...current, len: event.target.value }))}
          placeholder="如 50（留空不计算电阻）"
          value={values.len}
        />
        <p>IPC-2221：I = k·ΔT^0.44·A^0.725（外层 k=0.048，内层 k=0.024），由电流、温升与铜厚求最小走线宽度；填写长度后附 20°C 铜阻、压降与功耗。计算线宽低于 6 mil 时提示确认板厂能力。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入电流与允许温升后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- AWG 线规 ----------

function AwgWireGaugeTool() {
  const [n, setN] = useState("20");
  const result: AwgResult = useMemo(() => solveAwg(n), [n]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="awg-n">AWG 编号（−3 ~ 40，00 = −1）</ToolLabel>
        <input
          className="tool-input"
          id="awg-n"
          max={40}
          min={-3}
          onChange={(event) => setN(event.target.value)}
          step={1}
          type="number"
          value={n}
        />
        <p>d = 0.127·92^((36−n)/39) mm。输出线径（mm/in）、截面积、20°C 铜阻与铜重；编号 −1 ~ −3 对应 00/000/0000（2/0、3/0、4/0）。载流量为经验值，请按场景降额。输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>换算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入 −3 ~ 40 的 AWG 编号后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- 大整数运算 ----------

const bigintOpOptions: readonly { value: BigintOp; label: string }[] = [
  { value: "add", label: "A + B" },
  { value: "sub", label: "A − B" },
  { value: "mul", label: "A × B" },
  { value: "div", label: "A ÷ B（整除）" },
  { value: "mod", label: "A mod B" },
  { value: "pow", label: "A ^ B（幂）" },
];

function BigintCalcTool() {
  const [a, setA] = useState("123456789");
  const [op, setOp] = useState<BigintOp>("mul");
  const [b, setB] = useState("987654321");
  const result = useMemo(() => solveBigint(a, op, b), [a, op, b]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="bi-a">操作数 A</ToolLabel>
        <input
          className="tool-input"
          id="bi-a"
          onChange={(event) => setA(event.target.value)}
          placeholder="如 123456789 / 0xFF"
          value={a}
        />
        <ToolLabel htmlFor="bi-op">运算</ToolLabel>
        <select
          className="tool-select"
          id="bi-op"
          onChange={(event) => setOp(event.target.value as BigintOp)}
          value={op}
        >
          {bigintOpOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ToolLabel htmlFor="bi-b">操作数 B</ToolLabel>
        <input
          className="tool-input"
          id="bi-b"
          onChange={(event) => setB(event.target.value)}
          placeholder="如 987654321 / -0x10"
          value={b}
        />
        <p>任意精度 BigInt 运算：支持十进制与 0x / 0b / 0o 前缀、空白与下划线分隔、正负号；除法为整除、取模同号。除(模)数为 0、幂指数 &gt; 4096 或为负、结果超 20000 位时会各自给出提示。输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入两个操作数后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- 位运算 ----------

const bitBaseOptions: readonly { value: string; label: string }[] = [
  { value: "16", label: "16" },
  { value: "10", label: "10" },
  { value: "2", label: "2" },
  { value: "8", label: "8" },
];

const bitWidthOptions: readonly { value: string; label: string }[] = [
  { value: "8", label: "8 位" },
  { value: "16", label: "16 位" },
  { value: "32", label: "32 位" },
  { value: "64", label: "64 位" },
];

function BitwiseOpsTool() {
  const [a, setA] = useState("0xF0");
  const [aBase, setABase] = useState("16");
  const [b, setB] = useState("0x3C");
  const [bBase, setBBase] = useState("16");
  const [width, setWidth] = useState("8");
  const [shift, setShift] = useState("2");
  const inputs: BitopsInputs = useMemo(() => ({
    a,
    aBase: Number.parseInt(aBase, 10),
    b,
    bBase: Number.parseInt(bBase, 10),
    width: Number.parseInt(width, 10),
    shift,
  }), [a, aBase, b, bBase, width, shift]);
  const result = useMemo(() => solveBitops(inputs), [inputs]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="bit-a">操作数 A</ToolLabel>
        <input
          className="tool-input"
          id="bit-a"
          onChange={(event) => setA(event.target.value)}
          value={a}
        />
        <ToolLabel htmlFor="bit-abase">A 进制</ToolLabel>
        <select
          className="tool-select"
          id="bit-abase"
          onChange={(event) => setABase(event.target.value)}
          value={aBase}
        >
          {bitBaseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ToolLabel htmlFor="bit-b">操作数 B</ToolLabel>
        <input
          className="tool-input"
          id="bit-b"
          onChange={(event) => setB(event.target.value)}
          value={b}
        />
        <ToolLabel htmlFor="bit-bbase">B 进制</ToolLabel>
        <select
          className="tool-select"
          id="bit-bbase"
          onChange={(event) => setBBase(event.target.value)}
          value={bBase}
        >
          {bitBaseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ToolLabel htmlFor="bit-width">位宽</ToolLabel>
        <select
          className="tool-select"
          id="bit-width"
          onChange={(event) => setWidth(event.target.value)}
          value={width}
        >
          {bitWidthOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ToolLabel htmlFor="bit-shift">移位量 n（0–128）</ToolLabel>
        <input
          className="tool-input"
          id="bit-shift"
          max={128}
          min={0}
          onChange={(event) => setShift(event.target.value)}
          step={1}
          type="number"
          value={shift}
        />
        <p>AND / OR / XOR / NOT / 左移 / 算术右移 / 逻辑右移；操作数按所选进制解析并按位宽掩码截断（负数回绕为补码位型），每行给出十六进制、补码十进制与 4 位分组二进制。输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>计算结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入操作数后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- IEEE 754 分解 ----------

function Ieee754InspectTool() {
  const [num, setNum] = useState("3.14");
  const [hex32, setHex32] = useState("");
  const [hex64, setHex64] = useState("");
  const result = useMemo(() => solveFloat754({ num, hex32, hex64 }), [num, hex32, hex64]);
  const copyText = useMemo(() => {
    const lines = result.rows.map((row) => `${row.label}：${row.value}`);
    for (const note of result.notes) lines.push(note.text);
    return lines.join("\n");
  }, [result]);
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="f754-num">十进制数值</ToolLabel>
        <input
          className="tool-input"
          id="f754-num"
          inputMode="decimal"
          onChange={(event) => setNum(event.target.value)}
          placeholder="如 3.14 / -0.5 / nan"
          value={num}
        />
        <ToolLabel htmlFor="f754-hex32">float32 HEX</ToolLabel>
        <input
          className="tool-input"
          id="f754-hex32"
          onChange={(event) => setHex32(event.target.value)}
          placeholder="如 4048F5C3"
          value={hex32}
        />
        <ToolLabel htmlFor="f754-hex64">float64 HEX</ToolLabel>
        <input
          className="tool-input"
          id="f754-hex64"
          onChange={(event) => setHex64(event.target.value)}
          placeholder="如 40091EB851EB851F"
          value={hex64}
        />
        <p>十进制数值与 HEX 三侧任填：数值侧输出 float32 / float64 位型、float32 实际表示值（揭示舍入误差）、符号/指数/尾数拆解与分类（规格化 / 非规格化 / 零 / 无穷 / NaN）、float32 小端内存字节；HEX 侧反向注入位型得回浮点值。输入即时计算，全部在浏览器内完成。</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>分解结果</ToolLabel>
        {result.rows.length ? (
          <div className="match-list">
            {result.rows.map((row) => (
              <div className="match-item" key={row.label}>
                <strong>{row.label}</strong>
                <span> · {row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="result-box muted">输入十进制数值或 HEX（任一侧即可）后，结果会显示在这里。</div>
        )}
        {result.notes.map((note) => note.warn
          ? <ToolError key={note.text}>{note.text}</ToolError>
          : <p key={note.text}>{note.text}</p>)}
        <div className="tool-actions"><CopyButton text={copyText} /></div>
      </div>
    </div>
  );
}

// ---------- HTML 实体转义/还原 ----------

const entityModeOptions: readonly { value: string; label: string }[] = [
  { value: "enc", label: "转义" },
  { value: "dec", label: "反转义" },
];

function HtmlEntitiesTool() {
  const [mode, setMode] = useState("enc");
  const [input, setInput] = useState('a < b && c > d "quoted"');
  const output = useMemo(
    () => (mode === "enc" ? escapeHtmlEntities(input) : unescapeHtmlEntities(input)),
    [mode, input],
  );
  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <ToolLabel htmlFor="ent-mode">方向</ToolLabel>
        <select
          className="tool-select"
          id="ent-mode"
          onChange={(event) => setMode(event.target.value)}
          value={mode}
        >
          {entityModeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ToolLabel htmlFor="ent-in">输入</ToolLabel>
        <textarea
          className="tool-textarea"
          id="ent-in"
          onChange={(event) => setInput(event.target.value)}
          rows={6}
          value={input}
        />
        <p>{"双向转义常用 HTML 实体。转义仅处理 & < > \" ' 五个字符（单引号用数字实体 &#39;）；反转义同时支持命名、十进制（&#39;）与十六进制（&#x27;）形式；&amp; 最后替换，因此 &amp;lt; 保持字面 &lt; 不会被二次解码；越界或代理区码点原样保留。输入即时转换，全部在浏览器内完成。"}</p>
      </div>
      <div className="tool-panel">
        <ToolLabel>输出</ToolLabel>
        <pre className={`result-box ${output ? "" : "muted"}`}>{output || "转换结果会显示在这里。"}</pre>
        <div className="match-item">
          <strong>{mode === "enc" ? "转义规则" : "解码规则"}</strong>
          <span> · {mode === "enc" ? "& < > \" ' → 实体" : "命名 + 数字/十六进制实体"}</span>
        </div>
        <div className="tool-actions"><CopyButton text={output} /></div>
      </div>
    </div>
  );
}

// ---------- HTTP 状态码 ----------

function HttpStatusCodesTool() {
  const [query, setQuery] = useState("");
  const list = useMemo(() => filterHttpCodes(query), [query]);
  return (
    <div className="tool-panel">
      <ToolLabel htmlFor="http-filter">筛选（状态码 / 短语 / 说明）</ToolLabel>
      <input
        className="tool-input"
        id="http-filter"
        onChange={(event) => setQuery(event.target.value)}
        placeholder="如 404 / redirect / 重定向"
        value={query}
      />
      <p>当前显示 {list.length} / {HTTP_CODES.length} 条。覆盖 1xx–5xx 常用状态码，支持按状态码数字、英文短语或中文说明筛选（大小写不敏感）。</p>
      {list.length ? (
        <div className="resource-table-wrap">
          <table className="resource-table">
            <thead>
              <tr><th>状态码</th><th>短语</th><th>说明</th></tr>
            </thead>
            <tbody>
              {list.map(([code, phrase, description]) => (
                <tr key={code}>
                  <td>{code}</td>
                  <td>{phrase}</td>
                  <td style={{ whiteSpace: "normal" }}>{description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="result-box muted">没有匹配的状态码。试试 404、redirect 或 重定向。</div>
      )}
    </div>
  );
}

// ---------- 公式速查（内容型参考页） ----------

function FormulaCell({ segments }: { segments: readonly FormulaSegment[] }) {
  return (
    <td style={{ whiteSpace: "normal" }}>
      {segments.map((segment, index) => segment.code
        ? (
          <code
            key={`${index}:${segment.text}`}
            style={{
              background: "var(--surface-subtle)",
              border: "1px solid var(--line)",
              borderRadius: 4,
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: 12,
              padding: "1px 5px",
            }}
          >
            {segment.text}
          </code>
        )
        : <span key={`${index}:${segment.text}`}>{segment.text}</span>)}
    </td>
  );
}

function EeFormulasTool() {
  return (
    <div className="tool-panel">
      <p>最常用的公式、常数与速查表，离开计算器也能用。内容型参考页：无需输入、无计算状态，正式设计请以器件数据手册与相关标准为准。</p>
      <div className="resource-table-wrap">
        <table className="resource-table">
          <thead>
            <tr><th>主题</th><th>公式 / 数据</th></tr>
          </thead>
          <tbody>
            {EE_FORMULA_ROWS.map((row) => (
              <tr key={row.topic}>
                <td>{row.topic}</td>
                <FormulaCell segments={row.segments} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {EE_FORMULA_NOTES.map((segments, index) => (
        <p key={index}>
          {segments.map((segment, segmentIndex) => segment.code
            ? (
              <code
                key={`${segmentIndex}:${segment.text}`}
                style={{
                  background: "var(--surface-subtle)",
                  border: "1px solid var(--line)",
                  borderRadius: 4,
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  fontSize: 12,
                  padding: "1px 5px",
                }}
              >
                {segment.text}
              </code>
            )
            : <span key={`${segmentIndex}:${segment.text}`}>{segment.text}</span>)}
        </p>
      ))}
    </div>
  );
}
