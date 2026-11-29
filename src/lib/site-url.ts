const DEFAULT_SITE_URL = "https://online-toolbox-bpc.pages.dev";

export function resolveSiteUrl(raw = process.env.NEXT_PUBLIC_SITE_URL): string {
  const trimmed = raw?.trim().replace(/\/+$/u, "");
  if (!trimmed) return DEFAULT_SITE_URL;
  const candidate = /^https?:\/\//iu.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(candidate).origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}
