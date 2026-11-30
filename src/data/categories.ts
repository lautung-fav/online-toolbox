import type { CategoryId, IconKey } from "./types";

export interface CategoryDefinition {
  readonly id: CategoryId;
  readonly label: string;
  readonly description: string;
  readonly icon: IconKey;
  readonly color: string;
}

export const categories: readonly CategoryDefinition[] = [
  { id: "nav", label: "导航资源", description: "开发、网络和资料查询速查工具", icon: "all", color: "#1768ee" },
  { id: "pdf", label: "PDF 工具", description: "在浏览器本地合并、拆分和处理 PDF 文件", icon: "pdf", color: "#e6495b" },
  { id: "image", label: "图片", description: "在浏览器本地压缩、转换和编辑图片", icon: "image", color: "#1266f5" },
  { id: "media", label: "音频/视频", description: "在浏览器本地处理音频、视频和字幕", icon: "arrows", color: "#8b5cf6" },
  { id: "dev", label: "文本与开发", description: "文本处理、数据格式和开发辅助工具", icon: "code", color: "#46556b" },
  { id: "chinese", label: "中文语言", description: "汉字、拼音、称谓和中文学习工具", icon: "text", color: "#b7791f" },
  { id: "life", label: "生活与杂务", description: "日常计算、效率、打印和生活查询工具", icon: "calculator", color: "#00a889" },
  { id: "finance", label: "财务与计算", description: "贷款、税费、投资和消费测算工具", icon: "percent", color: "#d97706" },
  { id: "css", label: "CSS 生成器", description: "可视化生成常用 CSS 代码和效果", icon: "brackets", color: "#6657d9" },
  { id: "ee", label: "电子工程", description: "欧姆定律、分压反馈等电路计算工具，支持 SI 工程写法输入", icon: "circuitry", color: "#0891b2" },
  { id: "electrician", label: "电工工具", description: "低压强电配线、载流量、压降、保护开关与照明照度本地估算工具", icon: "lightning", color: "#16a34a" },
  { id: "electrical", label: "电气工程", description: "0.4kV–10kV/35kV 建筑与工业供配电负荷、变压器、短路热稳定与防雷接地本地估算工具", icon: "plugs", color: "#0284c7" },
  { id: "puzzle", label: "益智游戏", description: "可在浏览器本地玩的训练和益智工具", icon: "all", color: "#e05a33" },
];

const categoryById = new Map(categories.map((category) => [category.id, category]));

export function getCategory(categoryId: CategoryId): CategoryDefinition | undefined {
  return categoryById.get(categoryId);
}
