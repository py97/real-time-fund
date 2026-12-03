# 登录与云同步配置（Supabase）

看鸡宝的账号登录、云端同步都基于 Supabase。代码已完整，只差一个 Supabase 项目。
未配置时应用可正常使用（纯本地 localStorage 模式），只是不能登录。

## 一、创建项目

1. 打开 https://supabase.com 注册并新建一个免费项目（Free 套餐够用）
2. 记下项目所在地域（Region），建议选 Singapore 或 Tokyo，国内访问更快

## 二、拿到两个密钥

项目后台 → **Project Settings → API**：

| 名称 | 取值 | 用途 |
|---|---|---|
| Project URL | `https://xxxxx.supabase.co` | 填 `NEXT_PUBLIC_SUPABASE_URL` |
| anon public key | `eyJhbGci...`（很长一串） | 填 `NEXT_PUBLIC_SUPABASE_ANON_KEY` |

> anon key 是公开密钥，可以暴露在前端；**不要**把 `service_role` 密钥填进来。

## 三、建表

项目后台 → **SQL Editor** → New query，把 `doc/supabase.sql` 全部内容贴进去执行。
执行成功后会创建用户配置、基金、分组、交易等数据表，并带好 RLS 行级权限策略。

## 四、开启邮箱验证码登录

项目后台 → **Authentication → Providers → Email**：

- 保持 **Enable Email provider** 打开
- **Confirm email** 建议关闭（否则新用户还要点邮件里的确认链接才能登录）
- 登录方式使用 **OTP 验证码**（本项目 `LoginModal` 走 `signInWithOtp`，用户收 6 位码登录，无需密码）

## 五、配置环境变量

在项目根目录创建 `.env.local`（可复制 `env.example`）：

```bash
NEXT_PUBLIC_SUPABASE_URL=https://你的项目.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=你的_anon_public_key
```

**本地开发**：改完要重启 `npm run dev`（环境变量在构建时注入）。

**Vercel 部署**：项目 → Settings → Environment Variables，加同样两个变量，
然后 **重新部署**。注意 `NEXT_PUBLIC_` 前缀的变量是构建期内联的，
只改变量不重新部署不会生效。

## 六、验证

1. 页面右上角出现登录入口，点击弹出「邮箱登录」
2. 输入邮箱 → 收到 6 位验证码 → 填入 → 登录成功
3. 页头出现同步状态图标，改动自选/持仓后会上云

## 常见问题

| 现象 | 原因 |
|---|---|
| 提示「登录尚未启用」 | 没建 `.env.local`，或改了没重启 dev server |
| 收到邮件但填码失败 | Supabase 默认限制每小时发送次数，等一会再试 |
| 登录后数据没同步 | 没执行 `doc/supabase.sql`，缺表或缺 RLS 策略 |
| Vercel 上登录报错但本地正常 | 线上没加环境变量，或加了没重新部署 |
