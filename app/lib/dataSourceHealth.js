/**
 * 数据源健康探测
 *
 * 「一键有效源」用它判断当前网络下哪些数据链路真正可用。
 * 检测项：基金估值 / 基金持仓 / 行情 / 板块。
 */

const IS_DEV = typeof process !== 'undefined' && process.env.NODE_ENV === 'development';
const EM_PROXY = IS_DEV ? 'http://127.0.0.1:3002/em-holdings' : '/api/em-holdings';
const KPL_PROXY = IS_DEV ? 'http://127.0.0.1:3002/kaipanla' : '/api/kaipanla';

async function probe(url, opts = {}, timeoutMs = 6000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  const started = Date.now();
  try {
    const res = await fetch(url, { ...opts, signal: ctrl?.signal });
    return { ok: res.ok, status: res.status, ms: Date.now() - started };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - started, error: String(e?.message || e).slice(0, 60) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function probeDataSources() {
  const checks = [
    {
      key: 'valuation',
      label: '基金估值（天天基金）',
      run: () =>
        probe('https://fundcomapi.tiantianfunds.com/mm/newCore/FundValuationLast?FCODES=161725&FIELDS=FCODE,GSZZL')
    },
    { key: 'holdings', label: '基金持仓（东财）', run: () => probe(`${EM_PROXY}?code=000001`) },
    { key: 'quotes', label: '行情（腾讯）', run: () => probe('https://qt.gtimg.cn/q=sh000001') },
    { key: 'kaipanla', label: '板块（开盘啦）', run: () => probe(`${KPL_PROXY}?a=GetZsReal`) }
  ];

  return Promise.all(
    checks.map(async (c) => {
      const r = await c.run();
      return { key: c.key, label: c.label, ok: r.ok, status: r.status, ms: r.ms, error: r.error };
    })
  );
}
