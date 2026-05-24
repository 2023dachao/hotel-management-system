# 酒店管理系统

基于 Next.js 14 App Router + TypeScript + Prisma + Supabase PostgreSQL 的多酒店 / 多租户酒店管理系统。当前版本已包含酒店后台、平台超级管理员后台、登录鉴权、角色权限、多酒店数据隔离、房态、预订、入住、退房、客户、财务、押金、报表、操作日志、数据备份导出和恢复预检。

## 技术栈

- Next.js 14 App Router
- TypeScript
- TailwindCSS
- Prisma
- Supabase PostgreSQL
- shadcn/ui 风格基础组件
- React Hook Form
- Zod
- JWT HttpOnly Cookie 登录鉴权

## 已完成模块

- 登录系统和 JWT 会话
- 酒店后台首页 / 仪表盘
- 房型管理
- 房间管理
- 入住管理
- 退房管理
- 预订管理
- 客户管理
- 财务统计 / 收银管理
- 押金收取、退还、扣款、补收逻辑
- 员工管理
- 预设角色权限说明
- 多酒店 / 多租户 `hotelId` 数据隔离
- 平台超级管理员后台
- 系统设置
- 报表中心和 Excel 导出
- 操作日志
- 数据备份导出和恢复预检

## 本地开发启动命令

在项目根目录执行：

```powershell
npm.cmd install
npx.cmd prisma validate
npx.cmd prisma migrate deploy
npx.cmd prisma generate
npm.cmd run prisma:seed
npm.cmd run dev
```

本地访问地址：

```text
http://localhost:3000
```

说明：

- 如果是全新本地数据库，也可以在确认不会影响线上数据的前提下使用 `npx.cmd prisma migrate dev`。
- 连接 Supabase 或生产数据库时，优先使用 `npx.cmd prisma migrate deploy`。

## 生产环境部署命令

部署前先在服务器或部署平台配置 `.env` 中的真实环境变量，然后执行：

```powershell
npm.cmd install
npx.cmd prisma validate
npx.cmd prisma migrate deploy
npx.cmd prisma generate
npm.cmd run build
npm.cmd run start
```

生产环境初始化账号只在首次部署或需要补齐权限种子数据时执行：

```powershell
npm.cmd run prisma:seed
```

注意：

- 生产数据库迁移必须使用 `npx.cmd prisma migrate deploy`。
- 禁止在生产数据库执行 `prisma migrate reset`、`prisma db push --force-reset` 或任何会清空 Supabase 数据的 reset 操作。
- 每次上线前必须先备份 Supabase 数据库。

## 必须配置的环境变量

从 `.env.example` 复制一份 `.env`，再填写真实值：

```powershell
Copy-Item .env.example .env
```

| 变量 | 是否敏感 | 是否可提交真实值到 GitHub | 说明 |
| --- | --- | --- | --- |
| `DATABASE_URL` | 是 | 否 | 应用运行时数据库连接，建议使用 Supabase Transaction pooler |
| `DIRECT_URL` | 是 | 否 | Prisma migration 直连数据库地址 |
| `JWT_SECRET` | 是 | 否 | JWT 签名密钥，生产环境必须使用至少 32 位随机字符串 |
| `JWT_EXPIRES_IN_SECONDS` | 否 | 可以提交示例值 | JWT 过期时间，默认可用 `28800` |
| `AUTH_COOKIE_NAME` | 否 | 可以提交示例值 | 登录 Cookie 名称 |
| `ADMIN_LOGIN_NAME` | 建议保密 | 否 | 默认酒店管理员登录账号 |
| `ADMIN_PASSWORD` | 是 | 否 | 默认酒店管理员密码，必须使用强密码 |
| `PLATFORM_ADMIN_LOGIN_NAME` | 建议保密 | 否 | 平台超级管理员登录账号 |
| `PLATFORM_ADMIN_PASSWORD` | 是 | 否 | 平台超级管理员密码，必须使用强密码 |
| `NEXT_PUBLIC_SUPABASE_URL` | 否 | 可以提交占位符 | Supabase 项目 URL，当前预留给后续 Storage/Auth 使用 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 否 | 可以提交占位符 | Supabase anon key，属于前端公开 key，不等同于 service role key |
| `NODE_ENV` | 否 | 可以提交说明，不提交真实运行配置 | 生产环境必须为 `production` |

不要把真实 `.env`、数据库密码、JWT 密钥、管理员密码、Supabase service role key 提交到 GitHub。

## HTTPS 和 Cookie 要求

生产环境必须满足：

- 使用 HTTPS 访问系统。
- 部署环境设置 `NODE_ENV=production`。
- `NODE_ENV=production` 时，登录 Cookie 会启用 `secure`，浏览器只会在 HTTPS 下发送该 Cookie。
- 不要在生产环境使用示例 `JWT_SECRET`。

## 上线前检查清单

上线前逐项确认：

- 已完成 Supabase 数据库备份。
- `.env` 已配置真实 `DATABASE_URL` 和 `DIRECT_URL`。
- `JWT_SECRET` 已替换为至少 32 位强随机字符串。
- `ADMIN_PASSWORD` 和 `PLATFORM_ADMIN_PASSWORD` 已设置为强密码。
- 生产环境已设置 `NODE_ENV=production`。
- 生产访问地址已启用 HTTPS。
- 已执行 `npx.cmd prisma validate`。
- 已执行 `npx.cmd prisma migrate deploy`。
- 已执行 `npx.cmd prisma generate`。
- 已执行 `npm.cmd run build` 并通过。
- 没有在生产数据库执行 reset。
- 已确认 `.env` 没有提交到 GitHub。
- 已确认财务流水和操作日志不提供普通删除入口。
- 已确认备份恢复仍为预检流程，不会直接覆盖正式数据。

## 多酒店和多角色隔离测试

上线前必须至少测试以下场景：

- 酒店 A 员工只能看到酒店 A 的房间、房型、客户、预订、入住、退房、财务、报表、备份和操作日志。
- 酒店 B 员工不能通过 URL、API 参数或刷新页面看到酒店 A 的数据。
- 禁用酒店后，该酒店员工不能登录。
- 禁用员工后，该员工不能登录。
- 系统管理员可以操作本酒店全部业务。
- 店长可以查看经营数据、报表、备份和操作日志。
- 前台可以操作预订、入住、退房、客户和房间状态，但不能访问平台后台。
- 收银可以查看财务、押金和结算相关数据。
- 保洁只能查看房态并把空脏改为空净，不能访问客户、财务、报表、备份和操作日志。
- 平台超级管理员只能进入平台后台，不能直接混用酒店后台业务页面。
- 平台超级管理员可以查看平台级酒店、账号、统计、备份概览和平台操作日志。

## 数据库迁移规则

- 生产数据库迁移只使用 `npx.cmd prisma migrate deploy`。
- 禁止在生产数据库执行 reset。
- 禁止删除已有酒店、房间、房型、客户、预订、入住、退房、财务流水、员工、操作日志和多租户数据。
- 如遇 Prisma drift，优先使用非破坏性 SQL migration 修复，例如补索引或重命名索引。
- 不要直接在生产库执行未经审查的 `DROP TABLE`、`TRUNCATE`、`DELETE FROM`。

## 默认初始化账号

初始化账号来自 `.env`：

- 酒店管理员：`ADMIN_LOGIN_NAME` / `ADMIN_PASSWORD`
- 平台超级管理员：`PLATFORM_ADMIN_LOGIN_NAME` / `PLATFORM_ADMIN_PASSWORD`

生产上线前必须修改默认账号和密码，且不要把真实账号密码提交到 GitHub。

## Electron Windows 桌面客户端

当前桌面端只是一个 Windows 客户端壳，用 Electron 打开已经部署好的线上酒店管理系统地址。它不会把 Next.js 后端、Supabase 数据库、`DATABASE_URL`、`JWT_SECRET`、Supabase service role key 等敏感信息打包到本地。

### 配置线上地址

打包前修改：

```text
electron/app-config.json
```

把 `appUrl` 改成你的正式线上地址。必须满足：

- 使用 `https://` 开头。
- 不能是 `localhost`、`127.0.0.1` 或内网地址。
- 不能保留 `your-production-domain.com`、`你的正式域名.com` 这类占位域名。
- 如果你的域名会跳转到 `www` 或其他最终域名，请直接填写浏览器地址栏最终显示的 HTTPS 地址。

示例：

```json
{
  "appUrl": "https://hotel.example.com"
}
```

本地调试时也可以临时使用环境变量覆盖：

```powershell
$env:ELECTRON_APP_URL="https://你的正式域名.com"
npm.cmd run electron:dev
```

### 设置软件图标

把 Windows 图标文件放到：

```text
build/icon.ico
```

如果没有放置 `build/icon.ico`，Electron 会使用默认图标。建议 `.ico` 文件内包含 16、32、48、64、128、256 像素尺寸。

### 本地测试桌面客户端

```powershell
npm.cmd install
npm.cmd run electron:dev
```

运行后会打开一个独立窗口，窗口标题为“酒店管理系统”。登录、权限、多酒店、财务、报表、数据备份等功能仍然访问线上系统。

如果打开失败，错误弹窗会显示当前尝试打开的 `appUrl`、配置文件来源、错误码和 Electron 返回的错误描述。常见原因是 `appUrl` 仍为占位域名、没有使用 HTTPS、域名在 Electron 中被代理/防火墙拦截，或配置的不是线上系统最终跳转后的域名。

### 打包 Windows 安装包

```powershell
npm.cmd run electron:build
```

打包产物输出目录：

```text
release
```

常见安装包文件名：

```text
release/酒店管理系统-Setup-0.1.0.exe
```

### 桌面端安全规则

- 不要在 Electron 代码中写入 `DATABASE_URL`。
- 不要在 Electron 代码中写入 `DIRECT_URL`。
- 不要在 Electron 代码中写入 `JWT_SECRET`。
- 不要在 Electron 代码中写入 Supabase service role key。
- 桌面端只保存线上系统 Cookie 和浏览器会话数据。
- 所有业务逻辑、权限、多租户隔离、财务、报表和备份仍然由线上系统处理。
