# 旅费账簿（IS 2.3.0）

星海随行个人记账软件 —— 免登录本地优先，支持多币种实时换算、哑光收藏票根手账、自由撕膜防偷窥、AI 识票入账、离线 PWA 与原生 Android APK。

- **设计规范**：见 [DESIGN.md](./DESIGN.md)
- **双端发布（PWA + Android APK）**：见 [DEPLOY.md](./DEPLOY.md)
- **Agent 协作约定**：见 [AGENTS.md](./AGENTS.md)

## 本地开发
```bash
npm install
npm run dev:web        # 仅启动前端 (http://localhost:5173)
npm run dev            # 同时启动可选 SQLite 后端 (http://127.0.0.1:8788)
```

## 构建与打包
```bash
npm run build:web      # 构建前端静态产物 (web/dist)
npm run android:sync   # 构建前端并同步至 Capacitor Android 工程
npm run build          # 构建前端与后端
```

## 贡献者
- **Kita** ([@ruoyemu](https://github.com/ruoyemu)) — 产品设计、需求规划与版本维护
- **Gemini** (Google Antigravity / Gemini) — 协同架构、前端交互与移动端适配开发
