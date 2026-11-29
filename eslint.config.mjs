import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    name: "online-toolbox/zero-catalog-modules",
    files: [
      "src/components/app-shell.tsx",
      "src/components/sidebar-nav.tsx",
      "src/components/topbar-search.tsx",
      "src/components/directory-client.tsx",
      "src/lib/visitor-state.ts",
      "src/lib/tool-search.ts",
      "src/lib/shell-navigation.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/expanded-tool-seeds", "**/tool-registry"],
              message:
                "Keep persistent shell and zero-catalog modules free of the full tool catalog; consume ShellData, filterTools, or visitor-state instead.",
            },
          ],
        },
      ],
    },
  },
  {
    name: "online-toolbox/tool-shared-object-url",
    files: ["src/components/tools/**/*.{ts,tsx}"],
    ignores: ["src/components/tools/shared.tsx"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "URL",
          property: "createObjectURL",
          message:
            "Use useObjectUrl, downloadBlob, or loadImage from ./shared to prevent blob URL leaks.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    ".open-next/**",
    ".wrangler/**",
    "out/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    "cloudflare-env.d.ts",
  ]),
]);
