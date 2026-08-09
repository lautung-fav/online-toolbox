import { describe, expect, it } from "vitest";
import { parseTheme } from "./theme";

describe("theme storage", () => {
  it("accepts only the persisted dark theme value", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("unknown")).toBe("light");
    expect(parseTheme(null)).toBe("light");
  });
});
