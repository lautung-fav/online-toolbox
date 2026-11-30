import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { IconKey } from "@/data/types";
import { ToolIcon } from "./icon";

describe("ToolIcon", () => {
  it("renders SVG elements for the newly registered electrical and structural icon keys", () => {
    const engineeringKeys: IconKey[] = ["plugs", "buildings"];
    for (const key of engineeringKeys) {
      const html = renderToStaticMarkup(<ToolIcon icon={key} />);
      expect(html).toContain("<svg");
      expect(html).toContain('aria-hidden="true"');
    }
  });
});
