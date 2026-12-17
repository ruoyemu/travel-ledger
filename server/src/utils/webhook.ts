import type { WebhookProvider } from '../../../shared/types.js';

export async function sendUserWebhook(opts: {
  provider: WebhookProvider;
  url: string;
  extra?: string;
  title: string;
  body: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (opts.provider === 'none' || !opts.url) {
    return { ok: false, error: '未配置 Webhook 地址' };
  }

  try {
    let targetUrl = opts.url.trim();
    let init: RequestInit = { method: 'POST', headers: { 'Content-Type': 'application/json' } };

    if (opts.provider === 'bark') {
      init.body = JSON.stringify({
        title: opts.title,
        body: opts.body,
        group: 'MoneyBook',
      });
    } else if (opts.provider === 'feishu') {
      init.body = JSON.stringify({
        msg_type: 'text',
        content: { text: `【${opts.title}】\n${opts.body}` },
      });
    } else if (opts.provider === 'wecom') {
      init.body = JSON.stringify({
        msgtype: 'text',
        text: { content: `【${opts.title}】\n${opts.body}` },
      });
    } else if (opts.provider === 'telegram') {
      init.body = JSON.stringify({
        chat_id: opts.extra || '',
        text: `<b>${opts.title}</b>\n${opts.body}`,
        parse_mode: 'HTML',
      });
    } else {
      init.body = JSON.stringify({
        source: 'MoneyBook',
        title: opts.title,
        message: opts.body,
        timestamp: new Date().toISOString(),
      });
    }

    const res = await fetch(targetUrl, {
      ...init,
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 120)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '推送请求失败' };
  }
}
