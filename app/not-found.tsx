import Link from "next/link";

export default function NotFound() {
  return <main className="empty-state-large" style={{ minHeight: "100vh", border: 0, borderRadius: 0 }}><strong>没有找到这个工具</strong><span>链接可能已失效，返回首页继续浏览。</span><Link className="primary-button" href="/">返回工具箱</Link></main>;
}
