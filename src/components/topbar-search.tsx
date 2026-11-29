"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isSearchShortcut } from "@/lib/keyboard";

const searchPlaceholder = "快速启动：搜索工具（如：图片压缩、PDF 合并）";

// 静态回退表单：静态渲染时（/、/category/*、/tools/*）useSearchParams
// 触发的 CSR 裁剪只到这个 Suspense 边界，初始 HTML 里保留可提交的
// 搜索框（同旧 SiteHeader 的纯 form），水合后换成交互版。
export function TopbarSearchFallback() {
  return (
    <form action="/search" aria-label="全站搜索" className="search-bar" role="search">
      <MagnifyingGlass aria-hidden="true" size={19} />
      <input aria-label="搜索工具" name="q" placeholder={searchPlaceholder} />
      <kbd className="search-shortcut">Ctrl K</kbd>
    </form>
  );
}

// 全站搜索框（issue #34 决策 3）：Ctrl/Cmd+K 聚焦，Esc 清空，
// 提交跳 /search?q=；搜索页回显当前 q。
export function TopbarSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setValue(query), 0);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSearchShortcut(event)) {
        event.preventDefault();
        event.stopPropagation();
        inputRef.current?.focus();
        return;
      }
      if (event.key === "Escape" && document.activeElement === inputRef.current) {
        setValue("");
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = value.trim();
    if (normalized) router.push(`/search?q=${encodeURIComponent(normalized)}`);
  };

  return (
    <form aria-label="全站搜索" className="search-bar" onSubmit={submitSearch} role="search">
      <MagnifyingGlass aria-hidden="true" size={19} />
      <input aria-keyshortcuts="Control+K Meta+K" aria-label="搜索工具" onChange={(event) => setValue(event.target.value)} placeholder={searchPlaceholder} ref={inputRef} value={value} />
      <kbd className="search-shortcut">Ctrl K</kbd>
      {value && <button aria-label="清空搜索" className="search-clear" onClick={() => setValue("")} type="button"><X size={14} /></button>}
    </form>
  );
}
