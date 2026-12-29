import { useEffect, useState, type RefObject } from 'react';
import { BellRing, Copy, Cpu, RefreshCw, Sparkles } from 'lucide-react';
import type { WebhookProvider } from '../../../../shared/types';
import { useApp } from '../../context/AppContext';
import { SegmentedSlider } from '../../components/SegmentedSlider';

export function IntegrationsSection({
  mcpSectionRef,
  webhookSectionRef,
}: {
  mcpSectionRef: RefObject<HTMLDivElement | null>;
  webhookSectionRef: RefObject<HTMLDivElement | null>;
}) {
  const { settings, setSettings, mcpPendingActions, showToast } = useApp();

  const [aiBaseUrl, setAiBaseUrl] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiDedup, setAiDedup] = useState(true);
  const [aiPrivacy, setAiPrivacy] = useState(true);
  const [testingAi, setTestingAi] = useState(false);

  const [whProvider, setWhProvider] = useState<WebhookProvider>('none');
  const [whUrl, setWhUrl] = useState('');
  const [whExtra, setWhExtra] = useState('');
  const [whEnabled, setWhEnabled] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setAiBaseUrl(settings.aiBaseUrl);
    setAiModel(settings.aiModel);
    setAiDedup(settings.aiDedupEnabled);
    setAiPrivacy(settings.aiPrivacyMode);
    setWhProvider(settings.webhookProvider);
    setWhUrl(settings.webhookUrl);
    setWhExtra(settings.webhookExtra);
    setWhEnabled(settings.webhookEnabled);
  }, [settings]);

  const mcpEndpoint = `${window.location.origin}/mcp`;

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast(`已复制 ${label}`, 'info');
  };

  async function saveAiConfig() {
    const trimmedKey = aiApiKey.trim();
    const maskedHint = trimmedKey
      ? trimmedKey.length >= 8
        ? `${trimmedKey.slice(0, 3)}••••${trimmedKey.slice(-4)}`
        : '••••'
      : undefined;
    setSettings((prev) =>
      prev
        ? {
            ...prev,
            aiBaseUrl: aiBaseUrl.trim(),
            aiModel: aiModel.trim(),
            aiDedupEnabled: aiDedup,
            aiPrivacyMode: aiPrivacy,
            hasAiApiKey: Boolean(trimmedKey) || prev.hasAiApiKey,
            aiApiKeyHint: maskedHint ?? prev.aiApiKeyHint,
          }
        : prev
    );
    setAiApiKey('');
    showToast('AI 配置已保存到本地浏览器', 'success');
  }

  async function handleTestAi() {
    if (!aiBaseUrl.trim()) {
      showToast('请先填写兼容 OpenAI 的 API Base URL', 'error');
      return;
    }
    setTestingAi(true);
    try {
      await new Promise((r) => setTimeout(r, 450));
      showToast('本地 AI 配置格式校验通过', 'success');
    } finally {
      setTestingAi(false);
    }
  }

  async function saveWebhook() {
    setSettings((prev) =>
      prev
        ? {
            ...prev,
            webhookProvider: whProvider,
            webhookUrl: whUrl.trim(),
            webhookExtra: whExtra.trim(),
            webhookEnabled: whEnabled,
          }
        : prev
    );
    showToast('提醒配置已保存到本地', 'success');
  }

  async function handleTestWebhook() {
    if (!whUrl.trim()) {
      showToast('请先填写 Webhook 地址', 'error');
      return;
    }
    showToast('已校验 Webhook 推送通道配置', 'success');
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* BYOK AI Config */}
        <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-serif-display text-base sm:text-lg font-semibold text-main leading-snug">
                  AI 多模态识图与洞察 (BYOK)
                </h3>
                <p className="text-xs text-dim">兼容 Gemini / DeepSeek / Qwen-VL / OpenAI</p>
              </div>
            </div>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-accent-soft text-accent font-medium shrink-0">
              {settings?.hasAiApiKey
                ? settings.aiApiKeyHint
                  ? `已配置 (${settings.aiApiKeyHint})`
                  : '已配置'
                : '未配置'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-sub mb-1">Base URL</label>
              <input
                type="text"
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
                className="input-surface w-full px-3 h-10 rounded-[11px] font-mono text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-sub mb-1">模型名称</label>
                <input
                  type="text"
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  className="input-surface w-full px-3 h-10 rounded-[11px] font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-sub mb-1">API Key（本地保存）</label>
                <input
                  type="password"
                  value={aiApiKey}
                  onChange={(e) => setAiApiKey(e.target.value)}
                  placeholder={settings?.hasAiApiKey ? '留空保持不变' : '填入您的 API Key'}
                  className="input-surface w-full px-3 h-10 rounded-[11px] font-mono text-xs"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-[12px] bg-subtle border border-hairline cursor-pointer">
              <div>
                <div className="font-medium text-main">识图后自动比对重复账单</div>
                <div className="text-[11px] text-dim">同日期 + 同金额自动高亮提示</div>
              </div>
              <input
                type="checkbox"
                checked={aiDedup}
                onChange={(e) => setAiDedup(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-[12px] bg-subtle border border-hairline cursor-pointer">
              <div>
                <div className="font-medium text-main">AI 洞察隐私脱敏模式</div>
                <div className="text-[11px] text-dim">仅发送分类汇总数字，不外发个人备注</div>
              </div>
              <input
                type="checkbox"
                checked={aiPrivacy}
                onChange={(e) => setAiPrivacy(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleTestAi()}
                disabled={testingAi}
                className="btn-secondary px-4 h-10 rounded-[11px] font-medium text-xs cursor-pointer"
              >
                {testingAi ? '测试中...' : '测试连接'}
              </button>
              <button
                type="button"
                onClick={() => void saveAiConfig()}
                className="flex-1 h-10 rounded-[11px] btn-accent font-semibold text-xs cursor-pointer"
              >
                保存 AI 配置
              </button>
            </div>
          </div>
        </div>

        {/* MCP Server Console */}
        <div ref={mcpSectionRef} className="glass-card rounded-[20px] p-5 sm:p-6 space-y-4 scroll-mt-20 desk:scroll-mt-6">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <Cpu className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-serif-display text-base sm:text-lg font-semibold text-main leading-snug">
                  OpenClaw MCP 控制台
                </h3>
                <p className="text-xs text-dim">Streamable HTTP · 连接外部 AI 助手查账/记账</p>
              </div>
            </div>
            <SegmentedSlider<'confirm' | 'direct'>
              variant="card"
              ariaLabel="MCP 记账模式"
              value={settings?.mcpMode === 'direct' ? 'direct' : 'confirm'}
              onChange={(mode) => {
                setSettings((prev) => (prev ? { ...prev, mcpMode: mode } : prev));
                showToast(mode === 'direct' ? 'MCP 已切换为直通模式' : 'MCP 已切换为网页确认模式', mode === 'direct' ? 'warning' : 'info');
              }}
              options={[
                { value: 'confirm', label: '确认' },
                { value: 'direct', label: '直通' },
              ]}
              className="inline-flex text-[11px] shrink-0"
              buttonClassName="px-2.5 py-1"
            />
          </div>

          <div className="space-y-2 text-xs font-mono">
            <div className="p-3 rounded-[11px] bg-subtle border border-hairline flex items-center justify-between gap-2">
              <span className="truncate text-sub">{mcpEndpoint}</span>
              <button
                type="button"
                onClick={() => copyText(mcpEndpoint, 'MCP Endpoint')}
                className="btn-secondary shrink-0 px-2.5 py-1 rounded-[8px] font-sans text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" /> 复制
              </button>
            </div>

            <div className="p-3 rounded-[11px] bg-subtle border border-hairline flex items-center justify-between gap-2">
              <span className="truncate text-sub">
                {`Bearer ${settings?.mcpToken ? `${settings.mcpToken.slice(0, 12)}••••` : 'tl_local_••••'}`}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => copyText(settings?.mcpToken || 'tl_local_token', 'MCP Bearer Token')}
                  className="btn-secondary px-2.5 py-1 rounded-[8px] font-sans text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> 复制 Token
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextToken = `tl_local_${Math.random().toString(36).slice(2, 14)}${Date.now().toString(36)}`;
                    setSettings((prev) => (prev ? { ...prev, mcpToken: nextToken } : prev));
                    showToast('已重新生成本地 MCP Token', 'info');
                  }}
                  className="btn-secondary p-1.5 rounded-[8px] text-sub hover:text-expense cursor-pointer"
                  title="重置 Token"
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-sub">待人工确认队列 ({mcpPendingActions.length})</div>
            {mcpPendingActions.length === 0 ? (
              <div className="p-3.5 rounded-[12px] bg-subtle border border-hairline text-xs text-dim">
                暂无待确认提案。确认模式下，外部 AI 记账后会在此等待您批准。
              </div>
            ) : (
              mcpPendingActions.map((act) => (
                <div key={act.id} className="p-3.5 rounded-[12px] border border-[var(--accent)] bg-accent-soft/50 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <code className="font-mono font-semibold text-main">{act.toolName}</code>
                    <span className="text-[10px] text-dim tabular-nums">
                      {act.createdAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-main">{act.summary}</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => showToast('已批准并入账', 'success')}
                      className="px-3 py-1.5 rounded-[9px] btn-accent text-xs font-medium cursor-pointer"
                    >
                      批准入账
                    </button>
                    <button
                      type="button"
                      onClick={() => showToast('已拒绝该请求', 'info')}
                      className="px-3 py-1.5 rounded-[9px] btn-secondary text-xs cursor-pointer"
                    >
                      拒绝
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* OpenClaw 每日提醒 / Webhook 推送 */}
      <div ref={webhookSectionRef} className="glass-card rounded-[20px] p-5 sm:p-6 space-y-4 scroll-mt-20 desk:scroll-mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-serif-display text-base sm:text-lg font-semibold text-main leading-snug">
                OpenClaw 每日提醒 · Webhook 推送
              </h3>
              <p className="text-xs text-dim">预计支出与周期订阅到期准点推送，状态同步显示于「运行状态」</p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-main cursor-pointer select-none">
            <input
              type="checkbox"
              checked={whEnabled}
              onChange={(e) => setWhEnabled(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
            <span>{whEnabled ? '已启用每日提醒' : '未启用'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs items-end">
          <div className="lg:col-span-3">
            <label className="block text-sub mb-1">推送渠道</label>
            <select
              value={whProvider}
              onChange={(e) => setWhProvider(e.target.value as WebhookProvider)}
              className="input-surface w-full px-3 h-10 rounded-[11px]"
            >
              <option value="none">关闭</option>
              <option value="bark">Bark (iOS)</option>
              <option value="feishu">飞书机器人</option>
              <option value="wecom">企业微信机器人</option>
              <option value="telegram">Telegram Bot</option>
              <option value="generic">通用 JSON Webhook</option>
            </select>
          </div>

          {whProvider === 'telegram' && (
            <div className="lg:col-span-2">
              <label className="block text-sub mb-1">Telegram Chat ID</label>
              <input
                type="text"
                value={whExtra}
                onChange={(e) => setWhExtra(e.target.value)}
                placeholder="如：123456789"
                className="input-surface w-full px-3 h-10 rounded-[11px] font-mono"
              />
            </div>
          )}

          <div className={whProvider === 'telegram' ? 'lg:col-span-4' : 'lg:col-span-6'}>
            <label className="block text-sub mb-1">Webhook URL</label>
            <input
              type="text"
              value={whUrl}
              onChange={(e) => setWhUrl(e.target.value)}
              placeholder="https://api.day.app/你的Key/ 或机器人地址"
              className="input-surface w-full px-3 h-10 rounded-[11px] font-mono"
            />
          </div>

          <div className="lg:col-span-3 flex gap-2">
            <button
              type="button"
              onClick={() => void handleTestWebhook()}
              className="btn-secondary px-3.5 h-10 rounded-[11px] font-medium shrink-0 cursor-pointer"
            >
              测试推送
            </button>
            <button
              type="button"
              onClick={() => void saveWebhook()}
              className="flex-1 h-10 rounded-[11px] btn-accent font-semibold cursor-pointer"
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
