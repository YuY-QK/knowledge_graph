# 知识星图 AI 开发规则

只写本项目特有的执行细则。冲突时以用户当前指令和 PRD 为准。

## 1. 分层和依赖

箭头是允许的引用方向，其他方向一律不行，由 `npm run check` 拦截：

| 目录 | 可以引用 |
|---|---|
| `packages/core` | 什么都不引用 |
| `packages/templates` | `core` |
| `packages/content` | 只放 JSON 资料，不放代码 |
| `packages/server` | `core`、`hono` |
| `adapters/cloudflare`、`adapters/local` | `server`、`core`、各自的平台能力 |
| `apps/web` | `core`、`templates`、`content`、`preact` |

- 只有 `adapters/cloudflare` 能出现 Cloudflare 的类型、包和配置；只有 `adapters/local` 能用 `node:` 模块（测试和 `scripts/` 除外）。
- `core`、`templates`、`server` 不用浏览器或 Node 专有功能（`window`、`document`、`navigator`、`localStorage`、`indexedDB`、`process`、`Buffer` 等），也不直接取当前时间和随机数，由外部传入。
- `apps/web/src`：`features` → `usecases` → `data`；`ui` 不引用前三者。`features` 不能直接引用 `data`。
- 样式里的颜色只写在 `apps/web/src/ui/tokens.css`。

## 2. 写法

- TypeScript 严格模式，不用 `any`。
- 界面文字用中文，写在组件里，不做多语言。
- 除非任务里写明，不加新的依赖。
- 模板代码里不出现知识点编号。
- 新增一种题干写法时，同步在 `scripts/verify-question.mjs` 里加独立验算，不能调用模板里的计算。

## 3. 核心不变量

- 进度只能由学习记录算出来，不能直接改。
- 本机先存成功，再显示成功；存失败要说出来。
- 同步按条合并，结果和顺序无关；删除永远优先。
- 预置内容更新，不覆盖家长改过的字段；预置知识点的编号不改、不重用。
- 没授权的请求读不到任何家庭数据。
- 日志不记录昵称、文字内容和凭证。
- 没做完的功能不显示入口，不用假数据冒充完成。

## 4. 测试

- 规则、合并、授权、删除必须有自动测试。
- 页面检查用输出文字结论的脚本：控制台报错、横向滚动、点击区域小于 44、按钮没有名字、两个按钮之间不到 8。
- 页面有改动，交付前要自己用一遍：分别扮演一年级孩子、五年级孩子和家长，从空的开始走到底，在横屏、竖屏、手机三种尺寸看截图，和原型比一比。脚本通过不等于好用。
- iPad 离线、朗读只能在真机上确认，没测过就写“没测”。
