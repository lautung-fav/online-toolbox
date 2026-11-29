"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Calculator, CalendarBlank } from "@phosphor-icons/react";
import { addDays, bmiLabel, calculateBmi, differenceInDays } from "@/lib/tool-utils";
import { ToolError, ToolLabel } from "./shared";

export function LifeTools({ toolId }: { toolId: string }) {
  if (toolId === "bmi") return <BmiCalculator />;
  return <DateCalculator />;
}

function BmiCalculator() {
  const [weight, setWeight] = useState(68);
  const [height, setHeight] = useState(175);
  const [error, setError] = useState("");
  const bmi = height > 0 ? calculateBmi(weight, height) : 0;
  const valid = weight > 0 && height > 0;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><div><ToolLabel htmlFor="bmi-weight">体重（kg）</ToolLabel><input className="tool-input" id="bmi-weight" min={1} onChange={(event) => setWeight(Number(event.target.value))} type="number" value={weight} /></div><div><ToolLabel htmlFor="bmi-height">身高（cm）</ToolLabel><input className="tool-input" id="bmi-height" min={1} onChange={(event) => setHeight(Number(event.target.value))} type="number" value={height} /></div></div><div className="tool-actions"><button className="primary-button" onClick={() => setError(valid ? "" : "请输入大于 0 的身高和体重。 ")} type="button"><Calculator size={16} /> 计算 BMI</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>BMI 结果</ToolLabel>{valid ? <div className="result-box"><strong style={{ fontSize: 30 }}>{bmi.toFixed(1)}</strong><br />参考范围：<strong>{bmiLabel(bmi)}</strong></div> : <div className="result-box muted">请输入有效的身高和体重。</div>}<p>成人 BMI 分类仅供健康参考，不替代专业诊断。</p></div></div>;
}

function DateCalculator() {
  const [start, setStart] = useState("2026-08-01");
  const [end, setEnd] = useState("2026-08-09");
  const [days, setDays] = useState(8);
  const [error, setError] = useState("");
  const difference = differenceInDays(start, end);
  const addResult = useMemo(() => addDays(start, days), [days, start]);
  const valid = Number.isFinite(difference);
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><div><ToolLabel htmlFor="date-start">开始日期</ToolLabel><input className="tool-input" id="date-start" onChange={(event) => setStart(event.target.value)} type="date" value={start} /></div><div><ToolLabel htmlFor="date-end">结束日期</ToolLabel><input className="tool-input" id="date-end" onChange={(event) => setEnd(event.target.value)} type="date" value={end} /></div></div><div className="tool-actions"><button className="primary-button" onClick={() => setError(valid ? "" : "请选择两个日期。 ")} type="button"><CalendarBlank size={16} /> 计算日期差</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>相差天数</ToolLabel><div className="result-box"><strong style={{ fontSize: 30 }}>{difference}</strong> 天</div><div className="field-grid" style={{ marginTop: 16 }}><div><ToolLabel htmlFor="date-add-days">从开始日期加</ToolLabel><input className="tool-input" id="date-add-days" onChange={(event) => setDays(Number(event.target.value))} type="number" value={days} /></div><div><ToolLabel>得到日期</ToolLabel><div className="tool-input" style={{ display: "flex", alignItems: "center" }}>{addResult || "-"} <ArrowRight size={14} /></div></div></div></div></div>;
}
