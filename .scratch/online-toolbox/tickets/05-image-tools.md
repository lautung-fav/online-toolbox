# Ticket 5: 图片处理三件套

Part of #1

## Goal

完成图片压缩、尺寸调整和格式转换。

## Blocked by

- #3

## Scope

- 本地 file input、Canvas、预览、输出 Blob 和下载。
- JPG、PNG、WebP 的格式选择与质量/尺寸参数。
- 文件读取失败和浏览器 Canvas 能力失败的恢复入口。

## Acceptance

图片原文件不上传；每个工具至少有成功输出、无文件和处理失败状态。
