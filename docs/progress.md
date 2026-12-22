# 知识星图 进度

本项目唯一的进度摘要。新会话读 `AGENTS.md` 和这份文件，就从这里接着做。

## 现状

- 需求、技术设计、UI 规范、开发计划都已定稿（2026-12-22）。
- 代码框架完成：分层检查、两个适配器共用的存取测试、基础组件、GitHub 自动检查，已合到 `develop`。
- iPad 测试页（`/check`）和开通步骤（`deploy/CLOUDFLARE.md`）完成；自动测试通过，**真 iPad 和真实 Cloudflare 都没测**。

- M1 已完成（和设备无关的部分）：
  - 核心规则在 `packages/core`，用 40 组随机数据对照原型，结果一致（`scripts/golden-from-prototype.mjs` 生成对照数据）。
  - 第一批 9 个题型、5 种插图在 `packages/templates`；22 个知识点的资料在 `packages/content/nodes.json`，内容检查和独立验算通过。
- M1 页面完成：P02 星图、P03 孩子首页、P04 卡片、P05 做题、P06 结果、P10 家长锁、P11 最小版、P16 孩子资料和学到哪了，以及本机存储。`npm run check` 和 `npm run e2e`（含断网重开、存一半出错、四种屏幕尺寸）通过。**真 iPad 没测，孩子没试用。**
- 预览版（GitHub Pages 的 `app/`）目前仍是只有设备测试的旧版，更新前要先问用户。

## 计划

1. 征得用户同意后，把 M1 更新到预览版。
2. 用户在 iPad 上测离线和朗读，两个孩子各试 10 分钟，家长走一遍布置，把观察发回来。离线不通过要重新考虑 ADR 001。
3. 按试用反馈调整，然后做 M2（讲一讲当面讲和打字、家长评价、记错题）。Cloudflare 推迟到 M3 再开通。

## 待办

- 用户提供：iPad 型号和系统版本、课本目录和版权页照片（不进仓库）、预置哪几册。
- 用户在 GitHub 上删除旧分支 `claude/tech-design`（会话没有权限删）。
- 测完后删掉测试页：`packages/server/src/check.ts` 及测试和 `app.ts` 里的挂载、`apps/web/src` 下三个 `check` 目录、`main.tsx` 的路由、首页按钮、`scripts/e2e` 里相关部分。保留 `password-hash.ts`。
- `@cloudflare/vitest-pool-workers` 已改名为 `@cloudflare/vitest-plugin`，M3 做服务端之前换掉；`npm audit` 的告警都来自开发工具，一起看。
- 默认规则待试用后定：做错要不要马上变暗。
