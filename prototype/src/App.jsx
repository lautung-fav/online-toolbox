import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowsLeftRight,
  BracketsCurly,
  Calculator,
  CaretDown,
  ChartPieSlice,
  Check,
  Clock,
  ClockCounterClockwise,
  Code,
  Copy,
  FileCode,
  FilePdf,
  FileText,
  FilmStrip,
  GearSix,
  Image as ImageIcon,
  Keyhole,
  MagnifyingGlass,
  Moon,
  PaintBrush,
  Plus,
  QrCode,
  ShieldCheck,
  Shuffle,
  SquaresFour,
  Star,
  Sun,
  Tag,
  Toolbox,
  Translate,
  Clock as ClockIcon,
  X,
} from "@phosphor-icons/react";

const categoryItems = [
  { id: "all", label: "全部工具", count: 128, icon: SquaresFour },
  { id: "image", label: "图片处理", count: 24, icon: ImageIcon },
  { id: "dev", label: "开发辅助", count: 18, icon: Code },
  { id: "pdf", label: "PDF 工具", count: 14, icon: FilePdf },
  { id: "text", label: "文本转换", count: 16, icon: FileText },
  { id: "life", label: "生活计算", count: 20, icon: Calculator },
  { id: "design", label: "设计工具", count: 12, icon: PaintBrush },
  { id: "system", label: "系统工具", count: 10, icon: GearSix },
  { id: "media", label: "音视频工具", count: 9, icon: FilmStrip },
  { id: "privacy", label: "安全隐私", count: 5, icon: ShieldCheck },
];

const toolItems = [
  { id: "image-compress", title: "图片压缩", description: "智能压缩 JPG、PNG、WebP 等图片，减小体积，保持清晰度", category: "image", categoryLabel: "图片处理", icon: ImageIcon, color: "#1266f5" },
  { id: "pdf-merge", title: "PDF 合并", description: "将多个 PDF 文件合并为一个，支持自定义顺序与文件名", category: "pdf", categoryLabel: "PDF 工具", icon: FilePdf, color: "#ff4d4f" },
  { id: "format-convert", title: "格式转换", description: "支持 PNG、JPG、WebP、BMP 等多种图片格式互转", category: "image", categoryLabel: "图片处理", icon: ArrowsLeftRight, color: "#00a889" },
  { id: "ocr", title: "OCR 识别", description: "提取图片中的文字，支持中英文识别与导出", category: "image", categoryLabel: "图片处理", icon: SquaresFour, color: "#1976ff" },
  { id: "translate", title: "文字翻译", description: "多语言互译，支持自动检测与专业术语优化", category: "text", categoryLabel: "文本转换", icon: Translate, color: "#6657d9" },
  { id: "json-format", title: "JSON 格式化", description: "格式化、压缩、校验 JSON 数据，支持高亮与折叠", category: "dev", categoryLabel: "开发辅助", icon: BracketsCurly, color: "#293849" },
  { id: "time-convert", title: "时间戳转换", description: "时间戳与日期时间互相转换，支持多种格式与时区", category: "life", categoryLabel: "生活计算", icon: ClockIcon, color: "#1768ee" },
  { id: "qr-code", title: "二维码生成", description: "快速生成二维码，支持文本、网址、名片等多种类型", category: "design", categoryLabel: "设计工具", icon: QrCode, color: "#0fa886" },
  { id: "base64", title: "Base64 编解码", description: "Base64 字符串与文本互转，支持复制与下载", category: "dev", categoryLabel: "开发辅助", icon: BracketsCurly, color: "#293849" },
  { id: "file-size", title: "文件大小转换", description: "KB、MB、GB 等单位换算，快速核对文件体积", category: "life", categoryLabel: "生活计算", icon: ChartPieSlice, color: "#1768ee" },
  { id: "css-minify", title: "CSS 美化压缩", description: "格式化或压缩 CSS 代码，方便调试与发布", category: "dev", categoryLabel: "开发辅助", icon: Code, color: "#00a889" },
  { id: "password", title: "随机密码生成", description: "生成高强度随机密码，提升账号安全性", category: "privacy", categoryLabel: "安全隐私", icon: Keyhole, color: "#356dea" },
  { id: "image-watermark", title: "图片加水印", description: "为图片添加文字或图片水印，支持批量处理", category: "image", categoryLabel: "图片处理", icon: Tag, color: "#ff9c3d" },
  { id: "markdown", title: "Markdown 预览", description: "实时预览 Markdown 文档效果，支持常用语法", category: "text", categoryLabel: "文本转换", icon: FileCode, color: "#2d3d53" },
  { id: "code-diff", title: "代码对比", description: "两段代码高亮对比差异，快速定位修改内容", category: "dev", categoryLabel: "开发辅助", icon: Copy, color: "#2d3d53" },
];

const newToolItems = [
  { id: "heic", title: "HEIC 转 JPG", description: "将 HEIC 图片转换为 JPG 格式", category: "image", icon: ImageIcon, color: "#1266f5" },
  { id: "markdown", title: "Markdown 预览", description: "实时预览 Markdown 文档效果", category: "text", icon: FileCode, color: "#293849" },
  { id: "image-watermark", title: "图片加水印", description: "为图片添加文字或图片水印", category: "image", icon: Tag, color: "#ff9c3d" },
  { id: "code-diff", title: "代码对比", description: "两段代码高亮对比差异", category: "dev", icon: Code, color: "#293849" },
];

const initialFavoriteIds = ["image-compress", "pdf-merge", "format-convert", "ocr", "translate", "json-format", "time-convert", "qr-code"];
const initialRecentIds = ["image-compress", "json-format", "pdf-merge", "time-convert"];

function IconBox({ icon: Icon, color, size = 22, className = "" }) {
  return <span className={`icon-box ${className}`} style={{ "--icon-color": color }} aria-hidden="true"><Icon size={size} weight="duotone" /></span>;
}

function ToolCard({ tool, isFavorite, onToggleFavorite, onOpen, compact = false }) {
  const Icon = tool.icon;
  return (
    <button className={`tool-card ${compact ? "tool-card-compact" : ""}`} onClick={() => onOpen(tool)} type="button">
      <IconBox icon={Icon} color={tool.color} size={compact ? 21 : 23} />
      <span className="tool-card-title">{tool.title}</span>
      {!compact && <span className="tool-card-action">打开 <ArrowRight size={14} weight="bold" /></span>}
      {compact && <span aria-label={isFavorite ? `取消收藏 ${tool.title}` : `收藏 ${tool.title}`} className={`favorite-toggle ${isFavorite ? "is-favorite" : ""}`} onClick={(event) => { event.stopPropagation(); onToggleFavorite(tool.id); }} role="button" tabIndex={0}><Star size={16} weight={isFavorite ? "fill" : "regular"} /></span>}
    </button>
  );
}

function App() {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [viewMode, setViewMode] = useState("all");
  const [favoriteIds, setFavoriteIds] = useState(initialFavoriteIds);
  const [recentIds, setRecentIds] = useState(initialRecentIds);
  const [manageFavorites, setManageFavorites] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [toast, setToast] = useState("");
  const [recommendationOffset, setRecommendationOffset] = useState(0);
  const searchRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape" && document.activeElement === searchRef.current) {
        setQuery("");
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const toolById = useMemo(() => Object.fromEntries(toolItems.map((tool) => [tool.id, tool])), []);
  const favoriteTools = favoriteIds.map((id) => toolById[id]).filter(Boolean);
  const filteredTools = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return toolItems.filter((tool) => {
      const matchesCategory = activeCategory === "all" || tool.category === activeCategory;
      const matchesView = viewMode === "all" || (viewMode === "favorites" ? favoriteIds.includes(tool.id) : recentIds.includes(tool.id));
      const matchesQuery = !normalizedQuery || `${tool.title} ${tool.description} ${tool.categoryLabel}`.toLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesView && matchesQuery;
    });
  }, [activeCategory, favoriteIds, query, recentIds, viewMode]);

  const recommendationTools = [toolById["image-watermark"], toolById["base64"], toolById["file-size"], toolById["css-minify"], toolById["password"]].filter(Boolean);
  const rotatedRecommendations = recommendationTools.map((_, index) => recommendationTools[(index + recommendationOffset) % recommendationTools.length]);
  const visibleTools = showAll || query || activeCategory !== "all" || viewMode !== "all" ? filteredTools : filteredTools.slice(0, 8);
  const activeLabel = viewMode === "favorites" ? "我的收藏" : viewMode === "recent" ? "最近使用" : activeCategory === "all" ? "全部工具" : categoryItems.find((item) => item.id === activeCategory)?.label;

  const showToast = (message) => setToast(message);
  const openTool = (tool) => { setRecentIds((current) => [tool.id, ...current.filter((id) => id !== tool.id)].slice(0, 6)); showToast(`已打开「${tool.title}」 · 静态演示`); };
  const toggleFavorite = (id) => { const tool = toolById[id]; setFavoriteIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]); showToast(favoriteIds.includes(id) ? `已取消收藏「${tool?.title ?? "工具"}」` : `已收藏「${tool?.title ?? "工具"}」`); };
  const selectCategory = (category) => { setActiveCategory(category); setViewMode("all"); setShowAll(false); };

  return (
    <div className={`app-shell ${darkMode ? "theme-dark" : ""}`}>
      <header className="topbar">
        <div className="brand-area"><span className="brand-mark"><Toolbox size={21} weight="duotone" /></span><span className="brand-name">工具箱</span></div>
        <label className="search-bar"><MagnifyingGlass size={19} weight="regular" /><input aria-label="搜索工具" onChange={(event) => setQuery(event.target.value)} placeholder="快速启动：搜索工具（如：图片压缩、PDF 合并）" ref={searchRef} value={query} /><span className="search-shortcut">⌘K</span>{query && <button aria-label="清空搜索" className="search-clear" onClick={() => setQuery("")} type="button"><X size={14} /></button>}</label>
        <div className="top-actions">
          <button className="top-action" onClick={() => { setViewMode("favorites"); setActiveCategory("all"); }} type="button"><Star size={18} /> <span>收藏</span></button>
          <button className="top-action" onClick={() => { setViewMode("recent"); setActiveCategory("all"); }} type="button"><ClockCounterClockwise size={18} /> <span>历史</span></button>
          <button aria-label="切换主题" className="top-action" onClick={() => setDarkMode((value) => !value)} type="button">{darkMode ? <Moon size={18} /> : <Sun size={18} />} <span>主题</span></button>
          <button aria-label="账户菜单（无需登录）" className="avatar-button" onClick={() => showToast("这是一个纯静态网站，无需登录")} type="button">A</button><CaretDown className="avatar-caret" size={13} />
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <nav className="sidebar-nav" aria-label="工具分类">
            <span className="nav-eyebrow">快速</span>
            {categoryItems.map((item) => { const Icon = item.icon; const active = viewMode === "all" && activeCategory === item.id; return <button className={`sidebar-item ${active ? "is-active" : ""}`} key={item.id} onClick={() => selectCategory(item.id)} type="button"><Icon size={19} weight={active ? "fill" : "regular"} /><span>{item.label}</span><span className="sidebar-count">{item.count}</span></button>; })}
            <div className="sidebar-separator" />
            <button className={`sidebar-item ${viewMode === "favorites" ? "is-active" : ""}`} onClick={() => { setViewMode("favorites"); setActiveCategory("all"); }} type="button"><Star size={19} weight={viewMode === "favorites" ? "fill" : "regular"} /><span>我的收藏</span><span className="sidebar-count">{favoriteIds.length}</span></button>
            <button className={`sidebar-item ${viewMode === "recent" ? "is-active" : ""}`} onClick={() => { setViewMode("recent"); setActiveCategory("all"); }} type="button"><Clock size={19} weight={viewMode === "recent" ? "fill" : "regular"} /><span>最近使用</span></button>
          </nav>
          <button className="sidebar-theme" onClick={() => setDarkMode((value) => !value)} type="button">{darkMode ? <Moon size={18} /> : <Sun size={18} />}<span>{darkMode ? "深色模式" : "浅色模式"}</span><ArrowRight size={15} /></button>
        </aside>

        <main className="main-content">
          <section className="hero-section"><h1>工具已就绪</h1><p className="hero-subtitle">快速启动常用工具，提升每一天的效率。</p></section>
          <section className="favorites-section" aria-labelledby="favorites-heading">
            <div className="section-heading"><h2 id="favorites-heading">常用收藏</h2><button className={`text-button ${manageFavorites ? "is-active" : ""}`} onClick={() => setManageFavorites((value) => !value)} type="button">{manageFavorites ? "完成" : "管理"}</button></div>
            <div className="favorite-grid">
              {favoriteTools.map((tool) => <ToolCard isFavorite={favoriteIds.includes(tool.id)} key={tool.id} onOpen={openTool} onToggleFavorite={toggleFavorite} tool={tool} compact />)}
              {favoriteTools.length < 9 && <button className="tool-card add-favorite" onClick={() => { setViewMode("all"); setActiveCategory("all"); showToast("在工具列表中点击星标即可收藏"); }} type="button"><Plus size={23} /><span className="tool-card-title">添加收藏</span></button>}
            </div>
            {manageFavorites && <p className="helper-note"><Star size={14} weight="fill" /> 点击工具右上角的星标即可移除或重新收藏</p>}
          </section>

          <div className="content-grid">
            <section className="tools-panel" aria-labelledby="tools-heading">
              <div className="panel-header"><h2 id="tools-heading">{activeLabel}</h2><span className="result-count">{filteredTools.length} 个工具</span></div>
              <div className="category-tabs" role="tablist" aria-label="工具分类筛选">{categoryItems.slice(0, 9).map((item) => <button className={`category-tab ${viewMode === "all" && activeCategory === item.id ? "is-active" : ""}`} key={item.id} onClick={() => selectCategory(item.id)} role="tab" type="button">{item.label}</button>)}</div>
              {visibleTools.length > 0 ? <div className="tool-list">{visibleTools.map((tool) => { const Icon = tool.icon; return <button className="tool-row" key={tool.id} onClick={() => openTool(tool)} type="button"><IconBox icon={Icon} color={tool.color} size={22} /><span className="tool-row-copy"><strong>{tool.title}</strong><span>{tool.description}</span></span><span className="tool-row-category">{tool.categoryLabel}</span><span className="tool-row-open">打开 <ArrowRight size={15} weight="bold" /></span></button>; })}</div> : <div className="empty-state"><MagnifyingGlass size={28} /><strong>没有找到匹配的工具</strong><span>试试其他关键词，或者清除当前筛选条件</span><button onClick={() => { setQuery(""); setActiveCategory("all"); setViewMode("all"); }} type="button">清除筛选</button></div>}
              {!query && activeCategory === "all" && viewMode === "all" && filteredTools.length > 8 && <button className="show-all-button" onClick={() => setShowAll((value) => !value)} type="button">{showAll ? "收起工具" : `查看全部 ${categoryItems[0].count} 个工具`} <CaretDown className={showAll ? "rotate-180" : ""} size={16} /></button>}
            </section>

            <aside className="recommend-panel" aria-labelledby="recommend-heading">
              <div className="panel-header"><h2 id="recommend-heading">今日推荐</h2><button className="refresh-button" onClick={() => setRecommendationOffset((value) => (value + 1) % recommendationTools.length)} type="button"><Shuffle size={14} /> 换一换</button></div>
              <div className="recommend-list">{rotatedRecommendations.map((tool) => <button className="recommend-item" key={tool.id} onClick={() => openTool(tool)} type="button"><IconBox icon={tool.icon} color={tool.color} size={21} /><span className="recommend-copy"><strong>{tool.title}</strong><span>{tool.description}</span><em>{tool.categoryLabel}</em></span><ArrowRight size={16} /></button>)}</div>
            </aside>
          </div>

          <section className="new-section" aria-labelledby="new-heading"><div className="panel-header"><h2 id="new-heading">新加入</h2><button className="refresh-button" onClick={() => { setShowAll(true); setActiveCategory("all"); setViewMode("all"); showToast("已展开全部工具"); }} type="button">更多新工具 <ArrowRight size={14} /></button></div><div className="new-grid">{newToolItems.map((tool) => <button className="new-card" key={tool.id} onClick={() => openTool(tool)} type="button"><IconBox icon={tool.icon} color={tool.color} size={22} /><span><strong>{tool.title}</strong><em>{tool.description}</em></span></button>)}</div></section>
          <footer className="footer-note"><ShieldCheck size={15} /> 纯静态目录 · 无需登录 · 工具数据仅在浏览器内处理</footer>
        </main>
      </div>
      {toast && <div className="toast" role="status"><Check size={16} weight="bold" /> {toast}</div>}
    </div>
  );
}

export { App };
