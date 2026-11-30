import { describe, expect, it } from "vitest";
import { greet } from "../index";

describe("example deep module", () => {
  it("greets through its root entry point", () => {
    expect(greet("Online Toolbox")).toBe("Hello, Online Toolbox!");
    expect(greet("   ")).toBe("Hello!");
  });
});
