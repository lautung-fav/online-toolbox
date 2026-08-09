"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  binaryToHexDump,
  analyzeCocaText,
  COCA_SAMPLE,
  csvToJson,
  decodeProtobufHex,
  describeProtocolFrame,
  estimatePurineIntake,
  formatBsonText,
  generateTotp,
  hexDump,
  jsonToCsv,
  jsonToSimpleYaml,
  parseHar,
  PURINE_FOODS,
  resolveRelative,
  renderMindMapSvg,
  renderSimpleMermaidSvg,
  sanitizeSvgMarkup,
  searchCocaWord,
  searchPurineFoods,
  signJwtHs256,
  simpleYamlToJson,
  verifyJwtHs256,
} from "@/lib/extra-local-utils";
import { CopyButton, DownloadButton, FilePicker, ToolError, ToolLabel, ToolSuccess, canvasToBlob, downloadBlob, loadImage } from "./shared";

export const EXTRA_LOCAL_TOOL_IDS = [
  "hex-viewer", "hex-frame", "yaml-csv-xml", "har-viewer", "bson-format", "protobuf-decoder", "jwt-sign", "jwt-verify", "totp", "relative-calc", "purine", "dead-pixel", "sticky-board", "whiteboard", "photo-collage", "pay-qr-merge", "id-photo", "file-rename", "svg-edit", "mermaid", "markmap", "latex-math", "resume", "comic-pack", "vocab-test", "coca-rank", "coca-text", "coca-list",
] as const;

export function ExtraLocalTools({ toolId }: { toolId: string }) {
  switch (toolId) {
    case "hex-viewer": return <HexViewerTool />;
    case "hex-frame": return <HexFrameTool />;
    case "yaml-csv-xml": return <YamlCsvXmlTool />;
    case "har-viewer": return <HarViewerTool />;
    case "bson-format": return <BsonTool />;
    case "protobuf-decoder": return <ProtobufTool />;
    case "jwt-sign": return <JwtSignTool />;
    case "jwt-verify": return <JwtVerifyTool />;
    case "totp": return <TotpTool />;
    case "relative-calc": return <RelativeTool />;
    case "purine": return <PurineTool />;
    case "dead-pixel": return <DeadPixelTool />;
    case "sticky-board": return <StickyBoardTool />;
    case "whiteboard": return <WhiteboardTool />;
    case "photo-collage": return <PhotoCollageTool mode="collage" />;
    case "pay-qr-merge": return <PhotoCollageTool mode="qr" />;
    case "id-photo": return <IdPhotoTool />;
    case "file-rename": return <FileRenameTool />;
    case "svg-edit": return <SvgEditTool />;
    case "mermaid": return <MermaidTool />;
    case "markmap": return <MarkmapTool />;
    case "latex-math": return <LatexMathTool />;
    case "resume": return <ResumeTool />;
    case "comic-pack": return <PhotoCollageTool mode="comic" />;
    case "vocab-test": return <VocabTestTool />;
    case "coca-rank": return <CocaRankTool />;
    case "coca-text": return <CocaTextTool />;
    case "coca-list": return <CocaListTool />;
    default: return <ToolError>此本地工具尚未覆盖：{toolId}</ToolError>;
  }
}

function HexViewerTool() {
  const [result, setResult] = useState<ReturnType<typeof hexDump> | null>(null);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileName(file.name);
    try { setResult(binaryToHexDump(await file.arrayBuffer())); setError(""); }
    catch (cause) { setResult(null); setError(cause instanceof Error ? cause.message : "无法读取文件。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>本地文件</ToolLabel><FilePicker onChange={handleFiles} label="选择任意文件查看十六进制" />{fileName && <ToolSuccess>已读取 {fileName}，原始字节没有离开浏览器。</ToolSuccess>}{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel tool-panel-wide"><ToolLabel>文件识别</ToolLabel>{result ? <><div className="metric-grid"><div><strong>{result.byteLength}</strong><span>字节</span></div><div><strong>{result.kind}</strong><span>魔数判断</span></div></div><pre className="result-box">{result.text || "文件为空。"}</pre><div className="tool-actions"><CopyButton text={result.text} /></div></> : <div className="result-box muted">选择文件后显示 offset、HEX、ASCII 三栏视图。</div>}</div></div>;
}

function HexFrameTool() {
  const [input, setInput] = useState("01 03 00 00 00 02 C4 0B");
  const parsed = useMemo(() => { try { return { value: describeProtocolFrame(input) }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "协议帧格式无效。" }; } }, [input]);
  const output = parsed.value ? `HEX: ${parsed.value.hex}\nCRC16-Modbus: ${parsed.value.crc16Modbus}\nCRC16-CCITT: ${parsed.value.crc16Ccitt}\n累加和: ${parsed.value.checksum}\n异或: ${parsed.value.xor}\n\n${parsed.value.fields.join("\n")}` : "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="hex-frame-input">十六进制协议帧</ToolLabel><textarea className="tool-textarea" id="hex-frame-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>当前执行器提供逐字节拆分和常见校验值；自定义字段模板、位域和变长协议仍需手工解释。</p>{parsed.error && <ToolError>{parsed.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>解析结果</ToolLabel>{parsed.value ? <><div className="metric-grid"><div><strong>{parsed.value.bytes}</strong><span>字节</span></div><div><strong>{parsed.value.crc16Modbus.toUpperCase()}</strong><span>CRC16-Modbus</span></div></div><pre className="result-box">{output}</pre><div className="tool-actions"><CopyButton text={output} /></div></> : <div className="result-box muted">输入合法帧后显示结果。</div>}</div></div>;
}

type ConversionMode = "csv-json" | "json-csv" | "yaml-json" | "json-yaml";

function YamlCsvXmlTool() {
  const [mode, setMode] = useState<ConversionMode>("csv-json");
  const [input, setInput] = useState("name,score\nAda,100\nGrace,98");
  const result = useMemo(() => {
    try {
      const value = mode === "csv-json" ? csvToJson(input) : mode === "json-csv" ? jsonToCsv(input) : mode === "yaml-json" ? simpleYamlToJson(input) : jsonToSimpleYaml(input);
      return { value };
    } catch (cause) { return { error: cause instanceof Error ? cause.message : "无法转换当前内容。" }; }
  }, [input, mode]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="local-data-mode">转换方向</ToolLabel><select className="tool-select" id="local-data-mode" onChange={(event) => setMode(event.target.value as ConversionMode)} value={mode}><option value="csv-json">CSV → JSON</option><option value="json-csv">JSON → CSV</option><option value="yaml-json">简单 YAML → JSON</option><option value="json-yaml">JSON → 简单 YAML</option></select><ToolLabel htmlFor="local-data-input">输入</ToolLabel><textarea className="tool-textarea" id="local-data-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>转换在浏览器完成；当前 YAML 为扁平 key/value 子集，XML 六向转换尚未接入。</p></div><div className="tool-panel"><ToolLabel>结果</ToolLabel>{result.error ? <ToolError>{result.error}</ToolError> : <><pre className="result-box">{result.value}</pre><div className="tool-actions"><CopyButton text={result.value ?? ""} /></div></>}</div></div>;
}

function HarViewerTool() {
  const [input, setInput] = useState('{"log":{"entries":[{"request":{"method":"GET","url":"https://example.com/api"},"response":{"status":200,"content":{"mimeType":"application/json","size":128}},"time":42}]}}');
  const parsed = useMemo(() => { try { return { entries: parseHar(input) }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "HAR JSON 无效。" }; } }, [input]);
  const output = parsed.entries?.map((entry) => `${entry.method} ${entry.status} ${entry.timeMs}ms ${entry.url}`).join("\n") ?? "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="har-input">HAR JSON</ToolLabel><textarea className="tool-textarea" id="har-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>仅解析你粘贴的 HAR，不会重放请求，也不会访问其中的 URL。</p></div><div className="tool-panel"><ToolLabel>请求列表</ToolLabel>{parsed.error ? <ToolError>{parsed.error}</ToolError> : parsed.entries?.length ? <><div className="resource-table-wrap"><table className="resource-table"><thead><tr><th>方法</th><th>状态</th><th>耗时</th><th>类型</th><th>URL</th></tr></thead><tbody>{parsed.entries.map((entry, index) => <tr key={`${entry.url}-${index}`}><td>{entry.method}</td><td>{entry.status}</td><td>{entry.timeMs} ms</td><td>{entry.mimeType || "-"}</td><td>{entry.url}</td></tr>)}</tbody></table></div><div className="tool-actions"><CopyButton text={output} /></div></> : <div className="result-box muted">没有 HAR 请求条目。</div>}</div></div>;
}

function BsonTool() {
  const [input, setInput] = useState('{"_id":{"$oid":"64b000000000000000000001"},"created":{"$date":"2024-01-01T00:00:00.000Z"},"count":{"$numberLong":"42"}}');
  const result = useMemo(() => { try { return { value: formatBsonText(input) }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "EJSON 无效。" }; } }, [input]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="bson-input">EJSON / MongoDB 输出</ToolLabel><textarea className="tool-textarea" id="bson-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>当前支持常见 EJSON 的 ObjectId、Date、Long、Decimal128 展示；不读取数据库连接。</p></div><div className="tool-panel"><ToolLabel>Pretty 结果</ToolLabel>{result.error ? <ToolError>{result.error}</ToolError> : <><pre className="result-box">{result.value}</pre><div className="tool-actions"><CopyButton text={result.value ?? ""} /></div></>}</div></div>;
}

function ProtobufTool() {
  const [input, setInput] = useState("08 96 01 12 05 68 65 6c 6c 6f");
  const result = useMemo(() => { try { return { fields: decodeProtobufHex(input) }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "Protobuf 输入无效。" }; } }, [input]);
  const output = result.fields?.map((field) => `field ${field.field} · wire ${field.wireType} · ${field.value}`).join("\n") ?? "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="protobuf-input">Protobuf HEX</ToolLabel><textarea className="tool-textarea" id="protobuf-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>无 schema 时解析 tag、wire type、varint、fixed32/64 和 length-delimited；不会猜测字段名。</p></div><div className="tool-panel"><ToolLabel>字段</ToolLabel>{result.error ? <ToolError>{result.error}</ToolError> : <><pre className="result-box">{output || "没有字段。"}</pre><div className="tool-actions"><CopyButton text={output} /></div></>}</div></div>;
}

function JwtSignTool() {
  const [payload, setPayload] = useState('{"sub":"local-user","scope":["toolbox"]}');
  const [secret, setSecret] = useState("local-demo-secret");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sign = async () => {
    setBusy(true); setError("");
    try { setResult(await signJwtHs256(payload, secret)); }
    catch (cause) { setResult(""); setError(cause instanceof Error ? cause.message : "签发失败。 "); }
    finally { setBusy(false); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="jwt-sign-payload">Payload JSON</ToolLabel><textarea className="tool-textarea" id="jwt-sign-payload" onChange={(event) => setPayload(event.target.value)} value={payload} /><ToolLabel htmlFor="jwt-sign-secret">HS256 密钥</ToolLabel><input className="tool-input" id="jwt-sign-secret" onChange={(event) => setSecret(event.target.value)} type="password" value={secret} /><button className="primary-button" disabled={busy} onClick={sign} type="button">{busy ? "签发中…" : "签发 HS256 JWT"}</button>{error && <ToolError>{error}</ToolError>}<p>密钥只在当前浏览器的 Web Crypto 中使用，不会保存或上传。当前只支持 HS256。</p></div><div className="tool-panel"><ToolLabel>Token</ToolLabel><pre className="result-box">{result || "点击签发后显示 JWT。"}</pre><div className="tool-actions"><CopyButton text={result} /></div></div></div>;
}

function JwtVerifyTool() {
  const [token, setToken] = useState("");
  const [secret, setSecret] = useState("local-demo-secret");
  const [result, setResult] = useState<{ valid: boolean; reason: string; header: unknown; payload: unknown } | null>(null);
  const [error, setError] = useState("");
  const verify = async () => {
    setError("");
    try { setResult(await verifyJwtHs256(token, secret)); }
    catch (cause) { setResult(null); setError(cause instanceof Error ? cause.message : "验签失败。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="jwt-verify-token">JWT</ToolLabel><textarea className="tool-textarea" id="jwt-verify-token" onChange={(event) => setToken(event.target.value)} placeholder="粘贴三段式 JWT" value={token} /><ToolLabel htmlFor="jwt-verify-secret">HS256 密钥</ToolLabel><input className="tool-input" id="jwt-verify-secret" onChange={(event) => setSecret(event.target.value)} type="password" value={secret} /><button className="primary-button" disabled={!token} onClick={verify} type="button">验签</button>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>验证结果</ToolLabel>{result ? <><ToolSuccess>{result.reason}</ToolSuccess><pre className="result-box">{JSON.stringify({ header: result.header, payload: result.payload }, null, 2)}</pre></> : <div className="result-box muted">验签结果和 Payload 会显示在这里。</div>}</div></div>;
}

function TotpTool() {
  const [secret, setSecret] = useState("JBSWY3DPEHPK3PXP");
  const [now, setNow] = useState(0);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { const update = () => setNow(Date.now()); update(); const timer = window.setInterval(update, 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { let active = true; generateTotp(secret, now).then((value) => { if (active) { setCode(value); setError(""); } }).catch((cause) => { if (active) { setCode(""); setError(cause instanceof Error ? cause.message : "TOTP 计算失败。 "); } }); return () => { active = false; }; }, [now, secret]);
  const remaining = 30 - Math.floor(now / 1000) % 30;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="totp-secret">Base32 Secret</ToolLabel><input className="tool-input" id="totp-secret" onChange={(event) => setSecret(event.target.value)} value={secret} /><p>仅支持标准 TOTP SHA-1、30 秒周期、6 位验证码；不生成二维码、不读取账号信息。</p>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>当前验证码</ToolLabel><div className="metric-grid"><div><strong style={{ letterSpacing: 4 }}>{code || "------"}</strong><span>本地计算 · {remaining}s 后刷新</span></div></div></div></div>;
}

function RelativeTool() {
  const [input, setInput] = useState("爸爸的妈妈");
  const result = useMemo(() => { try { return { value: resolveRelative(input) }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "称谓无法计算。" }; } }, [input]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="relative-input">称谓链</ToolLabel><input className="tool-input" id="relative-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>使用“爸爸的妈妈”或“爸爸→妈妈”的形式。当前内置常见家庭关系，未知组合会明确提示。</p></div><div className="tool-panel"><ToolLabel>结果</ToolLabel>{result.error ? <ToolError>{result.error}</ToolError> : <div className="result-box">{result.value}</div>}</div></div>;
}

function PurineTool() {
  const [query, setQuery] = useState("");
  const [selectedName, setSelectedName] = useState(PURINE_FOODS[0].name);
  const [grams, setGrams] = useState(100);
  const foods = useMemo(() => searchPurineFoods(query), [query]);
  const selected = PURINE_FOODS.find((food) => food.name === selectedName) ?? foods[0] ?? PURINE_FOODS[0];
  const intake = estimatePurineIntake([{ food: selected, grams }]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="purine-search">搜索食物</ToolLabel><input className="tool-input" id="purine-search" onChange={(event) => setQuery(event.target.value)} placeholder="例如：鸡蛋、海鲜" value={query} /><div className="match-list">{foods.map((food) => <button className="match-item" key={food.name} onClick={() => setSelectedName(food.name)} type="button"><strong>{food.name}</strong> · {food.mg} mg/100g · {food.category}嘌呤</button>)}</div><p>内置示例数据用于估算，不替代医生或营养师的饮食建议。</p></div><div className="tool-panel"><ToolLabel>摄入估算</ToolLabel><div className="key-value-list"><div><span>食物</span><strong>{selected.name}</strong></div><div><span>每 100g</span><strong>{selected.mg} mg</strong></div><div><span>份量</span><input className="tool-input" min={0} onChange={(event) => setGrams(Number(event.target.value) || 0)} type="number" value={grams} /></div><div><span>本份估算</span><strong>{intake.toFixed(1)} mg</strong></div></div><p>{selected.tip}</p></div></div>;
}

function DeadPixelTool() {
  const [color, setColor] = useState("#000000");
  const [markers, setMarkers] = useState<Array<{ x: number; y: number }>>([]);
  const [active, setActive] = useState(false);
  return <div className="tool-panel"><ToolLabel htmlFor="dead-pixel-color">检测颜色</ToolLabel><select className="tool-select" id="dead-pixel-color" onChange={(event) => setColor(event.target.value)} value={color}><option value="#000000">黑</option><option value="#ffffff">白</option><option value="#ff0000">红</option><option value="#00ff00">绿</option><option value="#0000ff">蓝</option></select><div className="tool-actions"><button className="primary-button" onClick={() => setActive(true)} type="button">开始检测</button><button className="secondary-button" onClick={() => { setActive(false); setMarkers([]); }} type="button">退出 / 清除标记</button></div><p>检测画面会覆盖当前页面；在异常像素处点击即可标记，浏览器不会自动判断硬件坏点。</p>{active && <div aria-label="坏点检测画面" onClick={(event) => setMarkers((current) => [...current, { x: event.clientX, y: event.clientY }])} role="application" style={{ background: color, color: color === "#ffffff" ? "#111827" : "#ffffff", inset: 0, position: "fixed", zIndex: 1000 }}><button aria-label="退出坏点检测" onClick={(event) => { event.stopPropagation(); setActive(false); }} style={{ background: "rgba(255,255,255,.85)", border: 0, borderRadius: 6, color: "#111827", cursor: "pointer", left: 16, padding: "8px 12px", position: "absolute", top: 16 }} type="button">退出检测</button>{markers.map((marker, index) => <span key={`${marker.x}-${marker.y}-${index}`} style={{ background: "#ff00aa", border: "2px solid #fff", borderRadius: "50%", height: 14, left: marker.x - 7, position: "absolute", top: marker.y - 7, width: 14 }} />)}</div>}</div>;
}

interface StickyNote { id: number; text: string; x: number; y: number; color: string }

function StickyBoardTool() {
  const [notes, setNotes] = useState<StickyNote[]>([{ id: 1, text: "拖动我", x: 24, y: 24, color: "#fff4b8" }]);
  const [text, setText] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);
  const addNote = () => { const value = text.trim(); if (!value) return; setNotes((current) => [...current, { id: Date.now(), text: value, x: 24 + current.length * 18, y: 24 + current.length * 16, color: ["#fff4b8", "#c9f7df", "#dbeafe"][current.length % 3] }]); setText(""); };
  const moveNote = (event: React.DragEvent<HTMLDivElement>, id: number) => { event.preventDefault(); const board = boardRef.current; if (!board) return; const rect = board.getBoundingClientRect(); setNotes((current) => current.map((note) => note.id === id ? { ...note, x: Math.max(0, event.clientX - rect.left - 60), y: Math.max(0, event.clientY - rect.top - 30) } : note)); };
  return <div className="tool-panel"><ToolLabel htmlFor="sticky-input">新便签</ToolLabel><div className="tool-actions"><input className="tool-input" id="sticky-input" onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") addNote(); }} placeholder="写下一个想法" value={text} /><button className="primary-button" onClick={addNote} type="button">添加</button></div><p>便签只存在当前页面；刷新后清空，拖动位置不会上传。</p><div aria-label="便签墙" onDragOver={(event) => event.preventDefault()} ref={boardRef} style={{ background: "linear-gradient(135deg,#5d4037,#8d6e63)", borderRadius: 12, minHeight: 360, overflow: "hidden", position: "relative" }} role="application">{notes.map((note) => <div draggable key={note.id} onDragEnd={(event) => moveNote(event, note.id)} style={{ background: note.color, boxShadow: "0 8px 18px #0003", color: "#243047", cursor: "grab", left: note.x, padding: 14, position: "absolute", top: note.y, transform: `rotate(${(note.id % 5) - 2}deg)`, width: 140 }}><button aria-label={`删除便签 ${note.text}`} onClick={() => setNotes((current) => current.filter((item) => item.id !== note.id))} style={{ background: "transparent", border: 0, color: "#64748b", cursor: "pointer", float: "right" }} type="button">×</button><span>{note.text}</span></div>)}</div></div>;
}

function WhiteboardTool() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [color, setColor] = useState("#1768ee");
  const [download, setDownload] = useState<Blob | null>(null);
  const point = (event: React.PointerEvent<HTMLCanvasElement>) => { const canvas = canvasRef.current; if (!canvas) return null; const rect = canvas.getBoundingClientRect(); return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height }; };
  const start = (event: React.PointerEvent<HTMLCanvasElement>) => { const canvas = canvasRef.current; const position = point(event); if (!canvas || !position) return; canvas.setPointerCapture(event.pointerId); const context = canvas.getContext("2d"); if (!context) return; context.beginPath(); context.moveTo(position.x, position.y); context.strokeStyle = color; context.lineWidth = 4; context.lineCap = "round"; setDrawing(true); };
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing) return; const position = point(event); const canvas = canvasRef.current; const context = canvas?.getContext("2d"); if (!position || !context) return; context.lineTo(position.x, position.y); context.stroke(); };
  const clear = () => { const canvas = canvasRef.current; const context = canvas?.getContext("2d"); if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height); setDownload(null); };
  const save = async () => { const canvas = canvasRef.current; if (canvas) setDownload(await canvasToBlob(canvas, "image/png")); };
  return <div className="tool-panel"><div className="tool-actions"><ToolLabel htmlFor="whiteboard-color">画笔颜色</ToolLabel><input id="whiteboard-color" onChange={(event) => setColor(event.target.value)} type="color" value={color} /><button className="secondary-button" onClick={clear} type="button">清空</button><button className="primary-button" onClick={save} type="button">生成 PNG</button><DownloadButton blob={download} filename="whiteboard.png" /></div><canvas aria-label="本地白板" height={420} onPointerDown={start} onPointerMove={move} onPointerUp={() => setDrawing(false)} ref={canvasRef} style={{ background: "#fff", border: "1px solid var(--line-strong)", borderRadius: 10, cursor: "crosshair", display: "block", height: "min(420px, 60vw)", marginTop: 12, touchAction: "none", width: "100%" }} width={900} /></div>;
}

function PhotoCollageTool({ mode }: { mode: "collage" | "qr" | "comic" }) {
  const [files, setFiles] = useState<File[]>([]);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const generate = async () => {
    if (!files.length) { setError("请先选择图片。 "); return; }
    try {
      const images = await Promise.all(files.slice(0, mode === "qr" ? 2 : 9).map(loadImage));
      const columns = mode === "qr" ? images.length : mode === "comic" ? 1 : Math.min(3, images.length);
      const cellWidth = 320;
      const cellHeight = 240;
      const canvas = document.createElement("canvas");
      canvas.width = columns * cellWidth; canvas.height = Math.ceil(images.length / columns) * cellHeight;
      const context = canvas.getContext("2d"); if (!context) throw new Error("当前浏览器无法创建画布。 ");
      context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height);
      images.forEach((image, index) => { const scale = Math.min((cellWidth - 20) / image.naturalWidth, (cellHeight - 20) / image.naturalHeight); const width = image.naturalWidth * scale; const height = image.naturalHeight * scale; const x = index % columns * cellWidth + (cellWidth - width) / 2; const y = Math.floor(index / columns) * cellHeight + (cellHeight - height) / 2; context.drawImage(image, x, y, width, height); });
      const nextBlob = await canvasToBlob(canvas, "image/png");
      if (preview) URL.revokeObjectURL(preview);
      setBlob(nextBlob); setPreview(URL.createObjectURL(nextBlob)); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "图片合成失败。 "); }
  };
  const label = mode === "qr" ? "二维码合并图" : mode === "comic" ? "漫画长图" : "拼图";
  const filename = mode === "qr" ? "pay-qr-merge.png" : mode === "comic" ? "comic-pack.png" : "photo-collage.png";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>本地图片</ToolLabel><FilePicker accept="image/*" multiple onChange={setFiles} label={mode === "qr" ? "选择两张二维码图片" : mode === "comic" ? "选择漫画图片" : "选择最多九张图片"} /><p>当前工具只做图片排版，不读取或上传二维码内容；付款前请自行核对收款方。</p>{files.length > 0 && <ToolSuccess>已选择 {files.length} 个文件。</ToolSuccess>}<button className="primary-button" onClick={generate} type="button">生成{label}</button>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>预览</ToolLabel>{preview ? <img alt="本地合成结果" src={preview} style={{ maxWidth: "100%", borderRadius: 8 }} /> : <div className="result-box muted">选择图片并生成后预览。</div>}<div className="tool-actions"><DownloadButton blob={blob} filename={filename} /></div></div></div>;
}

function IdPhotoTool() {
  const [file, setFile] = useState<File | null>(null);
  const [background, setBackground] = useState("#4388d8");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const generate = async () => {
    if (!file) { setError("请先选择照片。 "); return; }
    try {
      const image = await loadImage(file);
      const canvas = document.createElement("canvas"); canvas.width = 295; canvas.height = 413;
      const context = canvas.getContext("2d"); if (!context) throw new Error("当前浏览器无法创建画布。 ");
      context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
      const width = image.naturalWidth * scale; const height = image.naturalHeight * scale;
      context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      const nextBlob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      if (preview) URL.revokeObjectURL(preview);
      setBlob(nextBlob); setPreview(URL.createObjectURL(nextBlob)); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "证件照生成失败。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>照片</ToolLabel><FilePicker accept="image/*" onChange={(files) => setFile(files[0] ?? null)} label="选择本地人像照片" /><ToolLabel htmlFor="id-photo-background">背景色</ToolLabel><select className="tool-select" id="id-photo-background" onChange={(event) => setBackground(event.target.value)} value={background}><option value="#4388d8">蓝底</option><option value="#ffffff">白底</option><option value="#e83f3f">红底</option></select><button className="primary-button" onClick={generate} type="button">生成一寸比例照片</button><p>这是等比裁切和纯色铺底，不包含人像抠图、合规尺寸审核或证件照真实性判断。</p>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>预览</ToolLabel>{preview ? <img alt="证件照预览" src={preview} style={{ maxWidth: 220, width: "100%" }} /> : <div className="result-box muted">生成后显示 295×413 像素预览。</div>}<div className="tool-actions"><DownloadButton blob={blob} filename="id-photo.jpg" /></div></div></div>;
}

function FileRenameTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [prefix, setPrefix] = useState("");
  const [start, setStart] = useState(1);
  const renamed = useMemo(() => files.map((file, index) => { const extension = file.name.includes(".") ? `.${file.name.split(".").pop()}` : ""; const base = extension ? file.name.slice(0, -extension.length) : file.name; const replaced = find ? base.split(find).join(replace) : base; return { original: file.name, name: `${prefix}${String(start + index).padStart(3, "0")}_${replaced}${extension}` }; }), [files, find, prefix, replace, start]);
  const manifest = renamed.map((item) => `${item.original}\t→\t${item.name}`).join("\n");
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel>文件</ToolLabel><FilePicker multiple onChange={setFiles} label="选择多个本地文件" /><ToolLabel htmlFor="rename-find">查找</ToolLabel><input className="tool-input" id="rename-find" onChange={(event) => setFind(event.target.value)} value={find} /><ToolLabel htmlFor="rename-replace">替换</ToolLabel><input className="tool-input" id="rename-replace" onChange={(event) => setReplace(event.target.value)} value={replace} /><ToolLabel htmlFor="rename-prefix">前缀</ToolLabel><input className="tool-input" id="rename-prefix" onChange={(event) => setPrefix(event.target.value)} value={prefix} /><ToolLabel htmlFor="rename-start">起始序号</ToolLabel><input className="tool-input" id="rename-start" min={0} onChange={(event) => setStart(Number(event.target.value) || 0)} type="number" value={start} /><p>浏览器不会直接改写你的磁盘文件；这里提供实时重命名预览和可下载清单。</p></div><div className="tool-panel"><ToolLabel>预览</ToolLabel>{manifest ? <pre className="result-box">{manifest}</pre> : <div className="result-box muted">选择文件后显示重命名结果。</div>}<button className="secondary-button" disabled={!manifest} onClick={() => downloadBlob(new Blob([manifest], { type: "text/plain;charset=utf-8" }), "rename-manifest.txt")} type="button">下载重命名清单</button></div></div>;
}

function SvgEditTool() {
  const [source, setSource] = useState('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" rx="24" fill="#1768ee"/><circle cx="160" cy="90" r="48" fill="#fff"/></svg>');
  const result = useMemo(() => { try { return { value: sanitizeSvgMarkup(source) }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "SVG 无效。" }; } }, [source]);
  const blob = result.value ? new Blob([result.value], { type: "image/svg+xml;charset=utf-8" }) : null;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="svg-source">SVG 源码</ToolLabel><textarea className="tool-textarea" id="svg-source" onChange={(event) => setSource(event.target.value)} value={source} /><p>预览前会移除 script、事件属性和 javascript: 链接；不会执行输入 SVG 中的脚本。</p>{result.error && <ToolError>{result.error}</ToolError>}<div className="tool-actions"><CopyButton text={result.value ?? ""} /><DownloadButton blob={blob} filename="edited.svg" /></div></div><div className="tool-panel"><ToolLabel>安全预览</ToolLabel>{result.value ? <div style={{ background: "#fff", borderRadius: 10, padding: 12 }} dangerouslySetInnerHTML={{ __html: result.value }} /> : <div className="result-box muted">修正 SVG 后显示预览。</div>}</div></div>;
}

function MermaidTool() {
  const [source, setSource] = useState("graph TD\nA[开始] --> B[处理]\nB --> C[结束]");
  const result = useMemo(() => { try { return { value: renderSimpleMermaidSvg(source) }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "Mermaid 语法无法预览。" }; } }, [source]);
  const blob = result.value ? new Blob([result.value], { type: "image/svg+xml;charset=utf-8" }) : null;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="mermaid-source">Mermaid DSL</ToolLabel><textarea className="tool-textarea" id="mermaid-source" onChange={(event) => setSource(event.target.value)} value={source} /><p>当前提供常见 flowchart A[节点] --&gt; B[节点] 的本地预览；时序图、类图等复杂语法会提示不支持。</p></div><div className="tool-panel"><ToolLabel>预览</ToolLabel>{result.error ? <ToolError>{result.error}</ToolError> : <div style={{ background: "#fff", borderRadius: 10, overflow: "auto", padding: 8 }} dangerouslySetInnerHTML={{ __html: result.value ?? "" }} />}<div className="tool-actions"><DownloadButton blob={blob} filename="mermaid.svg" /></div></div></div>;
}

function MarkmapTool() {
  const [source, setSource] = useState("# 在线工具箱\n## 开发工具\n- JSON\n- JWT\n## 生活工具\n- 计时器");
  const result = useMemo(() => { try { return { value: renderMindMapSvg(source) }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "思维导图无法预览。" }; } }, [source]);
  const blob = result.value ? new Blob([result.value], { type: "image/svg+xml;charset=utf-8" }) : null;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="markmap-source">Markdown 大纲</ToolLabel><textarea className="tool-textarea" id="markmap-source" onChange={(event) => setSource(event.target.value)} value={source} /><p>输入标题或列表即可生成本地 SVG 大纲；当前是轻量树形预览，没有远程渲染和动态折叠。</p></div><div className="tool-panel"><ToolLabel>预览</ToolLabel>{result.error ? <ToolError>{result.error}</ToolError> : <div style={{ background: "#fff", borderRadius: 10, overflow: "auto", padding: 8 }} dangerouslySetInnerHTML={{ __html: result.value ?? "" }} />}<div className="tool-actions"><DownloadButton blob={blob} filename="mindmap.svg" /></div></div></div>;
}

function latexToPlainPreview(input: string): string {
  return input.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/gu, "($1) / ($2)").replace(/\\sqrt\{([^{}]*)\}/gu, "√($1)").replace(/\\sum/gu, "Σ").replace(/\\int/gu, "∫").replace(/\\alpha/gu, "α").replace(/\\beta/gu, "β").replace(/\\times/gu, "×").replace(/\\cdot/gu, "·").replace(/\^\{([^{}]*)\}/gu, "^($1)").replace(/_\{([^{}]*)\}/gu, "_($1)");
}

function LatexMathTool() {
  const [source, setSource] = useState("\\frac{a^2+b^2}{c^2} = 1");
  const preview = useMemo(() => latexToPlainPreview(source), [source]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="latex-source">LaTeX</ToolLabel><textarea className="tool-textarea" id="latex-source" onChange={(event) => setSource(event.target.value)} value={source} /><p>本地轻量预览支持常见分式、根号、积分、求和与希腊字母；完整 KaTeX/MathML 排版尚未接入。</p></div><div className="tool-panel"><ToolLabel>预览</ToolLabel><div className="result-box" style={{ fontFamily: "Georgia, serif", fontSize: 24, whiteSpace: "pre-wrap" }}>{preview}</div><div className="tool-actions"><CopyButton text={source} /></div></div></div>;
}

function ResumeTool() {
  const [source, setSource] = useState("name: Ada Lovelace\nrole: Frontend Engineer\nemail: ada@example.com\nsummary: 构建可靠的浏览器本地工具。");
  const result = useMemo(() => { try { return { value: JSON.parse(simpleYamlToJson(source)) as Record<string, unknown> }; } catch (cause) { return { error: cause instanceof Error ? cause.message : "简历内容无法解析。" }; } }, [source]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="resume-source">简历 YAML（扁平字段）</ToolLabel><textarea className="tool-textarea" id="resume-source" onChange={(event) => setSource(event.target.value)} value={source} /><button className="secondary-button" onClick={() => window.print()} type="button">打印 / 保存为 PDF</button>{result.error && <ToolError>{result.error}</ToolError>}</div><div className="tool-panel"><ToolLabel>A4 预览</ToolLabel>{result.value ? <article style={{ background: "#fff", color: "#1f2937", minHeight: 360, padding: 28 }}><h2>{String(result.value.name ?? "未命名")}</h2><p>{String(result.value.role ?? "")}</p><hr />{Object.entries(result.value).filter(([key]) => !["name", "role"].includes(key)).map(([key, value]) => <p key={key}><strong>{key}</strong>：{String(value)}</p>)}</article> : <div className="result-box muted">修正 YAML 后显示简历。</div>}</div></div>;
}

function VocabTestTool() {
  const words = useMemo(() => COCA_SAMPLE.filter((word) => word.word.length > 2).slice(0, 5), []);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const answer = (known: boolean) => { if (known) setScore((value) => value + 1); if (index + 1 >= words.length) setFinished(true); else setIndex((value) => value + 1); };
  const word = words[index];
  return <div className="tool-panel"><ToolLabel>本地样本词汇测试</ToolLabel>{finished ? <><ToolSuccess>完成：{score} / {words.length} 个样本词自评掌握。</ToolSuccess><button className="secondary-button" onClick={() => { setIndex(0); setScore(0); setFinished(false); }} type="button">重新测试</button></> : word ? <><div className="result-box" style={{ fontSize: 28, textAlign: "center" }}>{word.word}</div><p>你认识这个词吗？词库只内置少量示例，不能替代完整 COCA 词频测试。</p><div className="tool-actions"><button className="primary-button" onClick={() => answer(true)} type="button">认识</button><button className="secondary-button" onClick={() => answer(false)} type="button">不认识</button></div></> : <ToolError>没有可测试词。</ToolError>}</div>;
}

function CocaRankTool() {
  const [input, setInput] = useState("algorithm");
  const result = searchCocaWord(input);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="coca-rank-input">英文单词</ToolLabel><input className="tool-input" id="coca-rank-input" onChange={(event) => setInput(event.target.value)} value={input} /><p>当前是离线演示词表，未联网查询第三方词典。</p></div><div className="tool-panel"><ToolLabel>查询结果</ToolLabel>{result ? <div className="key-value-list"><div><span>单词</span><strong>{result.word}</strong></div><div><span>示例排名</span><strong>{result.rank}</strong></div><div><span>等级</span><strong>{result.level}</strong></div><div><span>释义</span><strong>{result.meaning}</strong></div></div> : <ToolError>当前离线样本中没有这个词。</ToolError>}</div></div>;
}

function CocaTextTool() {
  const [input, setInput] = useState("The browser keeps the tool input local.");
  const result = useMemo(() => analyzeCocaText(input), [input]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="coca-text-input">英文文章</ToolLabel><textarea className="tool-textarea" id="coca-text-input" onChange={(event) => setInput(event.target.value)} value={input} /></div><div className="tool-panel"><ToolLabel>离线估算</ToolLabel><div className="metric-grid"><div><strong>{result.total}</strong><span>词数</span></div><div><strong>{Math.round(result.coverage * 100)}%</strong><span>样本覆盖率</span></div><div><strong>{result.unknown.length}</strong><span>未命中样本</span></div></div><p>未命中：{result.unknown.join(", ") || "无"}</p><p>这是小型内置词表的透明估算，不是完整 COCA 难度评级。</p></div></div>;
}

function CocaListTool() {
  const output = COCA_SAMPLE.map((word) => `${word.word}\t${word.rank}\t${word.level}\t${word.meaning}`).join("\n");
  return <div className="tool-panel"><ToolLabel>离线示例词表</ToolLabel><pre className="result-box">{output}</pre><div className="tool-actions"><CopyButton text={output} /><button className="secondary-button" onClick={() => downloadBlob(new Blob([output], { type: "text/plain;charset=utf-8" }), "coca-sample.txt")} type="button">下载 TXT</button></div><p>目标站公开目录描述了大词库；本地版本先提供可验证的小样本和隐私边界。</p></div>;
}
