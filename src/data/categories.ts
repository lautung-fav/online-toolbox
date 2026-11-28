import type { CategoryId, IconKey } from "./types";

export interface CategoryDefinition {
  id: CategoryId;
  label: string;
  description: string;
  icon: IconKey;
}

export const categories: readonly CategoryDefinition[] = [
  { id: "nav", label: "导航资源", description: "开发、网络和资料查询速查工具", icon: "all" },
  { id: "pdf", label: "PDF 工具", description: "在浏览器本地合并、拆分和处理 PDF 文件", icon: "pdf" },
  { id: "image", label: "图片", description: "在浏览器本地压缩、转换和编辑图片", icon: "image" },
  { id: "media", label: "音频/视频", description: "在浏览器本地处理音频、视频和字幕", icon: "arrows" },
  { id: "dev", label: "文本与开发", description: "文本处理、数据格式和开发辅助工具", icon: "code" },
  { id: "chinese", label: "中文语言", description: "汉字、拼音、称谓和中文学习工具", icon: "text" },
  { id: "life", label: "生活与杂务", description: "日常计算、效率、打印和生活查询工具", icon: "calculator" },
  { id: "finance", label: "财务与计算", description: "贷款、税费、投资和消费测算工具", icon: "percent" },
  { id: "css", label: "CSS 生成器", description: "可视化生成常用 CSS 代码和效果", icon: "brackets" },
  { id: "ee", label: "电子工程", description: "欧姆定律、分压反馈等电路计算工具，支持 SI 工程写法输入", icon: "circuitry" },
  { id: "puzzle", label: "益智游戏", description: "可在浏览器本地玩的训练和益智工具", icon: "all" },
];

export function getCategory(categoryId: CategoryId) {
  return categories.find((category) => category.id === categoryId);
}
