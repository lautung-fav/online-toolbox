import { describe, expect, it } from "vitest";
import {
  favoritesChangedEvent,
  favoritesStorageKey,
  parseIdList,
  readStoredIdList,
  recentStorageKey,
  writeStoredIdList,
} from "./favorites";

describe("favorites storage", () => {
  it("keeps the shared storage keys and change-event name", () => {
    expect(favoritesStorageKey).toBe("toolbox:favorites:v2");
    expect(recentStorageKey).toBe("toolbox:recent");
    expect(favoritesChangedEvent).toBe("toolbox:favorites-changed");
  });

  it("parses stored id lists, keeping only string ids", () => {
    expect(parseIdList(null)).toEqual([]);
    expect(parseIdList(undefined)).toEqual([]);
    expect(parseIdList("nope")).toEqual([]);
    expect(parseIdList(["json", 3, null, "bmi"])).toEqual(["json", "bmi"]);
  });

  it("distinguishes missing/invalid storage from an explicit empty array", () => {
    expect(readStoredIdList("k", undefined)).toBeNull();
    expect(readStoredIdList("k", { getItem: () => null })).toBeNull();
    expect(readStoredIdList("k", { getItem: () => "{bad json" })).toBeNull();
    expect(readStoredIdList("k", { getItem: () => "null" })).toBeNull();
    expect(readStoredIdList("k", { getItem: () => "{}" })).toBeNull();
    expect(readStoredIdList("k", { getItem: () => "[]" })).toEqual([]);
    expect(readStoredIdList("k", { getItem: () => '["json", 1, "bmi"]' })).toEqual(["json", "bmi"]);
    expect(
      readStoredIdList("k", {
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBeNull();
  });

  it("writes id lists safely without throwing when storage fails", () => {
    const store = new Map<string, string>();
    const ok = writeStoredIdList("k", ["json", "bmi"], {
      setItem: (k, v) => {
        store.set(k, v);
      },
    });
    expect(ok).toBe(true);
    expect(store.get("k")).toBe('["json","bmi"]');

    expect(writeStoredIdList("k", ["json"], undefined)).toBe(false);
    expect(
      writeStoredIdList("k", ["json"], {
        setItem: () => {
          throw new Error("quota");
        },
      }),
    ).toBe(false);
  });
});
