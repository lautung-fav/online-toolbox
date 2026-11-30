// 访客本地状态模块（GLOSSARY.md：收藏 / 最近使用）。
// 收拢存储键、数据清洗、最近使用上限、同页与跨标签页订阅同步，
// 供首页、工具页动作与侧边栏计数通过同一接口访问；保持零目录依赖，
// 避免全站外壳打包进完整的 242 项工具目录。

const FAVORITES_STORAGE_KEY = "toolbox:favorites:v2";
const RECENT_STORAGE_KEY = "toolbox:recent";
const MAX_RECENT_TOOLS = 8;

export interface VisitorState {
  readonly favoriteIds: readonly string[];
  readonly recentIds: readonly string[];
}

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

export interface StorageEventLike {
  readonly key: string | null;
}

export interface StorageEventTargetLike {
  addEventListener(
    type: "storage",
    listener: (event: StorageEventLike) => void
  ): void;
  removeEventListener(
    type: "storage",
    listener: (event: StorageEventLike) => void
  ): void;
}

export interface VisitorStoreOptions {
  storage?: StorageLike | null;
  eventTarget?: StorageEventTargetLike | null;
}

export interface VisitorStore {
  getSnapshot(): VisitorState;
  getServerSnapshot(): VisitorState;
  subscribe(listener: () => void): () => void;
  toggleFavorite(id: string): boolean;
  recordRecent(id: string): void;
}

const EMPTY_STATE: VisitorState = Object.freeze({
  favoriteIds: Object.freeze([]),
  recentIds: Object.freeze([]),
});

function normalizeIdList(raw: unknown, maxLength?: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !item || seen.has(item)) continue;
    seen.add(item);
    normalized.push(item);
    if (maxLength !== undefined && normalized.length >= maxLength) break;
  }
  return normalized;
}

function readIdList(
  storage: StorageLike | null,
  key: string,
  maxLength?: number
): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    return normalizeIdList(parsed, maxLength);
  } catch {
    return [];
  }
}

function writeIdList(
  storage: StorageLike | null,
  key: string,
  ids: readonly string[]
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function defaultEventTarget(): StorageEventTargetLike | null {
  return typeof window === "undefined" ? null : window;
}

export function createVisitorStore(
  options?: VisitorStoreOptions
): VisitorStore {
  const hasExplicitStorage = options !== undefined && "storage" in options;
  const hasExplicitEventTarget =
    options !== undefined && "eventTarget" in options;

  let cached: VisitorState | null = null;
  const listeners = new Set<() => void>();
  let attachedTarget: StorageEventTargetLike | null = null;

  const resolveStorage = (): StorageLike | null =>
    hasExplicitStorage ? (options?.storage ?? null) : defaultStorage();

  const resolveEventTarget = (): StorageEventTargetLike | null =>
    hasExplicitEventTarget
      ? (options?.eventTarget ?? null)
      : defaultEventTarget();

  const readState = (): VisitorState => {
    const storage = resolveStorage();
    return Object.freeze({
      favoriteIds: Object.freeze(readIdList(storage, FAVORITES_STORAGE_KEY)),
      recentIds: Object.freeze(
        readIdList(storage, RECENT_STORAGE_KEY, MAX_RECENT_TOOLS)
      ),
    });
  };

  const notify = () => {
    listeners.forEach((listener) => listener());
  };

  const onStorage = (event: StorageEventLike) => {
    if (
      event.key !== null &&
      event.key !== FAVORITES_STORAGE_KEY &&
      event.key !== RECENT_STORAGE_KEY
    )
      return;
    const next = readState();
    if (
      cached &&
      arraysEqual(cached.favoriteIds, next.favoriteIds) &&
      arraysEqual(cached.recentIds, next.recentIds)
    ) {
      return;
    }
    cached = next;
    notify();
  };

  const getSnapshot = (): VisitorState => {
    if (cached !== null) return cached;
    if (!hasExplicitStorage && typeof window === "undefined")
      return EMPTY_STATE;
    cached = readState();
    return cached;
  };

  const getServerSnapshot = (): VisitorState => EMPTY_STATE;

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    if (listeners.size === 1) {
      const target = resolveEventTarget();
      if (target) {
        target.addEventListener("storage", onStorage);
        attachedTarget = target;
      }
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && attachedTarget) {
        attachedTarget.removeEventListener("storage", onStorage);
        attachedTarget = null;
      }
    };
  };

  const toggleFavorite = (id: string): boolean => {
    const current = getSnapshot();
    const exists = current.favoriteIds.includes(id);
    const nextFavoriteIds = Object.freeze(
      exists
        ? current.favoriteIds.filter((item) => item !== id)
        : [...current.favoriteIds, id]
    );
    cached = Object.freeze({
      favoriteIds: nextFavoriteIds,
      recentIds: current.recentIds,
    });
    writeIdList(resolveStorage(), FAVORITES_STORAGE_KEY, nextFavoriteIds);
    notify();
    return !exists;
  };

  const recordRecent = (id: string): void => {
    if (!id) return;
    const current = getSnapshot();
    const nextRecentIds = Object.freeze(
      [id, ...current.recentIds.filter((item) => item !== id)].slice(
        0,
        MAX_RECENT_TOOLS
      )
    );
    if (arraysEqual(current.recentIds, nextRecentIds)) return;
    cached = Object.freeze({
      favoriteIds: current.favoriteIds,
      recentIds: nextRecentIds,
    });
    writeIdList(resolveStorage(), RECENT_STORAGE_KEY, nextRecentIds);
    notify();
  };

  return {
    getSnapshot,
    getServerSnapshot,
    subscribe,
    toggleFavorite,
    recordRecent,
  };
}

export const visitorStore = createVisitorStore();

export function resolveOrderedTools<T>(
  ids: readonly string[],
  byId: ReadonlyMap<string, T>
): T[] {
  const seen = new Set<string>();
  const resolved: T[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const item = byId.get(id);
    if (item !== undefined) resolved.push(item);
  }
  return resolved;
}

export function countValidIds(
  ids: readonly string[],
  validLookup: Readonly<Record<string, unknown>>
): number {
  const seen = new Set<string>();
  let count = 0;
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (Object.prototype.hasOwnProperty.call(validLookup, id)) count += 1;
  }
  return count;
}
