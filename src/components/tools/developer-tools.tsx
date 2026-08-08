"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Plus, Trash } from "@phosphor-icons/react";
import type { ToolExecutorId } from "@/data/types";
import { timestampToIso } from "@/lib/tool-utils";
import { CopyButton, ToolError, ToolLabel } from "./shared";

export function DeveloperTools({ executor }: { executor: Extract<ToolExecutorId, "uuid-generator" | "timestamp-converter" | "regex-tester"> }) {
  if (executor === "uuid-generator") return <UuidGenerator />;
  if (executor === "timestamp-converter") return <TimestampConverter />;
  return <RegexTester />;
}

function makeUuid(): string {
  const runtimeCrypto = globalThis.crypto;
  if (runtimeCrypto?.randomUUID) return runtimeCrypto.randomUUID();
  if (runtimeCrypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    runtimeCrypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  throw new Error("当前浏览器没有可用的随机数能力。 ");
}

function UuidGenerator() {
  const [quantity, setQuantity] = useState(5);
  const [uuids, setUuids] = useState<string[]>([]);
  const [error, setError] = useState("");
  const generate = () => {
    try {
      setUuids(Array.from({ length: Math.min(20, Math.max(1, quantity)) }, makeUuid));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "UUID 生成失败，请重试。 ");
    }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="uuid-quantity">生成数量</ToolLabel><input className="tool-input" id="uuid-quantity" max={20} min={1} onChange={(event) => setQuantity(Number(event.target.value))} type="number" value={quantity} /><div className="tool-actions"><button className="primary-button" onClick={generate} type="button"><Plus size={16} /> 生成 UUID</button></div>{error && <ToolError>{error}</ToolError>}<p>每次生成最多 20 个 UUID v4，随机性来自当前浏览器。</p></div><div className="tool-panel"><ToolLabel>生成结果</ToolLabel><div className="match-list">{uuids.length ? uuids.map((uuid) => <code className="match-item" key={uuid}>{uuid}</code>) : <div className="result-box muted">点击“生成 UUID”开始。</div>}</div><div className="tool-actions"><CopyButton text={uuids.join("\n")} /></div></div></div>;
}

function TimestampConverter() {
  const [timestamp, setTimestamp] = useState(0);
  const [unit, setUnit] = useState<"seconds" | "milliseconds">("seconds");
  const [dateValue, setDateValue] = useState("2026-08-09T12:00");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const timestampRun = () => {
    try { setResult(timestampToIso(timestamp, unit)); setError(""); } catch (cause) { setError(cause instanceof Error ? cause.message : "时间戳无效。 "); }
  };
  const dateRun = () => {
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) { setError("日期时间无效，请重新选择。 "); return; }
    setResult(unit === "seconds" ? String(Math.floor(date.getTime() / 1000)) : String(date.getTime()));
    setError("");
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><h3>时间戳 → 日期</h3><div className="field-grid"><div><ToolLabel htmlFor="timestamp-value">时间戳</ToolLabel><input className="tool-input" id="timestamp-value" onChange={(event) => setTimestamp(Number(event.target.value))} type="number" value={timestamp} /></div><div><ToolLabel htmlFor="timestamp-unit">单位</ToolLabel><select className="tool-select" id="timestamp-unit" onChange={(event) => setUnit(event.target.value as "seconds" | "milliseconds")} value={unit}><option value="seconds">秒（10 位）</option><option value="milliseconds">毫秒（13 位）</option></select></div></div><div className="tool-actions"><button className="primary-button" onClick={timestampRun} type="button">转换 <ArrowRight size={15} /></button></div></div><div className="tool-panel"><h3>日期 → 时间戳</h3><ToolLabel htmlFor="timestamp-date">日期时间</ToolLabel><input className="tool-input" id="timestamp-date" onChange={(event) => setDateValue(event.target.value)} type="datetime-local" value={dateValue} /><div className="tool-actions"><button className="secondary-button" onClick={dateRun} type="button">转换为时间戳</button></div></div><div className="tool-panel"><ToolLabel>转换结果</ToolLabel><pre className={`result-box ${result ? "" : "muted"}`}>{result || "转换结果会显示在这里。"}</pre>{error && <ToolError>{error}</ToolError>}<div className="tool-actions"><CopyButton text={result} /></div></div></div>;
}

function RegexTester() {
  const [pattern, setPattern] = useState("工具(箱|包)");
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState("欢迎使用工具箱。这个工具包只在浏览器中运行。");
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<string[]>([]);
  const test = () => {
    try {
      const normalizedFlags = flags.includes("g") ? flags : `${flags}g`;
      const regex = new RegExp(pattern, normalizedFlags);
      const nextMatches = Array.from(text.matchAll(regex), (match) => match[0]);
      setMatches(nextMatches);
      setError("");
    } catch (cause) {
      setMatches([]);
      setError(cause instanceof Error ? `正则表达式无效：${cause.message}` : "正则表达式无效。 ");
    }
  };
  const resultText = useMemo(() => matches.join("\n"), [matches]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><div><ToolLabel htmlFor="regex-pattern">表达式</ToolLabel><input className="tool-input" id="regex-pattern" onChange={(event) => setPattern(event.target.value)} value={pattern} /></div><div><ToolLabel htmlFor="regex-flags">Flags</ToolLabel><input className="tool-input" id="regex-flags" onChange={(event) => setFlags(event.target.value)} value={flags} /></div></div><ToolLabel htmlFor="regex-text">测试文本</ToolLabel><textarea className="tool-textarea" id="regex-text" onChange={(event) => setText(event.target.value)} value={text} /><div className="tool-actions"><button className="primary-button" onClick={test} type="button">测试匹配</button><button className="secondary-button" onClick={() => { setPattern(""); setText(""); setMatches([]); setError(""); }} type="button"><Trash size={15} /> 清空</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>匹配结果（{matches.length}）</ToolLabel>{matches.length ? <div className="match-list">{matches.map((match, index) => <div className="match-item" key={`${match}-${index}`}>{match}</div>)}</div> : <div className="result-box muted">输入表达式和测试文本后点击“测试匹配”。</div>}<div className="tool-actions"><CopyButton text={resultText} /></div></div></div>;
}
