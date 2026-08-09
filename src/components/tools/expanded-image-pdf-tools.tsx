"use client";

/* Object URLs are created from local Blobs/Files; next/image cannot optimize them. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, FilePdf, ImageSquare, Plus, Trash } from "@phosphor-icons/react";
import {
  calculateLongImageLayout,
  complementaryPalette,
  contrastRatio,
  createGridCells,
  createPlaceholderSvg,
  formatPageNumber,
  getCenteredCropRect,
  getRotatedDimensions,
  parseAspectRatio,
  parseColor,
  rgbToCss,
  rgbToHex,
  rgbToHsl,
  textToDataUri,
  type PageNumberFormat,
  wcagContrastLabel,
} from "@/lib/expanded-image-pdf-utils";
import {
  canvasToBlob,
  CopyButton,
  DownloadButton,
  FilePicker,
  formatFileName,
  loadImage,
  ToolError,
  ToolLabel,
  ToolSuccess,
} from "./shared";

type ImageBlobOutput = {
  blob: Blob;
  filename: string;
};

type TileOutput = ImageBlobOutput & {
  id: string;
  sourceName: string;
  index: number;
};

type GridPreset = {
  label: string;
  columns: number;
  rows: number;
};

const GRID_PRESETS: Record<string, GridPreset> = {
  "3x3": { label: "3 × 3（九宫格）", columns: 3, rows: 3 },
  "3x2": { label: "3 × 2（6 格）", columns: 3, rows: 2 },
  "2x2": { label: "2 × 2（4 格）", columns: 2, rows: 2 },
};

const ASPECT_PRESETS: Record<string, number | null> = {
  free: null,
  "1:1": 1,
  "4:3": 4 / 3,
  "16:9": 16 / 9,
  "3:4": 3 / 4,
  "9:16": 9 / 16,
};

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

function fileSizeLabel(file: Blob): string {
  if (file.size < 1024) return `${file.size} B`;
  if (file.size < 1024 * 1024) return `${Math.round(file.size / 1024)} KB`;
  return `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
}

function useObjectUrl(blob: Blob | null): string {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      const timer = window.setTimeout(() => setUrl(""), 0);
      return () => window.clearTimeout(timer);
    }
    const nextUrl = URL.createObjectURL(blob);
    const timer = window.setTimeout(() => setUrl(nextUrl), 0);
    return () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(nextUrl);
    };
  }, [blob]);
  return url;
}

function ImageFilePreview({ file, alt }: { file: File | null; alt: string }) {
  const url = useObjectUrl(file);
  if (!file || !url) return <div className="result-box muted">选择图片后，这里会显示本地预览。</div>;
  return <img alt={alt} src={url} style={{ display: "block", width: "100%", maxHeight: 300, objectFit: "contain", background: "#fff", borderRadius: 8 }} />;
}

function ImageResult({ output, alt = "生成的图片预览" }: { output: ImageBlobOutput | null; alt?: string }) {
  const url = useObjectUrl(output?.blob ?? null);
  if (!output) return <div className="result-box muted">执行处理后，结果预览会显示在这里。</div>;
  return (
    <div>
      <div className="file-info"><strong>{output.filename}</strong><span>{fileSizeLabel(output.blob)}</span></div>
      {url ? <img alt={alt} src={url} style={{ display: "block", width: "100%", maxHeight: 360, objectFit: "contain", marginTop: 12, background: "#fff", borderRadius: 8 }} /> : <div className="result-box muted">正在准备本地预览……</div>}
      <div className="tool-actions"><DownloadButton blob={output.blob} filename={output.filename} /></div>
    </div>
  );
}

function PdfResult({ output, filename }: { output: Blob | null; filename: string }) {
  const url = useObjectUrl(output);
  return (
    <div>
      {url ? <iframe aria-label="生成的 PDF 预览" src={url} style={{ display: "block", width: "100%", minHeight: 360, border: "1px solid var(--line)", borderRadius: 8, background: "#fff" }} title="生成的 PDF 预览" /> : <div className="result-box muted"><FilePdf size={26} />选择文件并执行处理后，PDF 预览会显示在这里。</div>}
      <div className="tool-actions"><DownloadButton blob={output} filename={filename} /></div>
    </div>
  );
}

function LocalNotice({ children }: { children: React.ReactNode }) {
  return <div className="tool-capability-notice"><strong>浏览器本地处理</strong><span>{children}</span></div>;
}

function FileRows({ files, onRemove, onMove }: { files: File[]; onRemove: (index: number) => void; onMove?: (index: number, direction: -1 | 1) => void }) {
  if (files.length === 0) return null;
  return (
    <div className="drop-file-list">
      {files.map((file, index) => (
        <div className="drop-file-row" key={`${file.name}-${file.lastModified}-${index}`}>
          <strong>{index + 1}. {file.name}</strong>
          <span>{fileSizeLabel(file)}</span>
          {onMove && <><button aria-label={`上移 ${file.name}`} disabled={index === 0} onClick={() => onMove(index, -1)} type="button"><ArrowUp size={15} /></button><button aria-label={`下移 ${file.name}`} disabled={index === files.length - 1} onClick={() => onMove(index, 1)} type="button"><ArrowDown size={15} /></button></>}
          <button aria-label={`移除 ${file.name}`} onClick={() => onRemove(index)} type="button"><Trash size={15} /></button>
        </div>
      ))}
    </div>
  );
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const nextIndex = index + direction;
  if (index < 0 || index >= items.length || nextIndex < 0 || nextIndex >= items.length) return items;
  const next = [...items];
  [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
  return next;
}

async function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("当前浏览器无法读取生成结果。"));
    reader.onerror = () => reject(new Error("当前浏览器无法读取生成结果。"));
    reader.readAsDataURL(blob);
  });
}

function canvasColor(value: string): string {
  return rgbToCss(parseColor(value), true);
}

async function renderCroppedImage(file: File, aspectRatio: number | null, rotation: number, flipX: boolean, flipY: boolean, circle: boolean): Promise<Blob> {
  const image = await loadImage(file);
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const rotatedSize = getRotatedDimensions(imageWidth, imageHeight, rotation);
  const staging = document.createElement("canvas");
  staging.width = Math.max(1, Math.round(rotatedSize.width));
  staging.height = Math.max(1, Math.round(rotatedSize.height));
  const stagingContext = staging.getContext("2d");
  if (!stagingContext) throw new Error("当前浏览器不支持 Canvas 图片处理，请更换浏览器后重试。 ");
  stagingContext.translate(staging.width / 2, staging.height / 2);
  stagingContext.rotate(rotation * Math.PI / 180);
  stagingContext.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  stagingContext.drawImage(image, -imageWidth / 2, -imageHeight / 2, imageWidth, imageHeight);

  const rect = getCenteredCropRect(staging.width, staging.height, circle ? 1 : aspectRatio);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(rect.width));
  canvas.height = Math.max(1, Math.round(rect.height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持 Canvas 图片处理，请更换浏览器后重试。 ");
  if (circle) {
    const radius = Math.min(canvas.width, canvas.height) / 2;
    context.beginPath();
    context.arc(canvas.width / 2, canvas.height / 2, radius, 0, Math.PI * 2);
    context.clip();
  }
  context.drawImage(staging, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
  return canvasToBlob(canvas, "image/png");
}

async function renderTextWatermark(file: File, options: { text: string; color: string; opacity: number; fontSize: number; angle: number; repeat: boolean }): Promise<Blob> {
  const image = await loadImage(file);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持 Canvas 图片处理，请更换浏览器后重试。 ");
  context.drawImage(image, 0, 0, width, height);
  context.save();
  context.fillStyle = canvasColor(options.color);
  context.globalAlpha = Math.min(1, Math.max(0.05, options.opacity));
  context.font = `${Math.max(8, Math.round(options.fontSize))}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const angle = options.angle * Math.PI / 180;
  if (options.repeat) {
    const textWidth = Math.max(100, context.measureText(options.text).width + options.fontSize * 2);
    const diagonal = Math.sqrt(width ** 2 + height ** 2);
    for (let x = -diagonal; x < width + diagonal; x += textWidth) {
      for (let y = -diagonal; y < height + diagonal; y += Math.max(80, options.fontSize * 4)) {
        context.save();
        context.translate(x, y);
        context.rotate(angle);
        context.fillText(options.text, 0, 0);
        context.restore();
      }
    }
  } else {
    context.translate(width / 2, height / 2);
    context.rotate(angle);
    context.fillText(options.text, 0, 0);
  }
  context.restore();
  return canvasToBlob(canvas, "image/png");
}

async function renderPlaceholderPng(width: number, height: number, background: string, foreground: string, text: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持 Canvas 图片处理，请更换浏览器后重试。 ");
  context.fillStyle = canvasColor(background);
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = canvasColor(foreground);
  context.font = `${Math.max(12, Math.round(Math.min(width, height) / 8))}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const lines = text.split(/\r?\n/u);
  const lineHeight = Math.max(16, Math.round(Math.min(width, height) / 7));
  const firstLineY = height / 2 - (lines.length - 1) * lineHeight / 2;
  lines.forEach((line, index) => context.fillText(line, width / 2, firstLineY + index * lineHeight));
  return canvasToBlob(canvas, "image/png");
}

function ImageCropTool() {
  const [file, setFile] = useState<File | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [aspectPreset, setAspectPreset] = useState("free");
  const [customAspect, setCustomAspect] = useState("4:3");
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [circle, setCircle] = useState(false);
  const [output, setOutput] = useState<ImageBlobOutput | null>(null);
  const [error, setError] = useState("");

  const selectFile = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    try {
      const image = await loadImage(next);
      setFile(next);
      setDimensions({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });
      setOutput(null);
      setError("");
    } catch (cause) {
      setFile(null);
      setError(errorMessage(cause, "无法读取图片，请确认文件没有损坏。 "));
    }
  };

  const run = async () => {
    if (!file) {
      setError("请先选择一张图片。 ");
      return;
    }
    try {
      const aspectRatio = aspectPreset === "custom" ? parseAspectRatio(customAspect) : ASPECT_PRESETS[aspectPreset] ?? null;
      const blob = await renderCroppedImage(file, aspectRatio, rotation, flipX, flipY, circle);
      setOutput({ blob, filename: formatFileName(file.name, circle ? "circle.png" : "cropped.png") });
      setError("");
    } catch (cause) {
      setOutput(null);
      setError(errorMessage(cause, "图片裁剪失败，请调整参数后重试。 "));
    }
  };

  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <LocalNotice>裁剪、旋转和翻转都在当前设备的 Canvas 中执行；原图不会上传。</LocalNotice>
        <FilePicker accept="image/*" label={file ? "重新选择图片" : "选择要裁剪的图片"} onChange={selectFile} />
        {file && <div className="file-info"><strong>{file.name}</strong><span>{dimensions.width} × {dimensions.height}</span></div>}
        <div style={{ marginTop: 14 }}><ToolLabel htmlFor="crop-aspect">裁剪比例</ToolLabel><select className="tool-select" id="crop-aspect" onChange={(event) => setAspectPreset(event.target.value)} value={aspectPreset}><option value="free">自由比例（完整画面）</option><option value="1:1">1:1</option><option value="4:3">4:3</option><option value="16:9">16:9</option><option value="3:4">3:4</option><option value="9:16">9:16</option><option value="custom">自定义</option></select></div>
        {aspectPreset === "custom" && <div style={{ marginTop: 12 }}><ToolLabel htmlFor="crop-custom-aspect">自定义比例</ToolLabel><input className="tool-input" id="crop-custom-aspect" onChange={(event) => setCustomAspect(event.target.value)} placeholder="例如 5:4" value={customAspect} /></div>}
        <div className="field-grid" style={{ marginTop: 12 }}><div><ToolLabel htmlFor="crop-rotation">旋转</ToolLabel><select className="tool-select" id="crop-rotation" onChange={(event) => setRotation(Number(event.target.value))} value={rotation}><option value={0}>0°</option><option value={90}>90°</option><option value={180}>180°</option><option value={270}>270°</option></select></div><div><ToolLabel htmlFor="crop-circle">形状</ToolLabel><select className="tool-select" id="crop-circle" onChange={(event) => setCircle(event.target.value === "circle")} value={circle ? "circle" : "rectangle"}><option value="rectangle">矩形</option><option value="circle">圆形（自动 1:1）</option></select></div></div>
        <div className="tool-actions"><button aria-pressed={flipX} className="secondary-button" onClick={() => setFlipX((value) => !value)} type="button">{flipX ? "已水平翻转" : "水平翻转"}</button><button aria-pressed={flipY} className="secondary-button" onClick={() => setFlipY((value) => !value)} type="button">{flipY ? "已垂直翻转" : "垂直翻转"}</button></div>
        <div className="tool-actions"><button className="primary-button" onClick={run} type="button"><ImageSquare size={16} /> 生成裁剪结果</button></div>
        {error && <ToolError>{error}</ToolError>}
      </div>
      <div className="tool-panel"><ToolLabel>原图预览</ToolLabel><ImageFilePreview alt="待裁剪的本地图片" file={file} /><div style={{ marginTop: 16 }}><ToolLabel>裁剪结果</ToolLabel><ImageResult output={output} alt="裁剪后的图片" /></div></div>
    </div>
  );
}

function PlaceholderTool() {
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(450);
  const [background, setBackground] = useState("#e8f1ff");
  const [foreground, setForeground] = useState("#1266f5");
  const [text, setText] = useState("图片占位图");
  const [format, setFormat] = useState<"svg" | "png">("svg");
  const [output, setOutput] = useState<ImageBlobOutput | null>(null);
  const [copyValue, setCopyValue] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const run = async () => {
    if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1) {
      setError("宽度和高度必须是大于 0 的整数。 ");
      return;
    }
    try {
      parseColor(background);
      parseColor(foreground);
      let blob: Blob;
      let dataUri: string;
      if (format === "svg") {
        const svg = createPlaceholderSvg({ width, height, background, foreground, text: text || " " });
        blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
        dataUri = textToDataUri(svg);
      } else {
        blob = await renderPlaceholderPng(width, height, background, foreground, text || " ");
        dataUri = await blobToDataUri(blob);
      }
      setOutput({ blob, filename: `placeholder.${format}` });
      setCopyValue(dataUri);
      setStatus("");
      setError("");
    } catch (cause) {
      setOutput(null);
      setCopyValue("");
      setError(errorMessage(cause, "占位图生成失败，请检查尺寸和颜色。 "));
    }
  };

  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <LocalNotice>占位图可以导出 SVG 或 PNG，也可以复制 data URI 直接粘贴到 HTML/CSS 中。</LocalNotice>
        <div className="field-grid"><div><ToolLabel htmlFor="placeholder-width">宽度（px）</ToolLabel><input className="tool-input" id="placeholder-width" min={1} onChange={(event) => setWidth(Number(event.target.value))} type="number" value={width} /></div><div><ToolLabel htmlFor="placeholder-height">高度（px）</ToolLabel><input className="tool-input" id="placeholder-height" min={1} onChange={(event) => setHeight(Number(event.target.value))} type="number" value={height} /></div></div>
        <div style={{ marginTop: 12 }}><ToolLabel htmlFor="placeholder-background">背景颜色（HEX/RGB/HSL）</ToolLabel><input className="tool-input" id="placeholder-background" onChange={(event) => setBackground(event.target.value)} value={background} /></div>
        <div style={{ marginTop: 12 }}><ToolLabel htmlFor="placeholder-foreground">文字颜色（HEX/RGB/HSL）</ToolLabel><input className="tool-input" id="placeholder-foreground" onChange={(event) => setForeground(event.target.value)} value={foreground} /></div>
        <div style={{ marginTop: 12 }}><ToolLabel htmlFor="placeholder-text">文字</ToolLabel><input className="tool-input" id="placeholder-text" onChange={(event) => setText(event.target.value)} value={text} /></div>
        <div style={{ marginTop: 12 }}><ToolLabel htmlFor="placeholder-format">输出格式</ToolLabel><select className="tool-select" id="placeholder-format" onChange={(event) => setFormat(event.target.value as "svg" | "png")} value={format}><option value="svg">SVG（可复制 data URI）</option><option value="png">PNG</option></select></div>
        <div className="tool-actions"><button className="primary-button" onClick={run} type="button"><Plus size={16} /> 生成占位图</button>{copyValue && <CopyButton onDone={() => setStatus("data URI 已复制到剪贴板。 ")} text={copyValue} />}</div>
        {status && <ToolSuccess>{status}</ToolSuccess>}
        {error && <ToolError>{error}</ToolError>}
      </div>
      <div className="tool-panel"><ToolLabel>生成结果</ToolLabel><ImageResult output={output} alt="生成的占位图" />{output && <p>复制按钮复制的是当前 {format.toUpperCase()} 结果的 data URI；输入和结果都不会离开浏览器。</p>}</div>
    </div>
  );
}

function ColorTool() {
  const [input, setInput] = useState("#1266f5");
  const [background, setBackground] = useState("#ffffff");
  const [status, setStatus] = useState("");
  const parsed = useMemo(() => {
    try {
      return { color: parseColor(input), error: "" };
    } catch (cause) {
      return { color: null, error: errorMessage(cause, "颜色格式无法解析。 ") };
    }
  }, [input]);
  const parsedBackground = useMemo(() => {
    try {
      return { color: parseColor(background), error: "" };
    } catch (cause) {
      return { color: null, error: errorMessage(cause, "对比色格式无法解析。 ") };
    }
  }, [background]);
  const hsl = parsed.color ? rgbToHsl(parsed.color) : null;
  const ratio = parsed.color && parsedBackground.color ? contrastRatio(parsed.color, parsedBackground.color) : null;
  const palette = parsed.color ? complementaryPalette(parsed.color) : [];
  const swatch = parsed.color ? rgbToCss(parsed.color, true) : "transparent";

  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <LocalNotice>支持 HEX、RGB/RGBA、HSL/HSLA 输入；对比度按 WCAG 相对亮度计算，不会上传颜色值。</LocalNotice>
        <div className="field-grid"><div><ToolLabel htmlFor="color-input">颜色值</ToolLabel><input className="tool-input" id="color-input" onChange={(event) => { setInput(event.target.value); setStatus(""); }} value={input} /></div><div><ToolLabel htmlFor="color-picker">快速取色</ToolLabel><input aria-label="选择颜色" id="color-picker" onChange={(event) => setInput(event.target.value)} type="color" value={parsed.color ? rgbToHex(parsed.color) : "#1266f5"} style={{ width: "100%", height: 40, padding: 3, border: "1px solid var(--line-strong)", borderRadius: 8, background: "var(--surface)" }} /></div></div>
        {parsed.error && <ToolError>{parsed.error}</ToolError>}
        <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 12 }}><span aria-label="当前颜色预览" style={{ display: "block", width: 58, height: 58, flex: "0 0 auto", background: swatch, border: "1px solid var(--line-strong)", borderRadius: 10 }} /><div><strong>{parsed.color ? rgbToHex(parsed.color) : "等待有效颜色"}</strong><p style={{ margin: "4px 0 0" }}>实时预览</p></div></div>
        <div className="tool-actions">{parsed.color && <><CopyButton onDone={() => setStatus("HEX 已复制。 ")} text={rgbToHex(parsed.color)} /><CopyButton onDone={() => setStatus("RGB 已复制。 ")} text={rgbToCss(parsed.color, true)} /></>}</div>
        {status && <ToolSuccess>{status}</ToolSuccess>}
      </div>
      <div className="tool-panel">
        <ToolLabel>颜色格式</ToolLabel>
        {parsed.color && hsl ? <div className="result-box"><div>HEX：{rgbToHex(parsed.color)}</div><div>RGB：{rgbToCss(parsed.color, true)}</div><div>HSL：hsl({Math.round(hsl.h)} {Math.round(hsl.s)}% {Math.round(hsl.l)}%)</div><div>Alpha：{Math.round(parsed.color.a * 100)}%</div></div> : <div className="result-box muted">输入有效颜色后，HEX/RGB/HSL 会显示在这里。</div>}
        <div style={{ marginTop: 14 }}><ToolLabel htmlFor="color-background">对比背景（HEX/RGB/HSL）</ToolLabel><input className="tool-input" id="color-background" onChange={(event) => setBackground(event.target.value)} value={background} /></div>
        {parsedBackground.error && <ToolError>{parsedBackground.error}</ToolError>}
        {ratio !== null && <div className="stats-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}><div className="stat-box"><strong>{ratio.toFixed(2)}:1</strong><span>对比度</span></div><div className="stat-box"><strong>{wcagContrastLabel(ratio)}</strong><span>WCAG</span></div></div>}
        {palette.length > 0 && <div style={{ marginTop: 14 }}><ToolLabel>配色参考</ToolLabel><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{palette.map((color) => <button aria-label={`复制颜色 ${color}`} key={color} onClick={() => { setInput(color); setStatus(`${color} 已设为当前颜色。 `); }} style={{ width: 42, height: 42, background: color, border: "1px solid var(--line-strong)", borderRadius: 8, cursor: "pointer" }} title={color} type="button" />)}</div></div>}
      </div>
    </div>
  );
}

function ImageWatermarkTool() {
  const [file, setFile] = useState<File | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [text, setText] = useState("仅供预览");
  const [color, setColor] = useState("#ffffff");
  const [opacity, setOpacity] = useState(0.25);
  const [fontSize, setFontSize] = useState(42);
  const [angle, setAngle] = useState(-25);
  const [repeat, setRepeat] = useState(true);
  const [output, setOutput] = useState<ImageBlobOutput | null>(null);
  const [error, setError] = useState("");

  const selectFile = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    try {
      const image = await loadImage(next);
      setFile(next);
      setDimensions({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });
      setOutput(null);
      setError("");
    } catch (cause) {
      setError(errorMessage(cause, "无法读取图片，请确认文件格式受浏览器支持。 "));
    }
  };

  const run = async () => {
    if (!file) {
      setError("请先选择一张图片。 ");
      return;
    }
    if (!text.trim()) {
      setError("请输入水印文字。 ");
      return;
    }
    try {
      parseColor(color);
      const blob = await renderTextWatermark(file, { text: text.trim(), color, opacity, fontSize, angle, repeat });
      setOutput({ blob, filename: formatFileName(file.name, "watermarked.png") });
      setError("");
    } catch (cause) {
      setOutput(null);
      setError(errorMessage(cause, "图片水印生成失败，请检查参数后重试。 "));
    }
  };

  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <LocalNotice>当前模块提供可靠的文字水印；没有伪造图片水印或无法验证的元数据能力。</LocalNotice>
        <FilePicker accept="image/*" label={file ? "重新选择图片" : "选择需要加水印的图片"} onChange={selectFile} />
        {file && <div className="file-info"><strong>{file.name}</strong><span>{dimensions.width} × {dimensions.height}</span></div>}
        <div style={{ marginTop: 12 }}><ToolLabel htmlFor="watermark-text">水印文字</ToolLabel><input className="tool-input" id="watermark-text" onChange={(event) => setText(event.target.value)} value={text} /></div>
        <div className="field-grid" style={{ marginTop: 12 }}><div><ToolLabel htmlFor="watermark-color">颜色</ToolLabel><input className="tool-input" id="watermark-color" onChange={(event) => setColor(event.target.value)} value={color} /></div><div><ToolLabel htmlFor="watermark-size">字号（px）</ToolLabel><input className="tool-input" id="watermark-size" min={8} onChange={(event) => setFontSize(Number(event.target.value))} type="number" value={fontSize} /></div></div>
        <ToolLabel htmlFor="watermark-opacity">透明度 <span className="range-value">{Math.round(opacity * 100)}%</span></ToolLabel><div className="range-row"><input id="watermark-opacity" max={0.8} min={0.05} onChange={(event) => setOpacity(Number(event.target.value))} step={0.01} type="range" value={opacity} /></div>
        <div className="field-grid" style={{ marginTop: 12 }}><div><ToolLabel htmlFor="watermark-angle">旋转角度</ToolLabel><input className="tool-input" id="watermark-angle" max={180} min={-180} onChange={(event) => setAngle(Number(event.target.value))} type="number" value={angle} /></div><div><ToolLabel htmlFor="watermark-repeat">铺满模式</ToolLabel><select className="tool-select" id="watermark-repeat" onChange={(event) => setRepeat(event.target.value === "repeat")} value={repeat ? "repeat" : "single"}><option value="repeat">斜向铺满</option><option value="single">居中单个</option></select></div></div>
        <div className="tool-actions"><button className="primary-button" onClick={run} type="button"><ImageSquare size={16} /> 生成文字水印</button></div>
        {error && <ToolError>{error}</ToolError>}
      </div>
      <div className="tool-panel"><ToolLabel>原图预览</ToolLabel><ImageFilePreview alt="待添加水印的本地图片" file={file} /><div style={{ marginTop: 16 }}><ToolLabel>水印结果</ToolLabel><ImageResult output={output} alt="带文字水印的图片" /></div></div>
    </div>
  );
}

function TileResults({ outputs }: { outputs: TileOutput[] }) {
  if (outputs.length === 0) return <div className="result-box muted">生成切片后，每个网格图片会在这里预览并可单独下载。</div>;
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>{outputs.map((output) => <TileResult key={output.id} output={output} />)}</div>;
}

function TileResult({ output }: { output: TileOutput }) {
  const url = useObjectUrl(output.blob);
  return <div className="tool-panel" style={{ padding: 9 }}><span style={{ display: "block", color: "var(--text-muted)", fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={output.sourceName}>{output.index}. {output.filename}</span>{url ? <img alt={`${output.sourceName} 第 ${output.index} 个切片`} src={url} style={{ display: "block", width: "100%", height: 120, objectFit: "contain", marginTop: 7, background: "#fff", borderRadius: 6 }} /> : <div style={{ height: 120 }} /> }<div className="tool-actions"><DownloadButton blob={output.blob} filename={output.filename} /></div></div>;
}

function GridCutTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [preset, setPreset] = useState("3x3");
  const [gap, setGap] = useState(0);
  const [outputs, setOutputs] = useState<TileOutput[]>([]);
  const [error, setError] = useState("");

  const run = async () => {
    if (files.length === 0) {
      setError("请至少选择一张图片。 ");
      return;
    }
    const selected = GRID_PRESETS[preset];
    try {
      const nextOutputs: TileOutput[] = [];
      for (const file of files) {
        const image = await loadImage(file);
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        const cells = createGridCells(width, height, selected.columns, selected.rows, gap);
        for (const cell of cells) {
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(cell.width));
          canvas.height = Math.max(1, Math.round(cell.height));
          const context = canvas.getContext("2d");
          if (!context) throw new Error("当前浏览器不支持 Canvas 图片处理，请更换浏览器后重试。 ");
          context.drawImage(image, cell.x, cell.y, cell.width, cell.height, 0, 0, canvas.width, canvas.height);
          nextOutputs.push({ blob: await canvasToBlob(canvas, "image/png"), filename: formatFileName(file.name, `part-${cell.index + 1}.png`), sourceName: file.name, index: cell.index + 1, id: `${file.name}-${file.lastModified}-${cell.index}` });
        }
      }
      setOutputs(nextOutputs);
      setError("");
    } catch (cause) {
      setOutputs([]);
      setError(errorMessage(cause, "九宫格切图失败，请确认图片和间距设置。 "));
    }
  };

  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <LocalNotice>支持一次选择多张图片；结果按图片顺序生成切片并逐张下载，不生成伪造的 ZIP 文件。</LocalNotice>
        <FilePicker accept="image/*" label="选择一张或多张图片" multiple onChange={(next) => { setFiles(next); setOutputs([]); setError(""); }} />
        <FileRows files={files} onRemove={(index) => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} />
        <div className="field-grid" style={{ marginTop: 12 }}><div><ToolLabel htmlFor="grid-preset">切图布局</ToolLabel><select className="tool-select" id="grid-preset" onChange={(event) => setPreset(event.target.value)} value={preset}>{Object.entries(GRID_PRESETS).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}</select></div><div><ToolLabel htmlFor="grid-gap">留白间距（px）</ToolLabel><input className="tool-input" id="grid-gap" min={0} onChange={(event) => setGap(Number(event.target.value))} type="number" value={gap} /></div></div>
        <div className="tool-actions"><button className="primary-button" onClick={run} type="button"><ImageSquare size={16} /> 生成切片</button></div>
        {error && <ToolError>{error}</ToolError>}
      </div>
      <div className="tool-panel"><ToolLabel>切片结果</ToolLabel><TileResults outputs={outputs} /></div>
    </div>
  );
}

function LongImageTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [direction, setDirection] = useState<"vertical" | "horizontal">("vertical");
  const [alignment, setAlignment] = useState<"start" | "center" | "end">("center");
  const [gap, setGap] = useState(0);
  const [background, setBackground] = useState("#ffffff");
  const [output, setOutput] = useState<ImageBlobOutput | null>(null);
  const [error, setError] = useState("");

  const run = async () => {
    if (files.length === 0) {
      setError("请至少选择一张图片。 ");
      return;
    }
    try {
      const images = await Promise.all(files.map((file) => loadImage(file)));
      const sizes = images.map((image) => ({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height }));
      const layout = calculateLongImageLayout(sizes, direction, gap, alignment);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(layout.width));
      canvas.height = Math.max(1, Math.round(layout.height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("当前浏览器不支持 Canvas 图片处理，请更换浏览器后重试。 ");
      context.fillStyle = canvasColor(background);
      context.fillRect(0, 0, canvas.width, canvas.height);
      layout.placements.forEach((placement, index) => context.drawImage(images[index], placement.x, placement.y, placement.width, placement.height));
      setOutput({ blob: await canvasToBlob(canvas, "image/png"), filename: "long-image.png" });
      setError("");
    } catch (cause) {
      setOutput(null);
      setError(errorMessage(cause, "长图拼接失败，请检查图片、间距和背景颜色。 "));
    }
  };

  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <LocalNotice>多张图片会按当前列表顺序在浏览器内拼接；可以上移、下移和删除图片。</LocalNotice>
        <FilePicker accept="image/*" label="选择多张图片" multiple onChange={(next) => { setFiles(next); setOutput(null); setError(""); }} />
        <FileRows files={files} onMove={(index, directionValue) => setFiles((current) => moveItem(current, index, directionValue))} onRemove={(index) => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} />
        <div className="field-grid" style={{ marginTop: 12 }}><div><ToolLabel htmlFor="long-direction">拼接方向</ToolLabel><select className="tool-select" id="long-direction" onChange={(event) => setDirection(event.target.value as "vertical" | "horizontal")} value={direction}><option value="vertical">竖向长图</option><option value="horizontal">横向长图</option></select></div><div><ToolLabel htmlFor="long-alignment">对齐方式</ToolLabel><select className="tool-select" id="long-alignment" onChange={(event) => setAlignment(event.target.value as "start" | "center" | "end")} value={alignment}><option value="start">靠左/靠上</option><option value="center">居中</option><option value="end">靠右/靠下</option></select></div></div>
        <div className="field-grid" style={{ marginTop: 12 }}><div><ToolLabel htmlFor="long-gap">图片间距（px）</ToolLabel><input className="tool-input" id="long-gap" min={0} onChange={(event) => setGap(Number(event.target.value))} type="number" value={gap} /></div><div><ToolLabel htmlFor="long-background">背景颜色</ToolLabel><input className="tool-input" id="long-background" onChange={(event) => setBackground(event.target.value)} value={background} /></div></div>
        <div className="tool-actions"><button className="primary-button" onClick={run} type="button"><ImageSquare size={16} /> 生成长图</button></div>
        {error && <ToolError>{error}</ToolError>}
      </div>
      <div className="tool-panel"><ToolLabel>长图结果</ToolLabel><ImageResult output={output} alt="拼接后的长图" /></div>
    </div>
  );
}

async function imageToPngBytes(file: File): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const image = await loadImage(file);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持 Canvas 图片处理，请更换浏览器后重试。 ");
  context.drawImage(image, 0, 0, width, height);
  const blob = await canvasToBlob(canvas, "image/png");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
}

function isJpeg(file: File): boolean {
  return file.type === "image/jpeg" || /\.jpe?g$/iu.test(file.name);
}

function isPng(file: File): boolean {
  return file.type === "image/png" || /\.png$/iu.test(file.name);
}

function ImgToPdfTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [layout, setLayout] = useState<"original" | "a4">("a4");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [margin, setMargin] = useState(24);
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");

  const run = async () => {
    if (files.length === 0) {
      setError("请至少选择一张 JPG、PNG 或 WebP 图片。 ");
      return;
    }
    if (!Number.isFinite(margin) || margin < 0 || margin >= 200) {
      setError("页边距必须在 0 到 200 pt 之间。 ");
      return;
    }
    try {
      const { PDFDocument } = await import("pdf-lib");
      const document = await PDFDocument.create();
      for (const file of files) {
        let embedded;
        if (isJpeg(file)) embedded = await document.embedJpg(new Uint8Array(await file.arrayBuffer()));
        else if (isPng(file)) embedded = await document.embedPng(new Uint8Array(await file.arrayBuffer()));
        else {
          const converted = await imageToPngBytes(file);
          embedded = await document.embedPng(converted.bytes);
        }
        const imageWidth = embedded.width;
        const imageHeight = embedded.height;
        const pixelToPoint = 72 / 96;
        if (layout === "original") {
          const width = imageWidth * pixelToPoint;
          const height = imageHeight * pixelToPoint;
          const page = document.addPage([width + margin * 2, height + margin * 2]);
          page.drawImage(embedded, { x: margin, y: margin, width, height });
          continue;
        }
        const pageSize = orientation === "portrait" ? [595.28, 841.89] : [841.89, 595.28];
        const page = document.addPage(pageSize as [number, number]);
        const availableWidth = Math.max(1, pageSize[0] - margin * 2);
        const availableHeight = Math.max(1, pageSize[1] - margin * 2);
        const scale = Math.min(availableWidth / imageWidth, availableHeight / imageHeight);
        const width = imageWidth * scale;
        const height = imageHeight * scale;
        page.drawImage(embedded, { x: (pageSize[0] - width) / 2, y: (pageSize[1] - height) / 2, width, height });
      }
      setOutput(new Blob([new Uint8Array(await document.save())], { type: "application/pdf" }));
      setError("");
    } catch (cause) {
      setOutput(null);
      setError(errorMessage(cause, "图片转 PDF 失败，请确认图片格式和内容有效。 "));
    }
  };

  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <LocalNotice>JPG、PNG、WebP 会在浏览器内转为 PDF；WebP 会先通过 Canvas 转为 PNG，原始文件不会发送到网络。</LocalNotice>
        <FilePicker accept="image/jpeg,image/png,image/webp" label="选择一张或多张图片" multiple onChange={(next) => { setFiles(next); setOutput(null); setError(""); }} />
        <FileRows files={files} onMove={(index, directionValue) => setFiles((current) => moveItem(current, index, directionValue))} onRemove={(index) => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} />
        <div style={{ marginTop: 12 }}><ToolLabel htmlFor="image-pdf-layout">页面布局</ToolLabel><select className="tool-select" id="image-pdf-layout" onChange={(event) => setLayout(event.target.value as "original" | "a4")} value={layout}><option value="a4">A4 排版（等比缩放）</option><option value="original">原尺寸（96 DPI）</option></select></div>
        {layout === "a4" && <div style={{ marginTop: 12 }}><ToolLabel htmlFor="image-pdf-orientation">A4 方向</ToolLabel><select className="tool-select" id="image-pdf-orientation" onChange={(event) => setOrientation(event.target.value as "portrait" | "landscape")} value={orientation}><option value="portrait">纵向</option><option value="landscape">横向</option></select></div>}
        <div style={{ marginTop: 12 }}><ToolLabel htmlFor="image-pdf-margin">页边距（pt）</ToolLabel><input className="tool-input" id="image-pdf-margin" min={0} onChange={(event) => setMargin(Number(event.target.value))} type="number" value={margin} /></div>
        <div className="tool-actions"><button className="primary-button" onClick={run} type="button"><FilePdf size={16} /> 生成 PDF</button></div>
        {error && <ToolError>{error}</ToolError>}
      </div>
      <div className="tool-panel"><ToolLabel>PDF 结果</ToolLabel><PdfResult filename="images.pdf" output={output} /></div>
    </div>
  );
}

function PdfPageNumberTool() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<PageNumberFormat>("plain");
  const [position, setPosition] = useState<"top" | "bottom">("bottom");
  const [skipCover, setSkipCover] = useState(false);
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");

  const run = async () => {
    if (!file) {
      setError("请先选择一个 PDF 文件。 ");
      return;
    }
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const document = await PDFDocument.load(await file.arrayBuffer());
      const pages = document.getPages();
      const firstNumberedPage = skipCover ? 1 : 0;
      const numberedTotal = pages.length - firstNumberedPage;
      if (numberedTotal < 1) throw new Error("当前 PDF 没有可添加页码的页面。 ");
      const font = await document.embedFont(StandardFonts.Helvetica);
      pages.slice(firstNumberedPage).forEach((page, index) => {
        const label = formatPageNumber(index + 1, numberedTotal, format);
        const fontSize = 10;
        const { width, height } = page.getSize();
        const textWidth = font.widthOfTextAtSize(label, fontSize);
        const x = (width - textWidth) / 2;
        const y = position === "top" ? height - 24 : 16;
        page.drawText(label, { x, y, size: fontSize, font, color: rgb(0.35, 0.4, 0.48), opacity: 0.9 });
      });
      setOutput(new Blob([new Uint8Array(await document.save())], { type: "application/pdf" }));
      setError("");
    } catch (cause) {
      setOutput(null);
      setError(errorMessage(cause, "PDF 加页码失败，请确认文件未损坏或受密码保护。 "));
    }
  };

  return (
    <div className="tool-workspace-grid">
      <div className="tool-panel">
        <LocalNotice>页码直接写入 PDF 的文字层，原有文字和矢量内容会保留；密码保护或损坏的 PDF 会明确报错。</LocalNotice>
        <FilePicker accept="application/pdf,.pdf" label={file ? "重新选择 PDF" : "选择要加页码的 PDF"} onChange={(files) => { setFile(files[0] ?? null); setOutput(null); setError(""); }} />
        {file && <div className="file-info"><strong>{file.name}</strong><span>{fileSizeLabel(file)}</span></div>}
        <div className="field-grid" style={{ marginTop: 12 }}><div><ToolLabel htmlFor="page-number-format">页码格式</ToolLabel><select className="tool-select" id="page-number-format" onChange={(event) => setFormat(event.target.value as PageNumberFormat)} value={format}><option value="plain">1</option><option value="chinese">第 1 页</option><option value="fraction">1 / 总页数</option></select></div><div><ToolLabel htmlFor="page-number-position">位置</ToolLabel><select className="tool-select" id="page-number-position" onChange={(event) => setPosition(event.target.value as "top" | "bottom")} value={position}><option value="bottom">页脚居中</option><option value="top">页眉居中</option></select></div></div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14, color: "var(--text-soft)", fontSize: 12 }}><input checked={skipCover} onChange={(event) => setSkipCover(event.target.checked)} type="checkbox" /> 跳过第一页（封面）</label>
        <div className="tool-actions"><button className="primary-button" onClick={run} type="button"><FilePdf size={16} /> 生成带页码 PDF</button></div>
        {error && <ToolError>{error}</ToolError>}
      </div>
      <div className="tool-panel"><ToolLabel>PDF 结果</ToolLabel><PdfResult filename={file ? formatFileName(file.name, "numbered.pdf") : "numbered.pdf"} output={output} /></div>
    </div>
  );
}

export function ExpandedImagePdfTools({ toolId }: { toolId: string }) {
  if (toolId === "image-crop") return <ImageCropTool />;
  if (toolId === "placeholder") return <PlaceholderTool />;
  if (toolId === "color") return <ColorTool />;
  if (toolId === "img-watermark") return <ImageWatermarkTool />;
  if (toolId === "grid-cut") return <GridCutTool />;
  if (toolId === "long-image") return <LongImageTool />;
  if (toolId === "img-to-pdf") return <ImgToPdfTool />;
  if (toolId === "pdf-page-number") return <PdfPageNumberTool />;
  return <div className="tool-panel"><ToolError>工具 {toolId} 尚未接入图片/PDF 本地工作区；不会伪造处理结果。</ToolError></div>;
}
