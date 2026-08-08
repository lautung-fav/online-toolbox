import type { CategoryId, IconKey } from "./types";

export interface CategoryDefinition {
  id: CategoryId;
  label: string;
  description: string;
  icon: IconKey;
}

export const categories: readonly CategoryDefinition[] = [
  { id: "text", label: "文本工具", description: "整理、转换和统计文本内容", icon: "text" },
  { id: "image", label: "图片处理", description: "在浏览器中处理图片文件", icon: "image" },
  { id: "developer", label: "开发辅助", description: "面向开发者的常用小工具", icon: "code" },
  { id: "pdf", label: "PDF 工具", description: "合并、拆分和预览 PDF 文件", icon: "pdf" },
  { id: "life", label: "生活计算", description: "快速完成日常计算和日期换算", icon: "calculator" },
];

export function getCategory(categoryId: CategoryId) {
  return categories.find((category) => category.id === categoryId);
}
