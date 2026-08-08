# 工具箱

一个中文、无需登录、优先浏览器本地处理的在线工具箱 MVP。

## 首批工具

- 文本：JSON 格式化、Base64 编解码、字数统计
- 图片：图片压缩、调整尺寸、格式转换
- 开发：UUID 生成、时间戳转换、正则测试
- PDF：PDF 合并、PDF 拆分、PDF 转图片
- 生活：百分比、BMI、日期计算

页面使用 Next.js App Router 输出 SSR/预渲染 HTML；工具输入和文件处理留在浏览器内，不上传原始数据。

## 本地开发

```bash
npm install
npm run dev
```

打开 <http://localhost:3000>。

工程规范和隐私边界见 [`AGENTS.md`](./AGENTS.md)。视觉参考保留在 [`prototype/`](./prototype/)。
