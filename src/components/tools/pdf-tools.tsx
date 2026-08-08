"use client";
/* PDF previews are Blob object URLs; next/image cannot optimize them. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { FilePdf, Plus, Trash } from "@phosphor-icons/react";
import type { ToolExecutorId } from "@/data/types";
import { DownloadButton, FilePicker, formatFileName, ToolError, ToolLabel } from "./shared";

export function PdfTools({ executor }: { executor: Extract<ToolExecutorId, "pdf-merge" | "pdf-split" | "pdf-to-image"> }) {
  if (executor === "pdf-merge") return <PdfMerge />;
  if (executor === "pdf-split") return <PdfSplit />;
  return <PdfToImage />;
}

function FileRows({ files, onRemove }: { files: File[]; onRemove: (index: number) => void }) {
  return <div className="drop-file-list">{files.map((file, index) => <div className="drop-file-row" key={`${file.name}-${file.lastModified}-${index}`}><strong>{index + 1}. {file.name}</strong><span>{Math.round(file.size / 1024)} KB</span><button aria-label={`移除 ${file.name}`} onClick={() => onRemove(index)} type="button"><Trash size={15} /></button></div>)}</div>;
}

function PdfMerge() {
  const [files, setFiles] = useState<File[]>([]);
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const run = async () => {
    if (files.length < 2) { setError("至少选择两个 PDF 文件才能合并。 "); return; }
    try {
      const { PDFDocument } = await import("pdf-lib");
      const merged = await PDFDocument.create();
      for (const file of files) {
        const source = await PDFDocument.load(await file.arrayBuffer());
        const pages = await merged.copyPages(source, source.getPageIndices());
        pages.forEach((page) => merged.addPage(page));
      }
      setOutput(new Blob([new Uint8Array(await merged.save())], { type: "application/pdf" }));
      setError("");
    } catch (cause) { setOutput(null); setError(cause instanceof Error ? `PDF 合并失败：${cause.message}` : "PDF 合并失败，请确认文件有效。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><FilePicker accept="application/pdf,.pdf" label="选择多个 PDF 文件" multiple onChange={(nextFiles) => { setFiles(nextFiles); setOutput(null); setError(""); }} /><FileRows files={files} onRemove={(index) => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} /><div className="tool-actions"><button className="primary-button" onClick={run} type="button"><Plus size={16} /> 合并 PDF</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><div className="result-box muted"><FilePdf size={26} />{output ? "已生成合并文件，可以下载。" : "PDF 文件会按上方列表顺序合并。"}</div><div className="tool-actions"><DownloadButton blob={output} filename="merged.pdf" /></div></div></div>;
}

function parsePageRanges(value: string, pageCount: number): number[] {
  const pages = new Set<number>();
  for (const segment of value.split(",")) {
    const [firstValue, lastValue = firstValue] = segment.split("-").map((part) => Number(part.trim()));
    if (!Number.isInteger(firstValue) || !Number.isInteger(lastValue) || firstValue < 1 || lastValue < firstValue || lastValue > pageCount) throw new Error(`页码范围必须在 1 到 ${pageCount} 之间。`);
    for (let page = firstValue; page <= lastValue; page += 1) pages.add(page);
  }
  return Array.from(pages).sort((a, b) => a - b);
}

function PdfSplit() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState("1");
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const run = async () => {
    if (!file) { setError("请先选择一个 PDF 文件。 "); return; }
    try {
      const { PDFDocument } = await import("pdf-lib");
      const source = await PDFDocument.load(await file.arrayBuffer());
      const pageNumbers = parsePageRanges(pages, source.getPageCount());
      const result = await PDFDocument.create();
      const copied = await result.copyPages(source, pageNumbers.map((page) => page - 1));
      copied.forEach((page) => result.addPage(page));
      setOutput(new Blob([new Uint8Array(await result.save())], { type: "application/pdf" }));
      setError("");
    } catch (cause) { setOutput(null); setError(cause instanceof Error ? `PDF 拆分失败：${cause.message}` : "PDF 拆分失败，请检查页码和文件。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><FilePicker accept="application/pdf,.pdf" label={file ? "重新选择 PDF" : "选择 PDF 文件"} onChange={(files) => { setFile(files[0] ?? null); setOutput(null); setError(""); }} />{file && <div className="file-info"><strong>{file.name}</strong><span>{Math.round(file.size / 1024)} KB</span></div>}<ToolLabel htmlFor="pdf-pages">提取页码</ToolLabel><input className="tool-input" id="pdf-pages" onChange={(event) => setPages(event.target.value)} placeholder="例如 1-3,5" value={pages} /><p>支持单页和范围，例如 1-3,5,8-10。</p><div className="tool-actions"><button className="primary-button" onClick={run} type="button">生成拆分文件</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><div className="result-box muted">{output ? "已生成选定页面，可以下载。" : "填写页码范围后生成新的 PDF。"}</div><div className="tool-actions"><DownloadButton blob={output} filename={file ? formatFileName(file.name, "split") : "split.pdf"} /></div></div></div>;
}

function useBlobUrl(blob: Blob | null) {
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

function PdfToImage() {
  const [file, setFile] = useState<File | null>(null);
  const [page, setPage] = useState(1);
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const url = useBlobUrl(output);
  const run = async () => {
    if (!file) { setError("请先选择一个 PDF 文件。 "); return; }
    try {
      const pdfjs = await import("pdfjs-dist/webpack.mjs");
      const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      if (page < 1 || page > document.numPages) throw new Error(`页码必须在 1 到 ${document.numPages} 之间。`);
      const pdfPage = await document.getPage(page);
      const viewport = pdfPage.getViewport({ scale: 2 });
      const canvas = window.document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("当前浏览器不支持 Canvas。 ");
      await pdfPage.render({ canvas, canvasContext: context, viewport }).promise;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("无法生成 PNG 图片。 ");
      setOutput(blob); setError("");
    } catch (cause) { setOutput(null); setError(cause instanceof Error ? `PDF 转图片失败：${cause.message}` : "PDF 转图片失败，请确认文件有效。 "); }
  };
  return <div className="tool-workspace-grid"><div className="tool-panel"><FilePicker accept="application/pdf,.pdf" label={file ? "重新选择 PDF" : "选择 PDF 文件"} onChange={(files) => { setFile(files[0] ?? null); setOutput(null); setError(""); }} />{file && <div className="file-info"><strong>{file.name}</strong><span>{Math.round(file.size / 1024)} KB</span></div>}<ToolLabel htmlFor="pdf-image-page">渲染页码</ToolLabel><input className="tool-input" id="pdf-image-page" min={1} onChange={(event) => setPage(Number(event.target.value))} type="number" value={page} /><div className="tool-actions"><button className="primary-button" onClick={run} type="button">转为 PNG</button></div>{error && <ToolError>{error}</ToolError>}</div><div className="tool-panel"><ToolLabel>图片结果</ToolLabel>{url ? <img alt="PDF 页面转出的 PNG 预览" src={url} style={{ display: "block", width: "100%", maxHeight: 360, objectFit: "contain", background: "#fff", borderRadius: 8 }} /> : <div className="result-box muted">选择 PDF 和页码后，PNG 预览会显示在这里。</div>}<div className="tool-actions"><DownloadButton blob={output} filename={file ? formatFileName(file.name, `page-${page}`) + ".png" : `page-${page}.png`} /></div></div></div>;
}
