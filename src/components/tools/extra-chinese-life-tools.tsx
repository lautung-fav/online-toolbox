"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, Plus, SpeakerHigh, Trash } from "@phosphor-icons/react";
import {
  POETRY_LIBRARY,
  calculatePetAge,
  calculateRadix,
  convertChinese,
  createCalendar,
  lookupHanziStrokes,
  lookupWubi,
  parseChineseIdCard,
  searchGarbage,
  searchPoetry,
  splitGroups,
} from "@/lib/extra-chinese-life-utils";
import { CopyButton, ToolError, ToolLabel, ToolSuccess, downloadBlob } from "./shared";

const TITLES: Readonly<Record<string, string>> = {
  "zh-convert": "简繁转换", "hanzi-stroke": "汉字笔顺", copybook: "字帖生成", poetry: "古诗词", wubi: "五笔查询",
  notes: "便签本", teleprompter: "提词器", metronome: "节拍器", "radix-calc": "进制计算器", calendar: "万年历",
  "group-split": "活动分组", "id-card": "身份证解析", "pet-age": "宠物年龄", "garbage-sort": "垃圾分类查询", "handheld-banner": "手持弹幕",
};

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/gu, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character] ?? character);
}

function ToolIntro({ children }: { children: React.ReactNode }) {
  return <p className="tool-intro">{children}</p>;
}

export function ExtraChineseLifeTools({ toolId }: { toolId: string }) {
  switch (toolId) {
    case "zh-convert": return <ChineseConvert />;
    case "hanzi-stroke": return <HanziStroke />;
    case "copybook": return <Copybook />;
    case "poetry": return <Poetry />;
    case "wubi": return <Wubi />;
    case "notes": return <Notes />;
    case "teleprompter": return <Teleprompter />;
    case "metronome": return <Metronome />;
    case "radix-calc": return <RadixCalculator />;
    case "calendar": return <Calendar />;
    case "group-split": return <GroupSplit />;
    case "id-card": return <IdCard />;
    case "pet-age": return <PetAge />;
    case "garbage-sort": return <GarbageSort />;
    case "handheld-banner": return <HandheldBanner />;
    default: return <div className="tool-panel"><strong>{TITLES[toolId] ?? toolId}</strong><ToolIntro>这个本地模块尚未登记该 toolId，不会伪造处理结果。</ToolIntro></div>;
  }
}

function ChineseConvert() {
  const [input, setInput] = useState("繁體中文與簡體中文");
  const [mode, setMode] = useState<"simplified" | "traditional">("simplified");
  const output = convertChinese(input, mode);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>常用字形在浏览器内转换；未收录字形会原样保留。</ToolIntro><ToolLabel htmlFor="zh-convert-input">输入文本</ToolLabel><textarea className="tool-textarea" id="zh-convert-input" onChange={(event) => setInput(event.target.value)} value={input} /><ToolLabel htmlFor="zh-convert-mode">转换方向</ToolLabel><select className="tool-select" id="zh-convert-mode" onChange={(event) => setMode(event.target.value as typeof mode)} value={mode}><option value="simplified">繁体 → 简体</option><option value="traditional">简体 → 繁体</option></select></div><div className="tool-panel"><ToolLabel>转换结果</ToolLabel><pre className="tool-output">{output}</pre><div className="tool-actions"><CopyButton text={output} /></div></div></div>;
}

function HanziStroke() {
  const [input, setInput] = useState("在线工具箱");
  const results = lookupHanziStrokes(input);
  return <div className="tool-panel"><ToolIntro>常用汉字显示静态笔画数；词典未覆盖的字会明确标记未知，不请求网络。</ToolIntro><ToolLabel htmlFor="stroke-input">汉字</ToolLabel><input className="tool-input" id="stroke-input" onChange={(event) => setInput(event.target.value)} value={input} /><div className="resource-table-wrap" style={{ marginTop: 16 }}><table className="resource-table"><thead><tr><th>汉字</th><th>笔画</th><th>数据范围</th></tr></thead><tbody>{results.map((item, index) => <tr key={`${item.character}-${index}`}><td>{item.character}</td><td>{item.strokes ?? "未知"}</td><td>{item.source === "static-common" ? "常用字快照" : "未收录"}</td></tr>)}</tbody></table></div></div>;
}

function Copybook() {
  const [text, setText] = useState("永");
  const [columns, setColumns] = useState(8);
  const characters = [...text].filter(Boolean).slice(0, 32);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${columns * 88}" height="352" viewBox="0 0 ${columns * 88} 352"><rect width="100%" height="100%" fill="white"/><g fill="none" stroke="#dbe5f3">${Array.from({ length: columns * 4 }, (_, index) => { const x = (index % columns) * 88; const y = Math.floor(index / columns) * 88; return `<rect x="${x + 2}" y="${y + 2}" width="84" height="84"/><path d="M${x + 44} ${y + 2}v84M${x + 2} ${y + 44}h84" stroke-dasharray="4 4"/>`; }).join("")}</g><g font-size="62" text-anchor="middle" dominant-baseline="central" fill="#27466f">${Array.from({ length: columns * 4 }, (_, index) => { const x = (index % columns) * 88 + 44; const y = Math.floor(index / columns) * 88 + 44; return `<text x="${x}" y="${y}" opacity=".72">${escapeXml(characters[index % Math.max(characters.length, 1)] ?? "永")}</text>`; }).join("")}</g></svg>`;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>生成方格、米字格风格的练字页面；文字和 SVG 只在浏览器内生成。</ToolIntro><ToolLabel htmlFor="copybook-text">练习文字</ToolLabel><input className="tool-input" id="copybook-text" maxLength={32} onChange={(event) => setText(event.target.value)} value={text} /><ToolLabel htmlFor="copybook-columns">每行格数</ToolLabel><input className="tool-input" id="copybook-columns" max={12} min={4} onChange={(event) => setColumns(Math.min(12, Math.max(4, Number(event.target.value) || 4)))} type="number" value={columns} /><div className="tool-actions"><button className="secondary-button" onClick={() => downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), "copybook.svg")} type="button">下载 SVG</button></div></div><div className="tool-panel"><ToolLabel>预览</ToolLabel><div style={{ background: "#fff", borderRadius: 10, overflow: "auto" }} dangerouslySetInnerHTML={{ __html: svg }} /></div></div>;
}

function Poetry() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(POETRY_LIBRARY[0]);
  const results = searchPoetry(query);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>内置常用古诗词快照，支持按题目、作者和标签搜索；不联网。</ToolIntro><ToolLabel htmlFor="poetry-query">搜索</ToolLabel><input className="tool-input" id="poetry-query" onChange={(event) => setQuery(event.target.value)} placeholder="题目、作者、主题" value={query} /><div className="match-list">{results.map((item) => <button className="match-item" key={item.title} onClick={() => setSelected(item)} type="button"><strong>{item.title}</strong><span>{item.author} · {item.tags.join(" / ")}</span></button>)}</div></div><div className="tool-panel"><ToolLabel>{selected.title} · {selected.author}</ToolLabel><pre className="tool-output" style={{ whiteSpace: "pre-wrap", lineHeight: 2 }}>{selected.text}</pre><div className="tool-actions"><CopyButton text={selected.text} /></div></div></div>;
}

function Wubi() {
  const [input, setInput] = useState("在线工具箱");
  const results = lookupWubi(input);
  return <div className="tool-panel"><ToolIntro>常用字五笔编码快照；未收录的字显示未知，不把不确定的编码当成答案。</ToolIntro><ToolLabel htmlFor="wubi-input">汉字</ToolLabel><input className="tool-input" id="wubi-input" onChange={(event) => setInput(event.target.value)} value={input} /><div className="resource-table-wrap" style={{ marginTop: 16 }}><table className="resource-table"><thead><tr><th>字</th><th>编码</th></tr></thead><tbody>{results.map((item, index) => <tr key={`${item.character}-${index}`}><td>{item.character}</td><td><code>{item.code ?? "未收录"}</code></td></tr>)}</tbody></table></div></div>;
}

interface Note { id: number; text: string; createdAt: string; }

function Notes() {
  const [notes, setNotes] = useState<Note[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(window.localStorage.getItem("toolbox:notes:v1") ?? "[]") as Note[]; } catch { return []; }
  });
  const [text, setText] = useState("");
  useEffect(() => { window.localStorage.setItem("toolbox:notes:v1", JSON.stringify(notes)); }, [notes]);
  const add = () => { const value = text.trim(); if (!value) return; setNotes((current) => [{ id: Date.now(), text: value, createdAt: new Date().toLocaleString("zh-CN") }, ...current].slice(0, 50)); setText(""); };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>便签只保存在当前浏览器的 localStorage 中；没有账号，也不会发送到服务器。</ToolIntro><ToolLabel htmlFor="note-input">新便签</ToolLabel><textarea className="tool-textarea" id="note-input" onChange={(event) => setText(event.target.value)} placeholder="记录一件小事…" value={text} /><div className="tool-actions"><button className="primary-button" onClick={add} type="button"><Plus size={16} /> 添加便签</button></div></div><div className="tool-panel"><ToolLabel>已保存便签</ToolLabel>{notes.length ? <div className="match-list">{notes.map((note) => <div className="match-item" key={note.id}><div style={{ whiteSpace: "pre-wrap" }}>{note.text}</div><small>{note.createdAt}</small><button aria-label={`删除便签 ${note.id}`} className="icon-button" onClick={() => setNotes((current) => current.filter((item) => item.id !== note.id))} type="button"><Trash size={15} /></button></div>)}</div> : <p>还没有便签。</p>}</div></div>;
}

function Teleprompter() {
  const [text, setText] = useState("把需要朗读的内容粘贴到这里。\n开始后会在当前页面自动滚动。");
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const position = useRef(0);
  const preview = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!running) return undefined;
    const interval = window.setInterval(() => { position.current += speed; if (preview.current) preview.current.scrollTop = position.current; }, 50);
    return () => window.clearInterval(interval);
  }, [running, speed]);
  const reset = () => { position.current = 0; if (preview.current) preview.current.scrollTop = 0; setRunning(false); };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>提词内容只保留在当前页面；滚动速度和镜像显示都在本地完成。</ToolIntro><ToolLabel htmlFor="teleprompter-text">提词内容</ToolLabel><textarea className="tool-textarea" id="teleprompter-text" onChange={(event) => setText(event.target.value)} value={text} /><ToolLabel htmlFor="teleprompter-speed">速度：{speed}</ToolLabel><input id="teleprompter-speed" max={5} min={0.2} onChange={(event) => setSpeed(Number(event.target.value))} step={0.1} type="range" value={speed} style={{ width: "100%" }} /><div className="tool-actions"><button className="primary-button" onClick={() => setRunning((current) => !current)} type="button">{running ? <><Pause size={16} /> 暂停</> : <><Play size={16} /> 开始滚动</>}</button><button className="secondary-button" onClick={reset} type="button">回到顶部</button></div></div><div className="tool-panel"><div ref={preview} className="result-box" style={{ height: 360, overflow: "auto", fontSize: 28, lineHeight: 1.9, whiteSpace: "pre-wrap" }}>{text}</div></div></div>;
}

function Metronome() {
  const [bpm, setBpm] = useState(100);
  const [running, setRunning] = useState(false);
  const [beats, setBeats] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const interval = window.setInterval(() => {
      setBeats((current) => current + 1);
      const AudioContextCtor = window.AudioContext;
      if (!AudioContextCtor) return;
      const context = new AudioContextCtor();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = beats % 4 === 0 ? 880 : 660;
      gain.gain.setValueAtTime(0.08, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.06);
      oscillator.connect(gain).connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.06);
      window.setTimeout(() => { void context.close(); }, 120);
    }, 60000 / bpm);
    return () => window.clearInterval(interval);
  }, [bpm, beats, running]);
  return <div className="tool-panel" style={{ textAlign: "center" }}><ToolIntro>节拍声由浏览器 Web Audio 生成，不播放或上传音频。首次开始时可能需要浏览器允许声音。</ToolIntro><SpeakerHigh size={42} color="var(--accent)" /><div className="result-box" style={{ minHeight: 0, fontSize: 42, marginTop: 14 }}>{bpm} BPM</div><ToolLabel htmlFor="metronome-bpm">速度</ToolLabel><input id="metronome-bpm" max={240} min={30} onChange={(event) => setBpm(Number(event.target.value))} type="range" value={bpm} style={{ width: "100%" }} /><div className="tool-actions" style={{ justifyContent: "center" }}><button className="primary-button" onClick={() => setRunning((current) => !current)} type="button">{running ? <><Pause size={16} /> 停止</> : <><Play size={16} /> 开始</>}</button></div><p>已计 {beats} 拍。</p></div>;
}

function RadixCalculator() {
  const [expression, setExpression] = useState("FF + 1");
  const [inputRadix, setInputRadix] = useState(16);
  const [outputRadix, setOutputRadix] = useState(10);
  const result = useMemo(() => { try { return { value: calculateRadix(expression, inputRadix, outputRadix).output, error: "" }; } catch (cause) { return { value: "", error: cause instanceof Error ? cause.message : "无法计算" }; } }, [expression, inputRadix, outputRadix]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>使用 BigInt 计算，支持 2–36 进制和大整数；结果完全留在浏览器。</ToolIntro><ToolLabel htmlFor="radix-expression">表达式</ToolLabel><input className="tool-input" id="radix-expression" onChange={(event) => setExpression(event.target.value)} value={expression} /><div className="field-grid"><div><ToolLabel htmlFor="radix-input">输入进制</ToolLabel><input className="tool-input" id="radix-input" max={36} min={2} onChange={(event) => setInputRadix(Number(event.target.value))} type="number" value={inputRadix} /></div><div><ToolLabel htmlFor="radix-output">输出进制</ToolLabel><input className="tool-input" id="radix-output" max={36} min={2} onChange={(event) => setOutputRadix(Number(event.target.value))} type="number" value={outputRadix} /></div></div></div><div className="tool-panel"><ToolLabel>结果</ToolLabel>{result.error ? <ToolError>{result.error}</ToolError> : <><pre className="tool-output">{result.value}</pre><CopyButton text={result.value} /></>}</div></div>;
}

function Calendar() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const cells = createCalendar(year, month, today);
  const move = (delta: number) => { const date = new Date(year, month - 1 + delta, 1); setYear(date.getFullYear()); setMonth(date.getMonth() + 1); };
  return <div className="tool-panel"><ToolIntro>显示当前设备日期的月历，不请求节假日接口；法定假期信息不在本地快照中。</ToolIntro><div className="tool-actions" style={{ justifyContent: "center" }}><button aria-label="上个月" className="secondary-button" onClick={() => move(-1)} type="button"><ArrowLeft size={16} /></button><strong>{year} 年 {month} 月</strong><button aria-label="下个月" className="secondary-button" onClick={() => move(1)} type="button"><ArrowRight size={16} /></button></div><div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 5, marginTop: 14 }}>{["日", "一", "二", "三", "四", "五", "六"].map((day) => <strong key={day} style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>{day}</strong>)}{cells.map((cell) => <div key={cell.date} className={cell.isToday ? "result-box" : "calendar-cell"} style={{ minHeight: 44, opacity: cell.isCurrentMonth ? 1 : 0.4, padding: 8, textAlign: "center" }}>{cell.day}</div>)}</div></div>;
}

function GroupSplit() {
  const [input, setInput] = useState("小明\n小红\n小刚\n小李\n小王\n小周");
  const [count, setCount] = useState(2);
  const [groups, setGroups] = useState<string[][]>([]);
  const run = () => setGroups(splitGroups(input.split(/\r?\n/gu), Math.max(1, count)));
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>名单只在当前页面随机洗牌；不会保存或上传成员信息。</ToolIntro><ToolLabel htmlFor="group-input">成员名单（一行一个）</ToolLabel><textarea className="tool-textarea" id="group-input" onChange={(event) => setInput(event.target.value)} value={input} /><ToolLabel htmlFor="group-count">组数</ToolLabel><input className="tool-input" id="group-count" min={1} onChange={(event) => setCount(Number(event.target.value))} type="number" value={count} /><div className="tool-actions"><button className="primary-button" onClick={run} type="button">随机分组</button></div></div><div className="tool-panel"><ToolLabel>分组结果</ToolLabel>{groups.length ? <div className="field-grid">{groups.map((group, index) => <div className="result-box" key={`group-${index}`} style={{ minHeight: 0 }}><strong>第 {index + 1} 组</strong><div style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{group.join("\n")}</div></div>)}</div> : <p>填写名单后点击随机分组。</p>}</div></div>;
}

function IdCard() {
  const [input, setInput] = useState("");
  const result = input ? parseChineseIdCard(input) : null;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolIntro>身份证号只在当前页面校验；结果会脱敏展示，不保存号码，也不会请求户籍接口。</ToolIntro><ToolLabel htmlFor="id-card-input">身份证号</ToolLabel><input className="tool-input" id="id-card-input" maxLength={18} onChange={(event) => setInput(event.target.value)} value={input} placeholder="输入 18 位号码" /></div><div className="tool-panel"><ToolLabel>解析结果</ToolLabel>{result ? <div className="result-box" style={{ minHeight: 0, whiteSpace: "pre-wrap" }}>{`校验：${result.valid ? "通过" : "未通过"}\n出生日期：${result.birthDate ?? "未知"}\n年龄：${result.age ?? "未知"}\n性别：${result.gender ?? "未知"}\n地区码：${result.regionCode ?? "未知"}\n${result.message}`}</div> : <p>输入后显示本地校验结果。</p>}</div></div>;
}

function PetAge() {
  const [kind, setKind] = useState<"dog" | "cat">("dog");
  const [years, setYears] = useState(3);
  const result = calculatePetAge(kind, years);
  return <div className="tool-panel"><ToolIntro>这是按年龄阶段估算的人类年龄参考，不是兽医诊断。</ToolIntro><div className="field-grid"><div><ToolLabel htmlFor="pet-kind">宠物</ToolLabel><select className="tool-select" id="pet-kind" onChange={(event) => setKind(event.target.value as typeof kind)} value={kind}><option value="dog">狗</option><option value="cat">猫</option></select></div><div><ToolLabel htmlFor="pet-years">宠物年龄</ToolLabel><input className="tool-input" id="pet-years" min={0} onChange={(event) => setYears(Number(event.target.value))} type="number" value={years} /></div></div><div className="result-box" style={{ marginTop: 16, minHeight: 0 }}><strong>约 {result.humanYears} 岁</strong><p>{result.note}</p></div></div>;
}

function GarbageSort() {
  const [query, setQuery] = useState("");
  const results = searchGarbage(query);
  return <div className="tool-panel"><ToolIntro>内置小型常见物品分类快照，按上海常见口径展示；未命中时不会猜测。</ToolIntro><ToolLabel htmlFor="garbage-query">物品名称</ToolLabel><input className="tool-input" id="garbage-query" onChange={(event) => setQuery(event.target.value)} placeholder="例如 电池、纸箱" value={query} /><div className="match-list" style={{ marginTop: 14 }}>{results.map((item) => <div className="match-item" key={item.name}><strong>{item.name} · {item.category}</strong><span>{item.note}</span></div>)}</div></div>;
}

function HandheldBanner() {
  const [text, setText] = useState("加油！");
  const [color, setColor] = useState("#facc15");
  const [mirror, setMirror] = useState(false);
  return <div className="tool-panel" style={{ textAlign: "center" }}><ToolIntro>适合在当前设备横屏展示大字；内容和主题不会上传或保存。</ToolIntro><ToolLabel htmlFor="banner-text">展示文字</ToolLabel><input className="tool-input" id="banner-text" onChange={(event) => setText(event.target.value)} value={text} /><div className="field-grid"><div><ToolLabel htmlFor="banner-color">文字颜色</ToolLabel><input id="banner-color" onChange={(event) => setColor(event.target.value)} type="color" value={color} /></div><label style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-soft)" }}><input checked={mirror} onChange={(event) => setMirror(event.target.checked)} type="checkbox" />镜像</label></div><div className="result-box" style={{ minHeight: 220, marginTop: 18, display: "grid", placeItems: "center", background: "#05070c", color, fontSize: "clamp(42px, 12vw, 120px)", fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", transform: mirror ? "scaleX(-1)" : undefined }}>{text || "输入文字"}</div><ToolSuccess>画面只在当前页面渲染；可直接将浏览器切换为全屏展示。</ToolSuccess></div>;
}
