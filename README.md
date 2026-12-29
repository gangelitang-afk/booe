# booe.xyz 维护

使用 Node.js 22.23 或兼容版本。构建和巡检只用 Node 内置模块。浏览器测试使用本机 Playwright Chromium，视觉比对和云阙测试还需要 sharp。

```powershell
$OutputEncoding = [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$env:PYTHONUTF8 = "1"
$env:NODE_PATH = "C:\Users\AI\node_modules"
node test/preview.mjs
```

首页在 http://127.0.0.1:8787/ 。预览仅服务静态文件和模拟信箱计数，按 Ctrl+C 退出。在另一终端运行 `node scripts/health-check.mjs --base-url http://127.0.0.1:8787`。省略地址时检查 https://booe.xyz 。巡检只发 GET，按本次检出的目录版本核对站点，异常返回非零退出码。

## 发布作品

1. 加入页面与封面。在 `data/catalog.json` 的 `works` 内声明作品，`sections` 记录非作品栏目。`type` 对应 `categories` 下标。`featuredRank` 为正整数，留空用 `null`。游戏可指定 `playRank`。开启接着逛的页面需加载 `assets/resume-browsing.js`。庭院承载抽签与接着逛入口，排除自跳转。
2. 在 `data/updates.json` 记录日期、摘要和目标页面 ID。日期使用 `YYYY-MM-DD`，同日按文件顺序显示。已有作品日期优先采用营造日志，早期三款棋盘和反应游戏采用仓库首次收录日。`offlineReady` 表示已验证完整离线可用，未确认的保留 `false`。
3. 运行 `node scripts/build-catalog.mjs`，连同源数据提交生成结果。静态页只更新标记内内容，`booe.html` 长文、历史统计及 `site.commits` 仍按原口径手工维护。`site.version` 来自目录与更新记录的内容摘要。
4. 运行 `node scripts/build-catalog.mjs --check`、`node test/home.mjs`、`node test/site.mjs` 和 `node test/visual-regression.mjs`。仅在确认画面变化符合预期时用 `node test/visual-regression.mjs --update` 重建 12 张基线，再跑一次默认比对。

## 私密信箱

新库执行 `schema.sql`。已有旧表通过 `npx wrangler d1 migrations apply booe-db --remote` 应用 0002，依靠 D1 迁移记录防止重复执行。新库已含四列，无需再执行 0002。回退代码可保留新增列。未迁移时仍能收信并尝试通知，管理补偿接口返回 503。旧信及旧版代码写入的信标记为 `legacy`，避免重复投递。

管理请求使用 `Authorization: Bearer <GUESTBOOK_ADMIN_KEY>`，不要将密钥放进 URL 或前端代码。

- `GET /api/guestbook?status=pending_notify` 返回可补偿总数与最早的 50 条状态，不含正文、联系方式和 IP。
- `POST /api/guestbook/retry-notify` 发送 JSON `{"id":"留言 ID"}`，返回 `sent`、`failed`、`unconfigured` 或 `skipped`。修复配置后可再次补发。已成功、正在发送、旧信与不存在的 ID 会跳过。
- 每次仅一个请求能取得投递权。超过五分钟仍为 `sending` 的记录可人工重试。若飞书已接收但响应或数据库回写中断，先核对飞书再补发，避免重复。
- `node test-guestbook.js` 使用内存 SQLite 和模拟飞书，覆盖新旧表与重试。
