# Vercel 部署说明

本项目是 `output: 'export'` 的纯静态 SPA，**不需要容器**，也不需要任何 Serverless Function。

## 一、必须先知道的一件事：域名

`*.vercel.app` 整个通配域在国内被 DNS 污染（解析会落到 Twitter / Facebook 的 IP 段），
实测 `vercel.app`、`example.vercel.app` 一律 `http=000`，而绑了自有域名的 Vercel 站点
（如 `nextjs.org`）正常 `200`。

**所以必须绑定自己的自定义域名**，默认的 `xxx.vercel.app` 地址国内用户访问不了。

## 二、Vercel 项目设置

| 项 | 值 |
|---|---|
| Framework Preset | Next.js |
| Build Command | `next build` |
| Output Directory | `out` |
| Install Command | `npm install` |
| Node.js Version | 20.x 或 22.x（要求 >= 20.9.0） |

以上已写进 `vercel.json`，导入仓库后一般无需手改。

## 三、环境变量（全部可选）

均为 `NEXT_PUBLIC_*`，会打进前端包，**不要放私密 key**。

| 变量 | 用途 | 不填的后果 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 云同步 | 自动降级为纯 localStorage，可正常使用 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 云同步 | 同上 |
| `NEXT_PUBLIC_GA_ID` | Google Analytics | 不统计 |
| `NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY` | 反馈表单 | 表单不可用 |
| `NEXT_PUBLIC_GITHUB_LATEST_RELEASE_URL` | 版本更新提示 | 不提示 |

## 四、数据源与跨域

所有行情都走客户端 JSONP / `<script>` 注入，不经过服务端，所以**部署即生效，无需配置代理**：

| 源 | 方式 | CORS |
|---|---|---|
| `fundmobapi.eastmoney.com`（天天基金） | fetch | `Access-Control-Allow-Origin: *` 实测通过 |
| `fund.eastmoney.com/pingzhongdata/*.js` | script | 不需要 |
| `qt.gtimg.cn`（腾讯） | script | 不需要 |
| `stock.finance.sina.com.cn` | JSONP | 不需要 |

### 唯一的不确定项

`push2delay.eastmoney.com`（板块/指数聚合行情）在部分网络下会被网络层直接掐断
（实测 `http=000`，不是 CORS 问题）。它由**用户的浏览器**发起请求，因此：

- 部署在 Vercel 上并不能绕过**用户本地网络**的限制；
- 如需稳定获取这部分数据，建议自建一个轻量代理（如 TiantianFundApi）并绑子域名，
  再把这里的请求指向代理。

## 五、构建注意事项

- `next.config.js` 被 Sentry wizard 包裹了 `withSentryConfig`。**缺少 `SENTRY_AUTH_TOKEN` 不会导致构建失败**
  （`silent` 已开启，仅跳过 sourcemap 上传），本地已实测构建通过。
- 若要上传 sourcemap，增加 `SENTRY_AUTH_TOKEN` 环境变量即可。
- `out/` 内包含 PWA 的 `sw.js` 与 `manifest.webmanifest`，`vercel.json` 已为它们设置不缓存头，
  避免 Service Worker 更新后用户仍命中旧版本。

## 六、本地验证

```bash
npm install
npm run build          # 产物在 out/
npx serve out -l 4173  # 本地静态预览
```
