import Link from "next/link";
import { Toolbox } from "@phosphor-icons/react";

interface SiteHeaderProps {
  searchQuery?: string;
}

export function SiteHeader({ searchQuery = "" }: SiteHeaderProps) {
  return (
    <header className="site-header">
      <Link className="site-header-brand" href="/">
        <span className="brand-mark"><Toolbox size={21} weight="duotone" /></span>
        <span>工具箱</span>
      </Link>
      <form action="/search" className="search-bar site-header-search" role="search">
        <span aria-hidden="true">⌕</span>
        <input aria-label="搜索工具" defaultValue={searchQuery} name="q" placeholder="搜索工具，例如 JSON、图片压缩、BMI" />
        <kbd className="search-shortcut">⌘K</kbd>
      </form>
      <nav aria-label="辅助导航" className="site-header-nav">
        <Link href="/">首页</Link>
        <Link href="/category/text">文本工具</Link>
        <Link href="/category/image">图片处理</Link>
      </nav>
    </header>
  );
}
