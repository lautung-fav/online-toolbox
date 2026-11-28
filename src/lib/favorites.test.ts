import { describe, expect, it } from "vitest";
import { favoritesChangedEvent, favoritesStorageKey, parseIdList, recentStorageKey } from "./favorites";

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
});
