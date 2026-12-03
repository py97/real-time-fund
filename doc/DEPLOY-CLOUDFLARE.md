# Cloudflare Pages + Supabase 部署清单

> 适用版本：Next.js `output: 'export'` 静态导出（产物在 `out/`）。
> 本文按「Cloudflare Pages + GitHub 自动构建」整理，文末附 CLI 手动上传方式。

## 0. 为什么这个组合可行

| 项目 | 状态 |
| --- | --- |
| 构建模式 | `output: 'export'`，纯静态，无需 Node 服务端 |
| 图片优化 | `images.unoptimized: true`，不依赖 Next 图片服务 |
| 服务端依赖 | 无 `route.js` / `middleware.js`，静态托管不会 404 |
| 产物规模 | 221 个文件 / 约 9 MB，最大单文件 2 MB |
| 路由 | `out/docs.html` → `/docs`，`out/docs/help.html` → `/docs/help` |
| Supabase | 纯浏览器端 `@supabase/supabase-js`，未配置时有 noop 兜底，不会白屏 |

---

## 1. Supabase 项目

### 1.1 创建项目

1. 打开 <https://supabase.com/dashboard> → **New project**
2. **Region 建议选 Singapore 或 Tokyo**（国内访问延迟明显更低）
3. 记下数据库密码（本项目的匿名访问用不到它，但重置需要）

### 1.2 建表

进入 **SQL Editor** → New query，粘贴 `doc/supabase.sql` **全文**并执行。

会创建 5 张表、启用 RLS 行级权限，并创建 3 个 RPC 函数：

| 对象 | 用途 |
| --- | --- |
| `user_configs` | 每用户一份配置（自选、持仓、分组、交易…） |
| `fund_related` | 基金 → 相关板块（只读共享数据） |
| `fund_secid` | 板块 → 行情 secid（只读共享数据） |
| `fund_topic` | 板块行情缓存（**已不再被前端读取**，保留兼容旧数据） |
| `ocr_daily_usage` | OCR 每日次数限流 |
| `update_user_config_full` / `update_user_config_partial` | 带设备冲突检测的写入 RPC |
| `check_and_increment_ocr_usage` | OCR 计数原子自增 |

### 1.3 导入种子数据（**容易漏掉的一步**）

`supabase.sql` 只建表、**不含任何业务数据**。不导入的话，「相关板块」「全部板块」等功能会是空的（不会报错，但功能不可用）。

在 **SQL Editor** 新建查询，粘贴 `doc/seed-fund-data.sql` 全文执行：

```sql
-- 校验用，执行后另开查询运行
SELECT count(*) FROM public.fund_related;  -- 期望 6158
SELECT count(*) FROM public.fund_secid;    -- 期望 540
```

该脚本可重复执行不产生重复行（`fund_related` 走 `ON CONFLICT (fund_code)`，`fund_secid` 走 `(related_sector, secid)` 组合判重）。

数据来源：`doc/fund_tracking_targets.csv`（6158 行）、`doc/related_sector_secid.csv`（680 行，其中 140 行没有 secid 已跳过）。

> **`fund_topic` 不需要导入数据了。**
> 自本次改动起，「全部板块」与行情页热门板块改为由前端直接请求东方财富行情接口
> （`push2delay.eastmoney.com/api/qt/clist/get`，行业 `m:90+t:2` + 概念 `m:90+t:3`），
> 不再依赖这张表。表结构保留，但即使为空也不影响功能。
>
> 因此**只需要执行 `doc/supabase.sql` 建表 + `doc/seed-fund-data.sql` 导入两张映射表**。

### 1.4 开启邮箱验证码登录

**Authentication → Providers → Email**：

- 保持 **Enable Email provider** 打开
- **Confirm email 建议关闭**（本项目 `LoginModal` 走 `signInWithOtp` 6 位验证码，开启后新用户还要点邮件确认才能登录）

### 1.5 配置站点 URL（**部署完 Cloudflare 后再回来填**）

**Authentication → URL Configuration**：

| 字段 | 填写内容 |
| --- | --- |
| Site URL | `https://<你的项目>.pages.dev` |
| Redirect URLs | `https://<你的项目>.pages.dev/**` |

有自定义域名的话，把两个都换成（或额外加上）自定义域名。**这一步不做，邮箱登录的跳转会失败。**

### 1.6 取两个密钥

**Settings → API**：复制 `Project URL` 与 `anon public` key。

> 只用到 `anon public` key。`service_role` key 绝不能放进前端环境变量。

---

## 2. Cloudflare Pages

### 2.1 连接仓库

1. 仓库推到 GitHub
2. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
3. 选择仓库和分支（一般是 `main`）

### 2.2 构建设置

| 配置项 | 值 |
| --- | --- |
| Framework preset | **Next.js (Static HTML Export)** |
| Build command | `npm run build` |
| Build output directory | `out` |
| Root directory | 仓库根目录（留空） |

### 2.3 环境变量（Production 和 Preview 都要加）

**必填**：

| 变量 | 值 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 你的 anon public key |
| `NODE_VERSION` | `22` |

**可选**：

| 变量 | 用途 |
| --- | --- |
| `NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY` | 页脚问题反馈表单 |
| `NEXT_PUBLIC_GA_ID` | Google Analytics |
| `NEXT_PUBLIC_GITHUB_LATEST_RELEASE_URL` | 新版本提示 |
| `NEXT_PUBLIC_IS_GITHUB_LOGIN` | 是否开启 GitHub OAuth（`true`/`false`） |
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry 前端上报 |
| `SENTRY_AUTH_TOKEN` | 构建时上传 Source Map（不填则跳过，构建不失败） |

### 2.4 部署

点 **Save and Deploy**。首次构建约 2–4 分钟。

---

## 3. 验证清单

- [ ] 首页能打开，基金列表和估值正常刷新
- [ ] 右上角出现登录入口 → 点击 → 输入邮箱 → 收到 6 位验证码 → 登录成功
- [ ] 登录后页头出现同步状态，改自选/持仓后上云
- [ ] 刷新页面后数据从云端恢复（换浏览器验证一次更稳）
- [ ] `/docs`、`/docs/help`、`/docs/cli/intro` 都能打开
- [ ] 随便输一个不存在的路径，展示 404 页面而不是空白
- [ ] 强制刷新（Ctrl+F5）后页面正常，说明 SW 没卡住旧版本

---

## 4. 必须知道的坑

### 4.1 `NEXT_PUBLIC_*` 是构建期内联的

这些变量会被**打进 JS 产物**，不是运行时读取。所以：

- 必须配在 Cloudflare 的**构建环境变量**里，不是运行时变量
- **改完变量必须重新部署**才生效
- 本地 `.env.local` 不会自动带上去

### 4.2 Service Worker 缓存

项目带 PWA（`public/sw.js`）。仓库里已提供 `public/_headers`，让 `/sw.js` 和 `/manifest.webmanifest` 返回 `Cache-Control: no-cache`，避免用户卡在旧版本。该文件会随构建复制到 `out/_headers`，Cloudflare Pages 自动识别。

### 4.3 路由与 404

Cloudflare Pages 会把 `/xxx.html` 重定向到 `/xxx`，所以 `[[...slug]]` 导出的多级路由能正常访问；`out/404.html` 自动接管未匹配路径。**不需要**配 SPA 重写规则。

### 4.4 Sentry

`next.config.js` 里挂了 `withSentryConfig`。没有 `SENTRY_AUTH_TOKEN` 时只会跳过 Source Map 上传，**不会导致构建失败**。

---

## 5. 可选：wrangler CLI 手动上传

不把仓库连到 Cloudflare 时：

```bash
# 1. 本地构建（需要 .env.local 里已有 Supabase 变量）
npm run build

# 2. 部署到 Pages（一次性创建项目）
npx wrangler pages deploy out --project-name real-time-fund

# 或者按 wrangler.jsonc 部署为 Workers Static Assets
npx wrangler deploy
```

`wrangler.jsonc` 已配好：

```jsonc
{
  "name": "real-time-fund",
  "assets": {
    "directory": "./out",
    "html_handling": "auto-trailing-slash",
    "not_found_handling": "404-page"
  }
}
```

> 走 GitHub 自动构建时 `wrangler.jsonc` 不参与构建，仅 CLI 部署时生效。

---

## 6. 成本

| 服务 | 免费额度 | 本项目是否够用 |
| --- | --- | --- |
| Cloudflare Pages | 无限带宽、每月 500 次构建 | 够用 |
| Supabase | 免费版 500 MB 数据库、50k MAU | 够用（配置是单行 JSON） |

---

## 7. 回滚

- **前端**：Cloudflare Pages → Deployments → 选上一个成功部署 → **Rollback**
- **数据库**：Supabase 免费版无自动备份，改表结构前先导出 `user_configs` 数据
