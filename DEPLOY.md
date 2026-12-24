# 「旅费账簿」双端分发与部署指南（PWA 网页版 + 安卓 APK）

本项目已同时配置好 **全平台 PWA 网页应用**（Android / iPhone / 电脑浏览器通用）和 **原生 Android 安装包（Capacitor APK）**。

---

## 一、发布网页版（Android / iPhone / 电脑通用，免费）

部署后获得一个 `https://` 网址：
- **iPhone 用户**：用 Safari 打开网址 → 点击底部「分享」→ **「添加到主屏幕」**，即可获得桌面星辰图标并全屏离线使用。
- **Android / 电脑用户**：用 Chrome / Edge 打开网址 → 点击菜单 **「安装应用」**。
- **数据隐私**：每个人的账本数据仅保存在其设备本地存储中，互不干扰。

### 方式 1：Cloudflare Pages（推荐，国内访问稳定且免费）
1. 将本项目上传到你的 GitHub 仓库（公开或私有均可）。
2. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **创建（Pages）** → 连接 Git 仓库。
3. 填写构建配置：
   - **构建命令**：`npm run build --workspace=web`
   - **构建输出目录**：`web/dist`
4. 点击部署，几分钟内即可获得专属 HTTPS 域名（也可以在终端直接运行 `npx wrangler pages deploy web/dist --project-name=travel-ledger` 手动发布）。

### 方式 2：Vercel（已内置 `vercel.json` 零配置）
1. 登录 [Vercel](https://vercel.com/) → **Add New Project** → 导入你的 GitHub 仓库。
2. 仓库根目录的 `vercel.json` 会自动识别构建命令和输出目录，直接点击 **Deploy** 即可上线。

---

## 二、生成安卓 `.apk` 安装包（直接发给他人下载安装）

### 方式 1：GitHub Actions 云端自动打包（推荐，本机无需安装 Android Studio）
项目已内置工作流：`.github/workflows/build-android-apk.yml`。
1. 将整个项目推送到 GitHub（**包含 `android/` 目录**）：
   ```powershell
   git init
   git add .
   git commit -m "chore: init travel ledger web + android"
   git branch -M main
   git remote add origin <你的 GitHub 仓库地址>
   git push -u origin main
   ```
2. 打开 GitHub 仓库 → **Actions** → 点击 **Build Android APK (旅费账簿)**（每次 push 会自动运行，也可随时手动点 **Run workflow**）。
3. 构建完成后，在底部 **Artifacts** 区域下载 **`TravelLedger-IS-2.3.0-android-apk`**，解压即可得到 `TravelLedger-IS-2.3.0-android.apk`，直接发给安卓手机安装。
4. 如需生成公开直链下载页，只需打一个版本标签并推送：
   ```powershell
   git tag v2.3.0
   git push origin v2.3.0
   ```
   工作流会自动在 GitHub **Releases** 页面发布带 `.apk`、`web-bundle.zip` 与 `update.json` 的正式版本，客户端软件将自动检测并支持双轨更新（前端热更新 / APK 覆盖升级）。

### 自动更新加速代理（Cloudflare）
仓库已同时内置 **Cloudflare Pages Functions**（`functions/updater/[[path]].js`）与独立 **Cloudflare Worker**（`cloudflare-updater/`）：
1. 如果你已通过 Cloudflare Pages 部署网页版（根目录 `/`），部署完成后即可直接访问 `https://<你的Pages域名>/updater/latest.json` 作为国内加速代理。
2. 如需单独部署为 Cloudflare Worker，可在 `cloudflare-updater/` 运行 `npx wrangler deploy`。
3. 在 GitHub 仓库 **Settings → Secrets and variables → Actions → Variables** 新增 `UPDATER_BASE_URL`（如 `https://<你的Pages域名>/updater` 或你的 Worker 域名），此后打包的安卓安装包会自动优先走代理加速，失败时无缝回退直连 GitHub。
4. 在 GitHub Release 网页说明中写入 `[force]` 即可开启强制更新；若改动了 `android/` 原生代码，请同步抬高 `android/native-version.json` 中的 `minNativeVersionCode`。

### 方式 2：本机用 Android Studio 直接出包
如果你本机已安装 JDK 21 与 Android Studio：
```powershell
npm run android:sync
npm run android:open
```
在 Android Studio 中点击顶部菜单 **Build → Build Bundle(s) / APK(s) → Build APK(s)**，生成的 `.apk` 位于 `android/app/build/outputs/apk/debug/app-debug.apk`。
