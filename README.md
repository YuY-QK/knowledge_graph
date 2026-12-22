# 知识星图

给自家孩子用的数学知识地图。现在只有代码框架：首页占位、基础组件和 `/api/health`。

需要 Node.js 22.13 以上（推荐 24）。

```sh
npm ci
npm run dev              # 开发：http://localhost:5173，组件样式页在 /styleguide
npm run build            # 构建网页
npm start                # 本机版（先构建）：http://127.0.0.1:8787
npm run dev:cloudflare   # 构建后用 wrangler 在本机模拟 Cloudflare：http://localhost:8787，不用登录
npm run check            # 类型、分层和色号、测试、构建
npm run e2e              # 页面检查，需要环境里已装好 playwright 和 Chromium
```

本机版的数据在 `.data/`，可以用 `DATA_DIR`、`PORT`、`HOST` 改位置和监听地址。

| 目录 | 内容 |
|---|---|
| `packages/core` | 数据结构和规则 |
| `packages/templates` | 题型和插图模板 |
| `packages/content` | 知识点资料（只有 JSON） |
| `packages/server` | 接口和 4 个存取接口的定义，两个适配器共用的契约测试 |
| `adapters/cloudflare` | Workers + Durable Objects |
| `adapters/local` | Node.js + SQLite |
| `apps/web` | 网页应用 |
| `scripts` | 开发、分层检查、页面检查脚本 |
| `docs` | 需求、设计和计划 |
