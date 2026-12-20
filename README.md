# 许愿台 · 手机连接云中继

零依赖 Node 服务：电脑和手机都主动连到它，按 `hostId` 转发**端到端加密**的消息；同时托管手机端页面（`mobile/`）。
中继看不到对话 / 项目 / 文件名，不存数据，也不需要数据库。

## 部署到 Altare（App Hosting · Always Free）

1. 打开 https://console.altare.gg/apps → **New app** → **GitHub repository** → 粘贴本仓库地址（公开仓库不用装 GitHub App）。
2. **Build and run** 核对：Runtime `Node.js`（24 默认 / 22 均可）、Root directory 留空、Start command `npm start`（或由 `Procfile` 识别为 `node server/relay.js`）。
3. Region 选 **Singapore (sg-sgp)**（离国内最近，Always Free 可用），Size 选最小档（256 MB 内存足够）。
4. 创建后进入 **Deployments → Settings → Health and caching**，健康检查路径填 `/health`。
5. 上线地址形如 `https://<app名>.go.altare.global`（HTTPS 由 Altare 自动签发，WebSocket 走 `wss://<app名>.go.altare.global/relay`）。

验证：

```sh
curl https://<app名>.go.altare.global/health
# {"ok":true,"service":"wishloom-relay","hosts":0,"clients":0,"time":...}
```

## 本地运行

```sh
npm start                      # 默认 0.0.0.0:7711
PORT=8080 npm start            # 指定端口
npm run check                  # 自检：/health + 首页 + WS /relay 握手
```

环境变量：`PORT`（默认 7711）、`HOST`（默认 0.0.0.0）、`RELAY_MOBILE_DIR`（默认 `../mobile`）。

## 电脑端（许愿台）配置

1. 许愿台 → 设置 → **手机连接** → 打开「允许手机连接」。
2. 在「外网访问（云中继）」里填中继地址 `https://<app名>.go.altare.global` → 保存并连接，状态应变成「已连上中继」。
3. 点「生成配对码」：二维码会自动带上 `&host=`（云中继二维码）。
4. 手机扫码 → 打开中继上的移动端页面 → 自动经中继配对；之后在外网也能对话、看和改项目（内容端到端加密）。

## 文件说明

- `server/relay.js`：中继服务（单文件，只用 Node 自带模块）
- `mobile/`：手机端 PWA（中继直接托管；非 HTTPS 下浏览器不提供 WebCrypto，所以必须经 HTTPS 打开）
- `scripts/self-check.mjs`：本地自检脚本
