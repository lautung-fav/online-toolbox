export type ChangelogSectionKind = "新增" | "优化" | "修复";

export type ChangelogInlineNode =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "code"; readonly code: string }
  | { readonly type: "link"; readonly label: string; readonly href: string };

export interface ChangelogSection {
  readonly kind: ChangelogSectionKind;
  readonly items: readonly (readonly ChangelogInlineNode[])[];
}

export interface ChangelogEntry {
  readonly version: string;
  readonly date: string;
  readonly summary?: readonly ChangelogInlineNode[];
  readonly sections: readonly ChangelogSection[];
}

export interface ParsedChangelog {
  readonly entries: readonly ChangelogEntry[];
  readonly errors: readonly string[];
}

const VALID_SECTIONS = new Set<ChangelogSectionKind>(["新增", "优化", "修复"]);
const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const RELEASE_HEADING_PATTERN = /^##\s+\[([^\]]+)\]\s+-\s+(\d{4}-\d{2}-\d{2})$/;

function isSafeHref(href: string): boolean {
  return href.startsWith("/") || href.startsWith("https://") || href.startsWith("http://");
}

function pushTextNode(nodes: ChangelogInlineNode[], text: string): void {
  if (!text) return;
  const last = nodes[nodes.length - 1];
  if (last?.type === "text") {
    nodes[nodes.length - 1] = { type: "text", text: last.text + text };
  } else {
    nodes.push({ type: "text", text });
  }
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Compares two SemVer strings; returns positive when `a > b`. */
export function compareSemver(a: string, b: string): number {
  const matchA = SEMVER_PATTERN.exec(a);
  const matchB = SEMVER_PATTERN.exec(b);
  if (!matchA || !matchB) return 0;

  for (let i = 1; i <= 3; i += 1) {
    const diff = Number(matchA[i]) - Number(matchB[i]);
    if (diff !== 0) return diff;
  }

  const preA = matchA[4];
  const preB = matchB[4];
  if (!preA && !preB) return 0;
  if (!preA) return 1;
  if (!preB) return -1;
  return preA.localeCompare(preB);
}

/** Parses inline code spans and safe Markdown links into structured nodes. */
export function parseInlineMarkdown(text: string): ChangelogInlineNode[] {
  const nodes: ChangelogInlineNode[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    if (text[cursor] === "`") {
      const endTick = text.indexOf("`", cursor + 1);
      if (endTick > cursor + 1) {
        nodes.push({ type: "code", code: text.slice(cursor + 1, endTick) });
        cursor = endTick + 1;
        continue;
      }
    }

    if (text[cursor] === "[") {
      const closeBracket = text.indexOf("]", cursor + 1);
      if (closeBracket > cursor + 1 && text[closeBracket + 1] === "(") {
        let depth = 1;
        let pos = closeBracket + 2;
        while (pos < text.length && depth > 0) {
          if (text[pos] === "(") depth += 1;
          else if (text[pos] === ")") depth -= 1;
          pos += 1;
        }
        if (depth === 0) {
          const label = text.slice(cursor + 1, closeBracket);
          const href = text.slice(closeBracket + 2, pos - 1).trim();
          if (isSafeHref(href)) {
            nodes.push({ type: "link", label, href });
          } else {
            pushTextNode(nodes, text.slice(cursor, pos));
          }
          cursor = pos;
          continue;
        }
      }
    }

    const nextTick = text.indexOf("`", cursor + 1);
    const nextBracket = text.indexOf("[", cursor + 1);
    const candidates = [nextTick, nextBracket].filter((idx) => idx !== -1);
    const nextSpecial = candidates.length > 0 ? Math.min(...candidates) : text.length;
    pushTextNode(nodes, text.slice(cursor, nextSpecial));
    cursor = nextSpecial;
  }

  return nodes;
}

interface MutableSection {
  kind: ChangelogSectionKind;
  items: string[];
}

interface MutableEntry {
  version: string;
  date: string;
  summaryLines: string[];
  sections: MutableSection[];
}

/** Parses Keep a Changelog Markdown into structured entries and validation errors. */
export function parseChangelog(markdown: string): ParsedChangelog {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const errors: string[] = [];
  const rawEntries: MutableEntry[] = [];
  const seenVersions = new Set<string>();

  let currentEntry: MutableEntry | null = null;
  let currentSection: MutableSection | null = null;
  let seenSectionKinds = new Set<ChangelogSectionKind>();

  const finalizeCurrentEntry = () => {
    if (!currentEntry) return;
    if (currentEntry.sections.length === 0) {
      errors.push(`版本 ${currentEntry.version} 至少需要包含一个变更分组（新增 / 优化 / 修复）`);
    }
    for (const section of currentEntry.sections) {
      if (section.items.length === 0) {
        errors.push(`版本 ${currentEntry.version} 的「${section.kind}」分组不能为空`);
      }
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) continue;

    if (trimmed.startsWith("## ")) {
      finalizeCurrentEntry();
      currentSection = null;
      seenSectionKinds = new Set<ChangelogSectionKind>();

      const match = RELEASE_HEADING_PATTERN.exec(trimmed);
      if (!match) {
        errors.push(`第 ${lineNumber} 行版本标题格式无效（应为 "## [x.y.z] - YYYY-MM-DD"）：${trimmed}`);
        currentEntry = null;
        continue;
      }

      const [, version, date] = match;
      if (!SEMVER_PATTERN.test(version)) {
        errors.push(`第 ${lineNumber} 行版本号不符合 SemVer 规范：${version}`);
      }
      if (!isValidIsoDate(date)) {
        errors.push(`第 ${lineNumber} 行发布日期无效：${date}`);
      }
      if (seenVersions.has(version)) {
        errors.push(`存在重复的版本号条目：${version}`);
      }
      seenVersions.add(version);

      currentEntry = { version, date, summaryLines: [], sections: [] };
      rawEntries.push(currentEntry);
      continue;
    }

    if (!currentEntry) {
      if (trimmed.startsWith("### ")) {
        errors.push(`第 ${lineNumber} 行分组标题出现在版本标题之前：${trimmed}`);
      }
      continue;
    }

    if (trimmed.startsWith("### ")) {
      const kind = trimmed.slice(4).trim() as ChangelogSectionKind;
      if (!VALID_SECTIONS.has(kind)) {
        errors.push(`版本 ${currentEntry.version} 包含不支持的分组标题「${kind}」（仅允许：新增 / 优化 / 修复）`);
        currentSection = null;
        continue;
      }
      if (seenSectionKinds.has(kind)) {
        errors.push(`版本 ${currentEntry.version} 重复出现「${kind}」分组`);
        currentSection = null;
        continue;
      }
      seenSectionKinds.add(kind);
      currentSection = { kind, items: [] };
      currentEntry.sections.push(currentSection);
      continue;
    }

    if (!currentSection) {
      if (trimmed.startsWith("- ")) {
        errors.push(`版本 ${currentEntry.version} 第 ${lineNumber} 行的列表项缺少所属分组标题`);
      } else {
        currentEntry.summaryLines.push(trimmed);
      }
      continue;
    }

    if (trimmed.startsWith("- ")) {
      const itemText = trimmed.slice(2).trim();
      if (!itemText) {
        errors.push(`版本 ${currentEntry.version} 第 ${lineNumber} 行的变更条目不能为空`);
        continue;
      }
      currentSection.items.push(itemText);
      continue;
    }

    if (/^\s+/.test(rawLine) && currentSection.items.length > 0) {
      const lastIndex = currentSection.items.length - 1;
      currentSection.items[lastIndex] = `${currentSection.items[lastIndex]} ${trimmed}`;
      continue;
    }

    errors.push(`版本 ${currentEntry.version} 第 ${lineNumber} 行存在未归属列表的文本：${trimmed}`);
  }

  finalizeCurrentEntry();

  for (let i = 1; i < rawEntries.length; i += 1) {
    const prev = rawEntries[i - 1];
    const curr = rawEntries[i];
    if (compareSemver(prev.version, curr.version) <= 0) {
      errors.push(`更新日志版本号必须按降序排列：${prev.version} 不应排在 ${curr.version} 之前`);
    }
  }

  const entries: ChangelogEntry[] = rawEntries.map((entry) => {
    const summaryText = entry.summaryLines.join(" ").trim();
    return {
      version: entry.version,
      date: entry.date,
      ...(summaryText ? { summary: parseInlineMarkdown(summaryText) } : {}),
      sections: entry.sections.map((section) => ({
        kind: section.kind,
        items: section.items.map((item) => parseInlineMarkdown(item)),
      })),
    };
  });

  return { entries, errors };
}

/** Validates parsed changelog structure and checks alignment with package.json version. */
export function validateChangelog(markdown: string, expectedVersion: string): string[] {
  const { entries, errors } = parseChangelog(markdown);
  const allErrors = [...errors];

  if (entries.length === 0) {
    allErrors.push("更新日志中未找到任何有效版本条目");
    return allErrors;
  }

  if (entries[0].version !== expectedVersion) {
    allErrors.push(
      `package.json 版本号 (${expectedVersion}) 与 CHANGELOG.md 最新条目 (${entries[0].version}) 不一致`,
    );
  }

  return allErrors;
}
