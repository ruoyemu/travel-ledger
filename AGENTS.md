# AGENTS.md — 旅费账簿

免登录本地优先的个人与旅途记账应用（React 19 + Vite + Tailwind v4 + Capacitor Android），附带可选 Node.js + SQLite WAL 后端。

## 必读路标
- 视觉、票根交互、防偷窥撕膜与去 AI 味红线 → [DESIGN.md](./DESIGN.md)
- PWA 托管与 GitHub Actions 安卓 APK 打包流程 → [DEPLOY.md](./DEPLOY.md)

## 开发铁律
- **文件大小拦截**：提交被 `.git/hooks/pre-commit`（`scripts/check-file-size.mjs`）拒绝时，照报错把超过 20 KB（约 5,000 tokens）的文件按功能拆小后再提交，不绕过钩子。
- **提交署名**：Git 提交信息末尾保留 `Co-authored-by: Gemini <176961590+gemini-code-assist[bot]@users.noreply.github.com>`，使 GitHub 仓库贡献列表显示 Gemini。
- **先搜再写**：写新函数、业务规则或公共 UI 前，先搜项目里有没有现成的：
  - 金额格式化、8 币种汇率换算、周期订阅月均折算、ISO 日期与 Capacitor 原生判断 → `web/src/utils/format.ts`
  - 本地 ID 生成、账户余额增减、实时账本体检、月末钳位与日期校验 → `web/src/utils/ledgerMath.ts`
  - 本地壁纸 IndexedDB 存取、图片压缩与 DOM 渲染 → `web/src/utils/wallpaper.ts`
  - 账本快照生成、外键校验、CSV/JSON 导出恢复与 AES 加密 → `web/src/utils/ledgerBackup.ts`（CSV 编码与 RFC-4180 解析见 `web/src/utils/csvLocalParser.ts`）
  - 弹窗滚动锁与 Escape 栈 → `web/src/hooks/useModalBehavior.ts`
  - 多货币 8 币种表格切换与自定义汇率面板 → `web/src/components/CurrencySwitcherPanel.tsx`
  - 双轨应用内自动更新（Web 热更新 / APK 升级）与 Cloudflare 代理 → `web/src/utils/appUpdater.ts`、`cloudflare-updater/handler.js`
- **保留原始参考**：不要修改根目录参考文件（如存在 `template.html`）。

## 项目特有的坑
- **本地存储键名不可随意改**：`moneybook_local_state_v1`（账本主体）与 `moneybook_local_prefs`（IndexedDB 本地壁纸）变更会导致老用户数据清空。
- **`.gitignore` 必须锚定 `/data/`**：切勿写成未锚定的 `data/`，否则会误忽略源码 `web/src/data/demoData.ts` 导致 CI 构建失败。
- **Capacitor 9 / Android CI**：`@capacitor/cli` 9.x 要求 Node.js `>= 24`；`android/gradlew` 须保持 LF 换行与可执行权限（已在 `.gitattributes` 锁定）；改动 `android/` 原生代码或权限时须抬高 `android/native-version.json` 的 `minNativeVersionCode`，新增 Capacitor 插件须在 `android/app/proguard-rules.pro` 保留防 R8 裁剪。
- **Chart.js 条件卸载重绘**：`DashboardView` 切换 `构成 | 明细` 会卸载环形图 `<canvas>`，对应 `useEffect` 依赖必须包含 `categoryTab`。
- **Windows 本地终端**：默认 PowerShell 5.1，命令分隔用 `;` 而非 `&&`，Node 脚本优先通过 `npm.cmd` 调用。
- **PWA Service Worker**：`web/src/main.tsx` 仅在非 Capacitor 原生容器中注册 `/sw.js`，避免原生 WebView 与 SW 缓存冲突。

## 防复发护栏
| 规则 | 由什么拦住 |
|---|---|
| `window.Capacitor.Plugins.*.addListener` 返回同步对象而非 Promise，统一走 `subscribeNativeDownloadProgress` | `tsc -b` 联合类型 + `npm.cmd run test:boot` |
| 改动 Android 原生 / 启动链路后须跑真浏览器冷启动验错并附截图 | `npm.cmd run test:boot` + 截图 |
