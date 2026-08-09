"use client";

import { useMemo, useState } from "react";
import { CopyButton, ToolLabel } from "./shared";

type ResourceToolId = "cn-mirrors" | "cn-dns" | "http-headers" | "cn-ntp" | "ports" | "llm-api";

const mirrors = [
  ["pip", "python -m pip install -i https://pypi.tuna.tsinghua.edu.cn/simple package"],
  ["npm", "npm config set registry https://registry.npmmirror.com"],
  ["Ubuntu", "deb http://mirrors.aliyun.com/ubuntu/ $(lsb_release -sc) main restricted universe multiverse"],
  ["Docker", "https://registry.cn-hangzhou.aliyuncs.com"],
];
const dns = [
  ["阿里 DNS", "223.5.5.5", "https://dns.alidns.com/dns-query"],
  ["腾讯 DNSPod", "119.29.29.29", "https://doh.pub/dns-query"],
  ["Cloudflare", "1.1.1.1", "https://cloudflare-dns.com/dns-query"],
  ["Google", "8.8.8.8", "https://dns.google/dns-query"],
];
const headers = [
  ["Cache-Control", "控制缓存策略", "max-age=3600"],
  ["Content-Type", "声明媒体类型", "application/json; charset=utf-8"],
  ["Authorization", "携带认证凭据", "Bearer <token>"],
  ["Access-Control-Allow-Origin", "CORS 允许来源", "https://example.com"],
  ["Content-Security-Policy", "限制可执行资源来源", "default-src 'self'"],
  ["Strict-Transport-Security", "强制 HTTPS", "max-age=31536000"],
];
const ntp = [
  ["阿里云", "ntp.aliyun.com", "server ntp.aliyun.com iburst"],
  ["腾讯云", "time1.cloud.tencent.com", "server time1.cloud.tencent.com iburst"],
  ["Cloudflare", "time.cloudflare.com", "server time.cloudflare.com iburst"],
  ["国家授时中心", "ntp.ntsc.ac.cn", "server ntp.ntsc.ac.cn iburst"],
];
const ports = [[22, "SSH", "远程管理"], [53, "DNS", "域名解析"], [80, "HTTP", "网页"], [443, "HTTPS", "加密网页"], [3306, "MySQL", "数据库"], [5432, "PostgreSQL", "数据库"], [6379, "Redis", "缓存"], [8080, "HTTP Alt", "开发服务"], [27017, "MongoDB", "数据库"]] as const;
const models = [["OpenAI", "GPT-5", "文本/视觉/工具"], ["Anthropic", "Claude", "文本/视觉/工具"], ["Google", "Gemini", "文本/视觉"], ["DeepSeek", "DeepSeek-V3", "文本/推理"], ["阿里云", "Qwen", "文本/视觉/工具"], ["月之暗面", "Kimi", "文本/长上下文"]] as const;

export function ResourceTools({ toolId }: { toolId: ResourceToolId }) {
  if (toolId === "cn-mirrors") return <MirrorTool />;
  if (toolId === "cn-dns") return <DnsTool />;
  if (toolId === "http-headers") return <SearchTable title="HTTP 头速查" columns={["名称", "说明", "示例"]} rows={headers} />;
  if (toolId === "cn-ntp") return <SearchTable title="公共 NTP 时间源" columns={["服务商", "域名", "chrony 配置"]} rows={ntp} />;
  if (toolId === "ports") return <PortTool />;
  return <SearchTable title="大模型 API 速查（常用模型快照）" columns={["厂商", "模型", "能力"]} rows={models} />;
}

function MirrorTool() {
  const [selected, setSelected] = useState(mirrors[0][0]);
  const command = mirrors.find(([name]) => name === selected)?.[1] ?? "";
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="mirror-type">生态</ToolLabel><select className="tool-select" id="mirror-type" onChange={(event) => setSelected(event.target.value)} value={selected}>{mirrors.map(([name]) => <option key={name} value={name}>{name}</option>)}</select><p>命令由当前选择在浏览器本地生成，不会执行系统命令。</p></div><div className="tool-panel"><ToolLabel>配置命令</ToolLabel><pre className="result-box">{command}</pre><div className="tool-actions"><CopyButton text={command} /></div></div></div>;
}

function DnsTool() {
  const [selected, setSelected] = useState(dns[0][0]);
  const row = dns.find(([name]) => name === selected) ?? dns[0];
  const text = `${row[0]}\nIPv4：${row[1]}\nDoH：${row[2]}`;
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="dns-provider">服务商</ToolLabel><select className="tool-select" id="dns-provider" onChange={(event) => setSelected(event.target.value)} value={selected}>{dns.map(([name]) => <option key={name} value={name}>{name}</option>)}</select></div><div className="tool-panel"><ToolLabel>连接信息</ToolLabel><pre className="result-box">{text}</pre><div className="tool-actions"><CopyButton text={text} /></div></div></div>;
}

function SearchTable({ title, columns, rows }: { title: string; columns: readonly string[]; rows: readonly (readonly (string | number)[])[] }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => rows.filter((row) => row.join(" ").toLocaleLowerCase("zh-CN").includes(query.trim().toLocaleLowerCase("zh-CN"))), [query, rows]);
  return <div className="tool-panel"><ToolLabel htmlFor="resource-search">{title}</ToolLabel><input className="tool-input" id="resource-search" onChange={(event) => setQuery(event.target.value)} placeholder="搜索名称、域名或说明" value={query} /><div className="resource-table-wrap"><table className="resource-table"><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{filtered.map((row) => <tr key={row.join("-")}>{row.map((cell, index) => <td key={`${row.join("-")}-${index}`}>{cell}</td>)}</tr>)}</tbody></table></div></div>;
}

function PortTool() {
  const [query, setQuery] = useState("");
  const filtered = ports.filter((row) => row.join(" ").includes(query));
  return <div className="tool-panel"><ToolLabel htmlFor="port-search">TCP/UDP 端口</ToolLabel><input className="tool-input" id="port-search" onChange={(event) => setQuery(event.target.value)} placeholder="输入端口、协议或用途" value={query} /><div className="resource-table-wrap"><table className="resource-table"><thead><tr><th>端口</th><th>服务</th><th>用途</th></tr></thead><tbody>{filtered.map((row) => <tr key={row[0]}><td>{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td></tr>)}</tbody></table></div></div>;
}
