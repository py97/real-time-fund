import { setVapidDetails, sendNotification } from 'web-push';

/**
 * Web Push 发送（VAPID）
 *
 * 需要在部署环境配置：
 *   NEXT_PUBLIC_VAPID_PUBLIC_KEY  浏览器订阅用的公钥
 *   VAPID_PRIVATE_KEY             服务端私钥（不要暴露给前端）
 *   VAPID_SUBJECT                 可选，默认 mailto:admin@example.com
 *
 * 未配置时返回 503，界面会如实显示「推送服务未配置」。
 */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY || '';
  if (!publicKey || !privateKey) {
    return res.status(503).json({ error: 'push not configured' });
  }
  const { subscription, payload } = req.body || {};
  if (!subscription?.endpoint) return res.status(400).json({ error: 'invalid subscription' });

  try {
    setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', publicKey, privateKey);
    const notification = {
      title: payload?.title || '涨跌提醒',
      body: payload?.text || '',
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag: 'fund-alert',
      url: '/'
    };
    await sendNotification(subscription, JSON.stringify(notification), { TTL: 300 });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res
      .status(502)
      .json({ error: String(e?.body || e?.message || 'push failed'), statusCode: e?.statusCode || null });
  }
}
