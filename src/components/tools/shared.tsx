"use client";

import { useEffect, useState } from "react";
import { Check, ClipboardText, DownloadSimple, ShieldCheck, UploadSimple } from "@phosphor-icons/react";

export { errorMessage, formatBytes } from "@/lib/format";

export function ToolIntro({ children }: { children: React.ReactNode }) {
  return <p className="tool-intro">{children}</p>;
}

export function useObjectUrl(blob: Blob | null): string {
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

export function ToolSurface({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="tool-workspace">
      <div className="tool-workspace-header"><div><h2>{title}</h2><p>{description}</p></div><span className="tool-meta-chip local"><ShieldCheck size={13} /> 本地处理</span></div>
      {children}
    </section>
  );
}

export function ToolLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return <label className="tool-label" htmlFor={htmlFor}>{children}</label>;
}

export function ToolError({ children }: { children: React.ReactNode }) {
  return <p className="tool-error" role="alert">{children}</p>;
}

export function ToolSuccess({ children }: { children: React.ReactNode }) {
  return <p className="tool-success" role="status"><Check size={14} /> {children}</p>;
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

export function CopyButton({ text, onDone }: { text: string; onDone?: () => void }) {
  const handleCopy = async () => {
    if (!text) return;
    try {
      await copyText(text);
      onDone?.();
    } catch {
      // The parent tool displays its own actionable failure state where needed.
    }
  };
  return <button className="secondary-button" disabled={!text} onClick={handleCopy} type="button"><ClipboardText size={16} /> 复制结果</button>;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DownloadButton({ blob, filename }: { blob: Blob | null; filename: string }) {
  return <button className="secondary-button" disabled={!blob} onClick={() => blob && downloadBlob(blob, filename)} type="button"><DownloadSimple size={16} /> 下载结果</button>;
}

export function FilePicker({ accept, multiple = false, onChange, label = "选择本地文件" }: { accept?: string; multiple?: boolean; onChange: (files: File[]) => void; label?: string }) {
  return <label className="file-picker"><input accept={accept} multiple={multiple} onChange={(event) => onChange(Array.from(event.target.files ?? []))} type="file" /><span><UploadSimple size={24} /><strong>{label}</strong><span>文件只在当前浏览器读取，不会上传</span></span></label>;
}

export function formatFileName(name: string, suffix: string) {
  const base = name.replace(/\.[^.]+$/u, "");
  return `${base}.${suffix}`;
}

export async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("无法读取图片，请确认文件没有损坏。"));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error("当前浏览器无法生成图片结果，请尝试其他格式。");
  return blob;
}
