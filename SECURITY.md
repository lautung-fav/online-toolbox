# 安全策略（Security Policy）

## 支持的版本

本仓库以 `master` 分支作为持续发布的生产版本，安全修复将直接合入 `master` 并随最新构建部署上线。

## 隐私与安全边界说明

本项目的核心工具均在**浏览器本地执行**，不接收或存储用户输入的文本与文件。仓库中唯一的服务端接口位于 [`functions/api/stats/`](./functions/api/stats/)，仅用于记录匿名工具访问统计（`{ slug, timestamp }`）。

## 如何报告安全漏洞

如果你在本项目中发现了潜在的安全漏洞（例如 XSS、依赖高危漏洞、Cloudflare Pages Functions 接口绕过或异常数据泄露等），**请勿在公开 Issue 中直接披露漏洞细节**。

请优先通过以下任一私密渠道联系我们：

1. **GitHub 私有漏洞报告（推荐）**：前往 [Security Advisories](https://github.com/lautung/online-toolbox/security/advisories/new) 提交私有报告；
2. **邮件联系**：发送漏洞详情至 `2281876422@qq.com`，邮件标题建议注明 `[Security] online-toolbox`。

提交报告时，请尽量附带：

- 漏洞描述与受影响的页面/模块/接口；
- 复现步骤或最小复现示例（PoC）；
- 潜在影响评估及修复建议（如有）。

## 响应说明

维护者会在收到报告后尽快确认并评估问题，在确认有效后推进修复，并在修复发布前对漏洞细节保持保密。
