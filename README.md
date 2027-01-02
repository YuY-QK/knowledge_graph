# 知识星图

给自家孩子用的知识地图：数学、科学、英语、语文。孩子看星图、做题、讲一讲；家长布置复习、记错题，在应用里录入知识点、自己做出题模板，也能用 Excel 表格导入。每台设备都存一份，没网也能用，联网后经自己的 Cloudflare 同步。进度见 `docs/progress.md`。`#/check` 是临时的设备测试页。

需要 Node.js 22.13 以上（推荐 24）。

```sh
npm ci
npm run dev              # 开发：http://localhost:5173，组件样式页在 /styleguide
npm run build            # 构建网页
npm start                # 本机版（先构建）：http://127.0.0.1:8787
npm run dev:cloudflare   # 构建后用 wrangler 在本机模拟 Cloudflare：http://localhost:8787，不用登录
npm run build:preview -- <目录>   # 构建放在 GitHub Pages 子目录的预览版
npm run check            # 类型、分层和色号、测试、构建
npm run e2e              # 页面检查，需要环境里已装好 playwright 和 Chromium
```

本机版的数据在 `.data/`，可以用 `DATA_DIR`、`PORT`、`HOST` 改位置和监听地址。设了 `CHECK_CODE` 才会开启测试接口。

Cloudflare 的开通步骤见 `deploy/CLOUDFLARE.md`。

| 目录 | 内容 |
|---|---|
| `packages/core` | 数据结构和规则 |
| `packages/templates` | 题型和插图模板 |
| `packages/content` | 自带的知识点、题目和题图（只有 JSON），CC BY-NC 4.0，来源见其中的 `README.md` |
| `packages/server` | 接口和 4 个存取接口的定义，两个适配器共用的契约测试 |
| `adapters/cloudflare` | Workers + Durable Objects |
| `adapters/local` | Node.js + SQLite |
| `apps/web` | 网页应用；`labs/` 是第三方的操作台（MIT），来源见其中的 `README.md` |
| `scripts` | 开发、分层检查、页面检查脚本 |
| `deploy` | Cloudflare 开通步骤 |
| `docs` | 需求、设计和计划 |
