# 热门工具 stats worker

全站匿名使用量统计（[ADR 0002](../docs/adr/0002-cloudflare-worker-popular-tools.md)，部署形态见 [ADR 0003](../docs/adr/0003-cloudflare-workers-migration.md)）：工具页访问上报 `{ slug }` 事件，D1 存事件流水，`GET /top` 返回窗口聚合。只存 slug + 时间戳，不存 IP 或任何个人数据（IP 仅用于生成 60 秒过期的 KV 节流 key，随即丢弃）。

生产 Worker：<https://online-toolbox-stats.2281876422.workers.dev>

## 接口

- `POST /events`：body `{"slug":"…"}`；必须携带与 `ALLOWED_ORIGIN` 一致的 `Origin` 头（浏览器自动带，非浏览器客户端会被 403）；校验 slug 形状；同 IP+slug 每分钟至多 1 次（KV 短期 key，最终一致、尽力而为，不保证严格精确）；成功 204。
- `GET /top?days=30&limit=100`：`{ windowDays, generatedAt, top: [{ slug, count }] }`，`Cache-Control: public, max-age=300`。
- `GET /`：健康检查。
- scheduled cron：每日清理 90 天前的事件流水。

## 首次部署（从仓库根目录执行）

```bash
npx wrangler d1 create online-toolbox-stats   # 把输出的 database_id 填入 worker/wrangler.toml
npx wrangler kv namespace create THROTTLE     # 把输出的 id 填入 worker/wrangler.toml
npx wrangler d1 execute online-toolbox-stats --file=worker/schema.sql --remote
npx wrangler deploy --config worker/wrangler.toml
```

注意：仓库根目录有应用自己的 `wrangler.jsonc`（OpenNext 主 Worker），所以本 worker 的所有 wrangler 命令必须显式带 `--config worker/wrangler.toml`（在 `worker/` 子目录里直接跑 `npx wrangler deploy` 会错误地找到根配置）。

部署后：

1. 核对 `worker/wrangler.toml` 的 `ALLOWED_ORIGIN` 与站点域名一致；
2. 把 worker 域名填入构建环境的 `NEXT_PUBLIC_STATS_URL`（留空则热门排序回退目录序；`NEXT_PUBLIC_*` 是构建期内联，改动后需重新构建部署）。

## 本地调试

```bash
npx wrangler dev --config worker/wrangler.toml    # D1/KV 用本地模拟
curl -X POST http://127.0.0.1:8787/events -H 'Origin: https://online-toolbox.2281876422.workers.dev' -H 'Content-Type: text/plain' -d '{"slug":"json"}'
curl 'http://127.0.0.1:8787/top?days=30'
```
