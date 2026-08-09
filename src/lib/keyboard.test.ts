import { describe, expect, it } from "vitest";
import { isSearchShortcut } from "./keyboard";

describe("keyboard shortcuts", () => {
  it("recognizes Ctrl or Meta plus K", () => {
    expect(isSearchShortcut({ code: "KeyK", key: "k", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isSearchShortcut({ code: "KeyK", key: "K", ctrlKey: false, metaKey: true })).toBe(true);
    expect(isSearchShortcut({ code: "KeyK", key: "Unidentified", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isSearchShortcut({ code: "KeyL", key: "l", ctrlKey: true, metaKey: false })).toBe(false);
    expect(isSearchShortcut({ code: "KeyK", key: "k", ctrlKey: false, metaKey: false })).toBe(false);
  });
});
