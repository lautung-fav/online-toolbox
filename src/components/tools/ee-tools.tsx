"use client";

import { useMemo, useState } from "react";
import {
  formatPercent,
  formatSI,
  solveDivider,
  solveOhm,
  type DividerInputs,
  type DividerMode,
  type OhmInputs,
} from "@/lib/ee-utils";
import { CopyButton, ToolError, ToolLabel } from "./shared";

export const EE_TOOL_IDS = ["ohms-law", "voltage-divider"] as const;

export function EETools({ toolId }: { toolId: string }) {
  if (toolId === "ohms-law") return <OhmsLawTool />;
  if (toolId === "voltage-divider") return <VoltageDividerTool />;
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
