import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";

// 时间基 revalidation（首页 fetch revalidate: 3600）需要增量缓存 + 队列；
// 未使用 revalidateTag/revalidatePath，无需 tag cache（见 docs/adr/0003）。
// 账号未启用 R2，用 KV 增量缓存——1 小时一次的刷新对 KV 最终一致性不敏感。
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
  queue: doQueue,
});
