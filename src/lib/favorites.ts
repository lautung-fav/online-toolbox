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

function defaultStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

// 安全读取存储的 id 列表：区分"未存储 / 非法数据"（返回 null，调用方保留默认值）
// 与"显式存储的空数组 []"（返回 []）。
export function readStoredIdList(key: string, storage: Pick<Storage, "getItem"> | undefined = defaultStorage()): string[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parseIdList(parsed) : null;
  } catch {
    return null;
  }
}

// 安全写入 id 列表：浏览器禁用或配额满时返回 false，不抛出未捕获异常。
export function writeStoredIdList(
  key: string,
  ids: readonly string[],
  storage: Pick<Storage, "setItem"> | undefined = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

export function notifyFavoritesChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(favoritesChangedEvent));
  }
}
