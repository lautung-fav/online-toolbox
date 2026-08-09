export function isSearchShortcut(event: { code: string; key: string; ctrlKey: boolean; metaKey: boolean }): boolean {
  const isK = event.key.toLowerCase() === "k" || event.code === "KeyK";
  return (event.ctrlKey || event.metaKey) && isK;
}
