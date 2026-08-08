"use client";
/* Blob previews are intentionally native img elements; next/image cannot optimize object URLs. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { ImageSquare, LockKey, LockKeyOpen } from "@phosphor-icons/react";
import type { ToolExecutorId } from "@/data/types";
import { canvasToBlob, DownloadButton, FilePicker, formatFileName, loadImage, ToolError, ToolLabel } from "./shared";

export function ImageTools({ executor }: { executor: Extract<ToolExecutorId, "image-compress" | "image-resize" | "image-convert"> }) {
  if (executor === "image-compress") return <ImageCompress />;
  if (executor === "image-resize") return <ImageResize />;
  return <ImageConvert />;
}

function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      const timer = window.setTimeout(() => setUrl(""), 0);
      return () => window.clearTimeout(timer);
    }
    const nextUrl = URL.createObjectURL(blob);
    const timer = window.setTimeout(() => setUrl(nextUrl), 0);
    return () => { window.clearTimeout(timer); URL.revokeObjectURL(nextUrl); };
  }, [blob]);
  return url;
}

async function renderImage(file: File, width: number, height: number, type: string, quality?: number) {
  const image = await loadImage(file);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持 Canvas 图片处理。 ");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvasToBlob(canvas, type, quality);
}

function ImageResult({ blob, filename }: { blob: Blob | null; filename: string }) {
  const url = useObjectUrl(blob);
  if (!blob) return <div className="result-box muted">选择图片并执行处理后，结果预览会显示在这里。</div>;
  return <div><div className="file-info"><strong>{filename}</strong><span>{Math.round(blob.size / 1024)} KB</span></div>{url && <img alt="处理后的图片预览" src={url} style={{ display: "block", width: "100%", maxHeight: 260, objectFit: "contain", marginTop: 12, borderRadius: 8 }} />}<div className="tool-actions"><DownloadButton blob={blob} filename={filename} /></div></div>;
}

function ImageCompress() {
  const [file, setFile] = useState<File | null>(null);
  const [quality, setQuality] = useState(0.78);
  const [format, setFormat] = useState("image/webp");
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const extension = format === "image/jpeg" ? "jpg" : format === "image/png" ? "png" : "webp";
  const run = async () => {
    if (!file) { setError("请先选择一张图片。 "); return; }
    try {
      const image = await loadImage(file);
      setOutput(await renderImage(file, image.naturalWidth, image.naturalHeight, format, quality));
      setError("");
    } catch (cause) { setOutput(null); setError(cause instanceof Error ? cause.message : "图片压缩失败，请重试。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><FilePicker accept="image/jpeg,image/png,image/webp" label={file ? "重新选择图片" : "选择要压缩的图片"} onChange={(files) => { setFile(files[0] ?? null); setOutput(null); setError(""); }} />{file && <div className="file-info"><strong>{file.name}</strong><span>{Math.round(file.size / 1024)} KB</span></div>}<ToolLabel htmlFor="compress-quality">压缩质量</ToolLabel><div className="range-row"><input id="compress-quality" max={0.95} min={0.25} onChange={(event) => setQuality(Number(event.target.value))} step={0.01} type="range" value={quality} /><span className="range-value">{Math.round(quality * 100)}%</span></div><ToolLabel htmlFor="compress-format">输出格式</ToolLabel><select className="tool-select" id="compress-format" onChange={(event) => setFormat(event.target.value)} value={format}><option value="image/webp">WebP（推荐）</option><option value="image/jpeg">JPG</option><option value="image/png">PNG</option></select><div className="tool-actions"><button className="primary-button" onClick={run} type="button"><ImageSquare size={16} /> 开始压缩</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>压缩结果</ToolLabel><ImageResult blob={output} filename={file ? formatFileName(file.name, extension) : `compressed.${extension}`} /></div></div>;
}

function ImageResize() {
  const [file, setFile] = useState<File | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [locked, setLocked] = useState(true);
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const selectFile = async (files: File[]) => {
    const nextFile = files[0];
    if (!nextFile) return;
    try {
      const image = await loadImage(nextFile);
      const nextDimensions = { width: image.naturalWidth, height: image.naturalHeight };
      setFile(nextFile); setDimensions(nextDimensions); setWidth(nextDimensions.width); setHeight(nextDimensions.height); setOutput(null); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "无法读取图片。 "); }
  };
  const changeWidth = (nextWidth: number) => { setWidth(nextWidth); if (locked && dimensions.width) setHeight(Math.round(nextWidth * dimensions.height / dimensions.width)); };
  const run = async () => {
    if (!file || !width || !height) { setError("请选择图片并填写有效的宽高。 "); return; }
    try { setOutput(await renderImage(file, width, height, "image/png")); setError(""); } catch (cause) { setError(cause instanceof Error ? cause.message : "图片尺寸调整失败。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><FilePicker accept="image/*" label={file ? "重新选择图片" : "选择图片"} onChange={selectFile} />{file && <div className="file-info"><strong>{file.name}</strong><span>{dimensions.width} × {dimensions.height}</span></div>}<div className="field-grid"><div><ToolLabel htmlFor="resize-width">宽度（px）</ToolLabel><input className="tool-input" id="resize-width" min={1} onChange={(event) => changeWidth(Number(event.target.value))} type="number" value={width || ""} /></div><div><ToolLabel htmlFor="resize-height">高度（px）</ToolLabel><input className="tool-input" id="resize-height" min={1} onChange={(event) => setHeight(Number(event.target.value))} type="number" value={height || ""} /></div></div><button aria-pressed={locked} className="secondary-button" onClick={() => setLocked((value) => !value)} style={{ marginTop: 12 }} type="button">{locked ? <LockKey size={15} /> : <LockKeyOpen size={15} />} {locked ? "已锁定比例" : "锁定比例"}</button><div className="tool-actions"><button className="primary-button" onClick={run} type="button">生成新尺寸</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>处理结果</ToolLabel><ImageResult blob={output} filename={file ? formatFileName(file.name, "png") : "resized.png"} /></div></div>;
}

function ImageConvert() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState("image/png");
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const extension = format === "image/jpeg" ? "jpg" : format === "image/webp" ? "webp" : "png";
  const run = async () => {
    if (!file) { setError("请先选择一张图片。 "); return; }
    try { const image = await loadImage(file); setOutput(await renderImage(file, image.naturalWidth, image.naturalHeight, format, 0.92)); setError(""); } catch (cause) { setOutput(null); setError(cause instanceof Error ? cause.message : "图片格式转换失败。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><FilePicker accept="image/*" label={file ? "重新选择图片" : "选择图片"} onChange={(files) => { setFile(files[0] ?? null); setOutput(null); setError(""); }} />{file && <div className="file-info"><strong>{file.name}</strong><span>{Math.round(file.size / 1024)} KB</span></div>}<ToolLabel htmlFor="convert-format">目标格式</ToolLabel><select className="tool-select" id="convert-format" onChange={(event) => setFormat(event.target.value)} value={format}><option value="image/png">PNG</option><option value="image/jpeg">JPG</option><option value="image/webp">WebP</option></select><div className="tool-actions"><button className="primary-button" onClick={run} type="button">开始转换</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>转换结果</ToolLabel><ImageResult blob={output} filename={file ? formatFileName(file.name, extension) : `converted.${extension}`} /></div></div>;
}
