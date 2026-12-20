# 许愿台 · 手机连接云中继 + 账号服务（单端口）

零依赖 Node 服务，一个容器、一个 HTTPS 域名同时提供三样东西：

| 路径 | 去向 | 作用 |
|---|---|---|
| `/relay`（WebSocket） | `server/relay.js` | 云中继：电脑和手机都主动连上来，按 `hostId` 转发端到端加密帧 |
| `/auth/*`（HTTP） | `server/auth-server.js` | 真实账号系统：注册 / 登录 / 找回密码 / 会话（SQLite，`node:sqlite`） |
| `/` 及其余 | `server/relay.js` | 手机端 PWA 页面（`mobile/`）、`/api/pair/claim` 提示等 |
| `/health` | `server/gateway.js` | 合并健康检查（含 `mailVia`：smtp / console） |

入口是 `server/gateway.js`：它监听 `$PORT`，在内部起中继（`127.0.0.1:17711`）和账号服务（`127.0.0.1:17710`），按路径转发。
子进程退出会自动重拉。

## 环境变量（Altare 应用 → 设置 → 变量）

| 变量 | 说明 |
|---|---|
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | 发信邮箱。**没配 SMTP 时 `/auth/*` 会被网关关掉（503）**——因为账号服务在无 SMTP 时会把验证码回传给客户端，只能本机自用，不能暴露公网 |
| `AUTH_DATA_DIR` | 账号库目录（默认：`/data` 存在时 `/data/auth`，否则 `<root>/.data/auth`）。Altare 上请把应用的 **Data folder** 设为 `/data`，否则重启后账号库会丢 |
| `TRUST_PROXY` | 默认 `1`：容器在 Altare 边缘反代后面，账号服务按 `X-Forwarded-For` 取客户端 IP 做限流 |
| `AUTH_ALLOW_CONSOLE` | 设为 `1` 才允许无 SMTP 时开放 `/auth/*`（只给本机调试，公网别设） |

## 本地运行

```sh
npm start                    # 合并网关：默认 0.0.0.0:7711
npm run check                # 自检：/health + 首页 + WS /relay + 未配 SMTP 时 /auth/* 被关
AUTH_ALLOW_CONSOLE=1 npm start   # 本机调试：允许无 SMTP 走 /auth/*（验证码会回传 devCode）
```

单独跑某一半：`npm run start:relay-only`（中继，默认 7711）或 `npm run start:auth-only`（账号服务，默认 7710）。

## 部署到 Altare（Docker Apps，Always Free）

1. 镜像 `node:24-alpine`，区域选有空位的免费区域（如 Portland `us-pdx`），端口 `7711`。
2. **数据文件夹** 填 `/data`（账号库落在 `/data/auth/auth.db`，重启 / 重新部署都不丢）。
3. 启动命令：
   ```sh
   sh -c "apk add --no-cache git && rm -rf /tmp/r && git clone --depth 1 https://github.com/qingqing2-cyber/wishloom-relay.git /tmp/r && exec node /tmp/r/server/gateway.js"
   ```
4. 环境变量：`SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS`、`SMTP_FROM`（QQ 邮箱：`smtp.qq.com` / `465` / 你的 QQ 邮箱 / 16 位授权码 / `许愿台 <你的邮箱>`）。
5. 上线地址形如 `https://<app名>.go.altare.global`；验证：
   ```sh
   curl https://<app名>.go.altare.global/health
   # {"ok":true,"name":"wishloom-gateway","relay":{"up":true,...},"auth":{"up":true,"mailVia":"smtp","open":true},...}
   ```

## 电脑端（许愿台）配置

- **云中继**：设置 → 手机连接 → 外网访问（云中继）填 `https://<app名>.go.altare.global` → 保存并连接。
- **登录服务**：登录页的「服务器地址」填同一个 `https://<app名>.go.altare.global`（或写进 `<数据根>/auth.json` 的 `baseUrl`），注册 / 登录即可。

## 文件说明

- `server/gateway.js`：单端口合并入口（本文件由项目 `scripts/pack-relay-deploy.mjs` 从主仓库同步）
- `server/relay.js`：云中继（单文件，零依赖）
- `server/auth-server.js` + `server/mail.js` + `server/config.example.json`：账号服务
- `mobile/`：手机端 PWA
- `scripts/self-check.mjs`：本地自检
