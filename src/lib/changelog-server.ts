import { readFileSync } from "node:fs";
import path from "node:path";
import packageJson from "../../package.json";
import { parseChangelog, validateChangelog, type ChangelogEntry } from "./changelog";

/** Loads and validates CHANGELOG.md against package.json at build/render time. */
export function loadChangelog(): { version: string; entries: readonly ChangelogEntry[] } {
  const changelogPath = path.join(process.cwd(), "CHANGELOG.md");
  const markdown = readFileSync(changelogPath, "utf8");
  const errors = validateChangelog(markdown, packageJson.version);

  if (errors.length > 0) {
    throw new Error(`CHANGELOG.md 校验失败:\n- ${errors.join("\n- ")}`);
  }

  const { entries } = parseChangelog(markdown);
  return { version: packageJson.version, entries };
}
