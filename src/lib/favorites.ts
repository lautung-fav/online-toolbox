// 收藏与最近使用是设备本地状态（CONTEXT.md：收藏/最近使用），存储键与跨
// 组件刷新事件统一在此导出，避免字符串字面量散落（先例：theme.ts 的
// themeStorageKey）。
export const favoritesStorageKey = "toolbox:favorites:v2";
export const recentStorageKey = "toolbox:recent";

// 收藏变更事件：写侧（首页星标 / 工具页收藏按钮）在写入 localStorage 后
// 派发，读侧（侧边栏收藏计数）监听并重读，实现不依赖路由切换的即时刷新。
export const favoritesChangedEvent = "toolbox:favorites-changed";

// localStorage 读出的值不可信：只保留其中的字符串 id。
export function parseIdList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}
