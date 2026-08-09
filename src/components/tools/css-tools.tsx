"use client";

import { useMemo, useState } from "react";
import { CopyButton, ToolLabel } from "./shared";

type CssToolId = "css-gradient" | "css-shadow" | "css-bezier" | "css-radius" | "css-clip-path" | "css-flexbox";

export function CssTools({ toolId }: { toolId: CssToolId }) {
  if (toolId === "css-gradient") return <GradientTool />;
  if (toolId === "css-shadow") return <ShadowTool />;
  if (toolId === "css-bezier") return <BezierTool />;
  if (toolId === "css-radius") return <RadiusTool />;
  if (toolId === "css-clip-path") return <ClipPathTool />;
  return <FlexTool />;
}

function Output({ code }: { code: string }) {
  return <div className="tool-panel"><ToolLabel>生成代码</ToolLabel><pre className="result-box">{code}</pre><div className="tool-actions"><CopyButton text={code} /></div></div>;
}

function GradientTool() {
  const [kind, setKind] = useState<"linear" | "radial" | "conic">("linear");
  const [angle, setAngle] = useState(135);
  const [start, setStart] = useState("#6c63ff");
  const [end, setEnd] = useState("#48c8ff");
  const code = useMemo(() => {
    const value = kind === "linear" ? `linear-gradient(${angle}deg, ${start} 0%, ${end} 100%)` : kind === "radial" ? `radial-gradient(circle, ${start} 0%, ${end} 100%)` : `conic-gradient(from ${angle}deg, ${start}, ${end}, ${start})`;
    return `background: ${value};`;
  }, [angle, end, kind, start]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>渐变类型</ToolLabel><select className="tool-select" onChange={(event) => setKind(event.target.value as typeof kind)} value={kind}><option value="linear">线性</option><option value="radial">径向</option><option value="conic">圆锥</option></select><div className="field-grid" style={{ marginTop: 12 }}><div><ToolLabel htmlFor="gradient-start">起始色</ToolLabel><input className="tool-input" id="gradient-start" onChange={(event) => setStart(event.target.value)} type="text" value={start} /></div><div><ToolLabel htmlFor="gradient-end">结束色</ToolLabel><input className="tool-input" id="gradient-end" onChange={(event) => setEnd(event.target.value)} type="text" value={end} /></div></div><ToolLabel htmlFor="gradient-angle">角度：{angle}°</ToolLabel><input id="gradient-angle" max="360" min="0" onChange={(event) => setAngle(Number(event.target.value))} type="range" value={angle} /></div><div className="tool-panel"><ToolLabel>实时预览</ToolLabel><div aria-label="CSS 渐变预览" style={{ minHeight: 190, borderRadius: 12, background: code.replace(/^background:\s*/u, "").replace(/;$/u, "") }} /></div><Output code={code} /></div>;
}

function ShadowTool() {
  const [kind, setKind] = useState<"box" | "text" | "drop">("box");
  const [x, setX] = useState(0);
  const [y, setY] = useState(12);
  const [blur, setBlur] = useState(28);
  const [spread, setSpread] = useState(0);
  const [color, setColor] = useState("rgba(31, 41, 55, .18)");
  const property = kind === "text" ? "text-shadow" : kind === "drop" ? "filter" : "box-shadow";
  const value = kind === "drop" ? `drop-shadow(${x}px ${y}px ${blur}px ${color})` : `${x}px ${y}px ${blur}px ${spread}px ${color}`;
  const code = `${property}: ${value};`;
  const previewStyle = kind === "text" ? { textShadow: value } : kind === "drop" ? { filter: value } : { boxShadow: value };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>阴影类型</ToolLabel><select className="tool-select" onChange={(event) => setKind(event.target.value as typeof kind)} value={kind}><option value="box">box-shadow</option><option value="text">text-shadow</option><option value="drop">drop-shadow</option></select><div className="field-grid" style={{ marginTop: 12 }}><NumberField id="shadow-x" label="X 偏移" value={x} onChange={setX} /><NumberField id="shadow-y" label="Y 偏移" value={y} onChange={setY} /><NumberField id="shadow-blur" label="模糊" value={blur} onChange={setBlur} /><NumberField id="shadow-spread" label="扩散" value={spread} onChange={setSpread} /></div><ToolLabel htmlFor="shadow-color">颜色（支持 rgba）</ToolLabel><input className="tool-input" id="shadow-color" onChange={(event) => setColor(event.target.value)} value={color} /></div><div className="tool-panel"><ToolLabel>实时预览</ToolLabel><div style={{ display: "grid", minHeight: 190, placeItems: "center" }}><div style={{ ...previewStyle, padding: 32, color: "var(--text)", background: "var(--surface)", borderRadius: 12, fontWeight: 700 }}>工具箱</div></div></div><Output code={code} /></div>;
}

function BezierTool() {
  const [points, setPoints] = useState([0.25, 0.1, 0.25, 1]);
  const code = `transition-timing-function: cubic-bezier(${points.join(", ")});`;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="bezier-x1" label="P1 X" value={points[0]} step={0.01} min={0} max={1} onChange={(value) => setPoints((current) => replaceAt(current, 0, value))} /><NumberField id="bezier-y1" label="P1 Y" value={points[1]} step={0.01} min={-1} max={2} onChange={(value) => setPoints((current) => replaceAt(current, 1, value))} /><NumberField id="bezier-x2" label="P2 X" value={points[2]} step={0.01} min={0} max={1} onChange={(value) => setPoints((current) => replaceAt(current, 2, value))} /><NumberField id="bezier-y2" label="P2 Y" value={points[3]} step={0.01} min={-1} max={2} onChange={(value) => setPoints((current) => replaceAt(current, 3, value))} /></div><p>拖动参数或直接输入数值，得到可复制的 cubic-bezier 曲线。</p></div><div className="tool-panel"><ToolLabel>实时预览</ToolLabel><div style={{ display: "grid", minHeight: 190, placeItems: "center" }}><div style={{ width: 70, height: 70, background: "var(--blue)", borderRadius: 14, animation: "none", transition: `transform 900ms cubic-bezier(${points.join(",")})` }} onMouseEnter={(event) => { event.currentTarget.style.transform = "translateX(180px)"; }} onMouseLeave={(event) => { event.currentTarget.style.transform = "translateX(0)"; }} /></div><p>鼠标移入色块查看曲线效果。</p></div><Output code={code} /></div>;
}

function RadiusTool() {
  const [values, setValues] = useState([18, 18, 18, 18]);
  const code = `border-radius: ${values.join("px ")}px;`;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="radius-top-left" label="左上" value={values[0]} min={0} onChange={(value) => setValues((current) => replaceAt(current, 0, value))} /><NumberField id="radius-top-right" label="右上" value={values[1]} min={0} onChange={(value) => setValues((current) => replaceAt(current, 1, value))} /><NumberField id="radius-bottom-right" label="右下" value={values[2]} min={0} onChange={(value) => setValues((current) => replaceAt(current, 2, value))} /><NumberField id="radius-bottom-left" label="左下" value={values[3]} min={0} onChange={(value) => setValues((current) => replaceAt(current, 3, value))} /></div></div><div className="tool-panel"><ToolLabel>实时预览</ToolLabel><div style={{ minHeight: 190, background: "linear-gradient(135deg, #6c63ff, #48c8ff)", borderRadius: code.replace("border-radius: ", "").replace(";", "") }} /></div><Output code={code} /></div>;
}

const clipPresets = { triangle: "polygon(50% 0%, 0% 100%, 100% 100%)", star: "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 100%, 50% 73%, 21% 100%, 32% 57%, 2% 35%, 39% 35%)", bubble: "polygon(0% 0%, 100% 0%, 100% 78%, 65% 78%, 50% 100%, 50% 78%, 0% 78%)" } as const;

function ClipPathTool() {
  const [preset, setPreset] = useState<keyof typeof clipPresets>("triangle");
  const value = clipPresets[preset];
  const code = `clip-path: ${value};`;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>形状预设</ToolLabel><select className="tool-select" onChange={(event) => setPreset(event.target.value as typeof preset)} value={preset}><option value="triangle">三角形</option><option value="star">星形</option><option value="bubble">对话气泡</option></select><p>生成后可继续在代码中微调 polygon 顶点。</p></div><div className="tool-panel"><ToolLabel>实时预览</ToolLabel><div style={{ minHeight: 190, background: "linear-gradient(135deg, #6c63ff, #48c8ff)", clipPath: value }} /></div><Output code={code} /></div>;
}

function FlexTool() {
  const [display, setDisplay] = useState<"flex" | "grid">("flex");
  const [direction, setDirection] = useState("row");
  const [justify, setJustify] = useState("space-between");
  const [align, setAlign] = useState("center");
  const [gap, setGap] = useState(12);
  const code = display === "flex" ? `.container {\n  display: flex;\n  flex-direction: ${direction};\n  justify-content: ${justify};\n  align-items: ${align};\n  gap: ${gap}px;\n}` : `.container {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: ${gap}px;\n}`;
  const style = display === "flex" ? { display: "flex", flexDirection: direction as "row" | "column", justifyContent: justify, alignItems: align, gap } : { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>布局模式</ToolLabel><select className="tool-select" onChange={(event) => setDisplay(event.target.value as typeof display)} value={display}><option value="flex">Flexbox</option><option value="grid">Grid</option></select><div className="field-grid" style={{ marginTop: 12 }}><NumberField id="flex-gap" label="间距（px）" value={gap} min={0} onChange={setGap} /></div>{display === "flex" && <><ToolLabel htmlFor="flex-direction">方向</ToolLabel><select className="tool-select" id="flex-direction" onChange={(event) => setDirection(event.target.value)} value={direction}><option value="row">横向</option><option value="column">纵向</option></select><ToolLabel htmlFor="flex-justify">主轴对齐</ToolLabel><select className="tool-select" id="flex-justify" onChange={(event) => setJustify(event.target.value)} value={justify}><option value="flex-start">起点</option><option value="center">居中</option><option value="space-between">两端</option><option value="space-around">环绕</option></select><ToolLabel htmlFor="flex-align">交叉轴对齐</ToolLabel><select className="tool-select" id="flex-align" onChange={(event) => setAlign(event.target.value)} value={align}><option value="stretch">拉伸</option><option value="center">居中</option><option value="flex-start">起点</option><option value="flex-end">终点</option></select></>}</div><div className="tool-panel"><ToolLabel>实时预览</ToolLabel><div style={{ ...style, minHeight: 190, padding: 12, background: "var(--surface)" }}>{["A", "B", "C", "D"].map((label) => <div key={label} style={{ display: "grid", minHeight: 54, placeItems: "center", color: "#fff", background: "var(--blue)", borderRadius: 8 }}>{label}</div>)}</div></div><Output code={code} /></div>;
}

function NumberField({ id, label, value, onChange, min, max, step = 1 }: { id: string; label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number }) {
  return <div><ToolLabel htmlFor={id}>{label}</ToolLabel><input className="tool-input" id={id} max={max} min={min} onChange={(event) => onChange(Number(event.target.value))} step={step} type="number" value={value} /></div>;
}

function replaceAt(values: readonly number[], index: number, value: number) {
  return values.map((current, currentIndex) => currentIndex === index ? value : current);
}
