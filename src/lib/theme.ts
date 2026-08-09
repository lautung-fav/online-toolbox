export const themeStorageKey = "toolbox:theme";

export type Theme = "light" | "dark";

export function parseTheme(value: string | null): Theme {
  return value === "dark" ? "dark" : "light";
}
