import { describe, expect, it, vi } from "vitest";
import {
  countValidIds,
  createVisitorStore,
  resolveOrderedTools,
  type StorageEventLike,
  type StorageEventTargetLike,
  type StorageLike,
} from "./visitor-state";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  const writes: Array<[string, string]> = [];
  const storage: StorageLike = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      writes.push([key, value]);
      map.set(key, value);
    },
  };
  return { map, storage, writes };
}

function createFakeEventTarget() {
  const listeners = new Set<(event: StorageEventLike) => void>();
  const target: StorageEventTargetLike = {
    addEventListener: (_type, listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
  };
  return {
    target,
    listenerCount: () => listeners.size,
    emit: (key: string | null) => {
      listeners.forEach((listener) => listener({ key }));
    },
  };
}

describe("visitor-state", () => {
  it("starts empty for both favorites and recents on first visit without writing storage", () => {
    const { storage, writes } = createMemoryStorage();
    const store = createVisitorStore({ storage, eventTarget: null });

    expect(store.getSnapshot()).toEqual({ favoriteIds: [], recentIds: [] });
    expect(store.getServerSnapshot()).toEqual({ favoriteIds: [], recentIds: [] });
    expect(writes).toEqual([]);
  });

  it("loads existing v2 favorites and recent keys safely while normalizing corruption and limits", () => {
    const { storage } = createMemoryStorage({
      "toolbox:favorites:v2": '["json", 123, "", "bmi", "json"]',
      "toolbox:recent": JSON.stringify(["a", "b", "c", "d", "e", "f", "g", "h", "i", "b", null]),
    });
    const store = createVisitorStore({ storage, eventTarget: null });

    expect(store.getSnapshot()).toEqual({
      favoriteIds: ["json", "bmi"],
      recentIds: ["a", "b", "c", "d", "e", "f", "g", "h"],
    });

    const broken = createVisitorStore({
      storage: { getItem: () => "{not-json", setItem: () => {} },
      eventTarget: null,
    });
    expect(broken.getSnapshot()).toEqual({ favoriteIds: [], recentIds: [] });
  });

  it("toggles favorites in order, persists them, and notifies subscribers", () => {
    const { map, storage } = createMemoryStorage();
    const store = createVisitorStore({ storage, eventTarget: null });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    expect(store.toggleFavorite("bmi")).toBe(true);
    expect(store.toggleFavorite("json")).toBe(true);
    expect(store.getSnapshot().favoriteIds).toEqual(["bmi", "json"]);
    expect(map.get("toolbox:favorites:v2")).toBe('["bmi","json"]');

    expect(store.toggleFavorite("bmi")).toBe(false);
    expect(store.getSnapshot().favoriteIds).toEqual(["json"]);
    expect(map.get("toolbox:favorites:v2")).toBe('["json"]');
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
  });

  it("maintains MRU-8 recent order, deduplicates, and avoids redundant updates when already first", () => {
    const { map, storage, writes } = createMemoryStorage();
    const store = createVisitorStore({ storage, eventTarget: null });
    const listener = vi.fn();
    store.subscribe(listener);

    for (const id of ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9"]) {
      store.recordRecent(id);
    }
    expect(store.getSnapshot().recentIds).toEqual(["t9", "t8", "t7", "t6", "t5", "t4", "t3", "t2"]);

    const writesBefore = writes.length;
    const callsBefore = listener.mock.calls.length;
    store.recordRecent("t9");
    expect(writes.length).toBe(writesBefore);
    expect(listener.mock.calls.length).toBe(callsBefore);

    store.recordRecent("t5");
    expect(store.getSnapshot().recentIds).toEqual(["t5", "t9", "t8", "t7", "t6", "t4", "t3", "t2"]);
    expect(map.get("toolbox:recent")).toBe('["t5","t9","t8","t7","t6","t4","t3","t2"]');
  });

  it("degrades gracefully when storage is missing or throws while keeping in-memory session state", () => {
    const listener = vi.fn();
    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    const store = createVisitorStore({ storage: throwingStorage, eventTarget: null });
    store.subscribe(listener);

    expect(store.toggleFavorite("json")).toBe(true);
    store.recordRecent("bmi");

    expect(store.getSnapshot()).toEqual({ favoriteIds: ["json"], recentIds: ["bmi"] });
    expect(listener).toHaveBeenCalledTimes(2);

    const nullStore = createVisitorStore({ storage: null, eventTarget: null });
    expect(nullStore.toggleFavorite("base64")).toBe(true);
    expect(nullStore.getSnapshot().favoriteIds).toEqual(["base64"]);
  });

  it("maintains referential stability on getSnapshot and syncs across storage events", () => {
    const { map, storage } = createMemoryStorage();
    const events = createFakeEventTarget();
    const store = createVisitorStore({ storage, eventTarget: events.target });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    expect(events.listenerCount()).toBe(1);
    const first = store.getSnapshot();
    expect(store.getSnapshot()).toBe(first);

    // Unrelated storage key should be ignored.
    map.set("toolbox:theme", "dark");
    events.emit("toolbox:theme");
    expect(listener).not.toHaveBeenCalled();

    // Cross-tab update on favorites updates snapshot and notifies.
    map.set("toolbox:favorites:v2", '["json","bmi"]');
    events.emit("toolbox:favorites:v2");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().favoriteIds).toEqual(["json", "bmi"]);

    // Storage.clear() emits key === null.
    map.clear();
    events.emit(null);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot()).toEqual({ favoriteIds: [], recentIds: [] });

    unsubscribe();
    expect(events.listenerCount()).toBe(0);
  });

  it("resolves ordered tools and counts only valid IDs without stale drift", () => {
    const byId = new Map([
      ["bmi", { id: "bmi", title: "BMI" }],
      ["json", { id: "json", title: "JSON" }],
      ["base64", { id: "base64", title: "Base64" }],
    ]);
    expect(resolveOrderedTools(["json", "missing", "bmi", "json"], byId)).toEqual([
      { id: "json", title: "JSON" },
      { id: "bmi", title: "BMI" },
    ]);

    expect(countValidIds(["json", "stale-id", "bmi", "json"], { json: "dev", bmi: "life" })).toBe(2);
  });
});
