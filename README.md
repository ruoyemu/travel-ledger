# MoneyBook

高颜值多用户智能个人记账软件 —— `React 19` · `Node.js 22` · `SQLite (WAL)` · `PWA` · `BYOK AI` · `MCP` · `Cloudflare Tunnel（可选）`。

## 核心特性
- **多用户严格隔离**：邮箱 + 密码注册登录，支持环境变量 `ALLOW_REGISTRATION` 控制注册开关与登录限流。
- **高颜值毛玻璃前端**：完整复刻 `template.html` 的 5 套预设主题、浏览器本地 IndexedDB 自定义壁纸、毛玻璃调节与单账户/全局防偷窥模式，支持安装为 PWA。
- **精准财务引擎**：
  - V1 专注正资产多账户、自定义收支分类、手动余额校准与 30 天回收站。
  - 外币流水自动保存「原币种金额 + 当时汇率快照 + 本位币折合额」，跨币种转账支持填两边金额；服务端每日自动刷新免费公开汇率缓存。
  - 借贷与账户余额强联动但不污染月度收支统计；支出支持勾选「退款冲抵」。
- **BYOK AI 与隐私保护**：用户自带 Gemini / OpenAI / DeepSeek / Qwen-VL API Key（服务端 AES-256-GCM 加密存储）；AI 识图原图阅后即焚绝不落盘；AI 洞察默认隐私脱敏。
- **微信 / 支付宝 CSV 两步导入**：兼容 UTF-8 / GBK 编码、自动跳表头、标记重复与内部转账、本地规则分类 + 可选 AI 补全未识别分类。
- **预计支出 / 订阅 / 借贷提醒**：应用内倒计时、一键导出 `.ics` 至手机系统日历、支持 Bark / 飞书 / 企微 / Telegram / 通用 Webhook 自动推送。
- **个人 MCP Server (Streamable HTTP)**：`/mcp` 按用户独立 `Bearer Token` 鉴权，支持「确认模式（异步队列返回 `pendingId` 在网页批准）」与「直通模式」，禁止永久删除数据。
- **服务端运维**：内置 SQLite WAL 每日 03:00 自动热备（配 `BACKUP_AGE_RECIPIENT` 自动 `age` 公钥加密）、30 天过期回收站自动清理及密码重置 CLI。

## 本地开发
```bash
cp .env.example .env
npm install
npm run dev
```
- 前端开发地址：`http://localhost:5173`
- 后端 API & MCP 地址：`http://localhost:8788`

## 生产构建与启动
```bash
npm run build
npm start
```

## Docker 与 Cloudflare Tunnel 部署
```bash
cp .env.example .env
# 编辑 .env 设置 MASTER_KEY（必填）和可选 CLOUDFLARE_TUNNEL_TOKEN

# 仅启动 MoneyBook
docker compose up -d --build

# 同时启用 Cloudflare Tunnel 暴露公网
docker compose --profile tunnel up -d --build
```
在 Cloudflare Zero Trust Dashboard 中将 Public Hostname 指向 `http://moneybook:8788` 即可让手机 PWA 与外部 MCP 客户端通过 HTTPS 安全访问。

## 运维 CLI 命令
```bash
# 手动立即执行一次 SQLite WAL 热备（配 BACKUP_AGE_RECIPIENT 自动 age 加密）
npm run ops:backup

# 帮忘记密码的用户重置密码并吊销旧会话
npm run ops:reset-password -- user@example.com NewSecurePass123
```

## 外部 AI 客户端接入 MCP 示例
```json
{
  "mcpServers": {
    "moneybook": {
      "url": "https://your-domain.example.com/mcp",
      "headers": {
        "Authorization": "Bearer <在设置页复制你的个人 MCP Token>"
      }
    }
  }
}
```
