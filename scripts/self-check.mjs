// 自检：起一个临时合并网关（中继 + 账号服务），验证 /health、手机端首页、WS /relay 握手、
// 以及「没配 SMTP 时 /auth/* 被关掉（503）」。node scripts/self-check.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.SELF_CHECK_PORT || 18711)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wishloom-selfcheck-'))
const child = spawn(process.execPath, [path.join(root, 'server', 'gateway.js')], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(PORT),
    RELAY_INTERNAL_PORT: String(PORT + 1),
    AUTH_INTERNAL_PORT: String(PORT + 2),
    AUTH_DATA_DIR: path.join(tmp, 'auth'),
    SMTP_HOST: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    AUTH_ALLOW_CONSOLE: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let logs = ''
child.stdout.on('data', (d) => { logs += d })
child.stderr.on('data', (d) => { logs += d })

const base = `http://127.0.0.1:${PORT}`
async function waitHealth() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${base}/health`)
      if (r.ok) return await r.json()
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error('网关没起来：' + logs.slice(-400))
}

try {
  const health = await waitHealth()
  assert.equal(health.ok, true)
  assert.equal(health.name, 'wishloom-gateway')
  assert.equal(health.relay.up, true)
  assert.equal(health.auth.up, true)
  assert.equal(health.auth.mailVia, 'console')
  assert.equal(health.auth.open, false)

  const home = await fetch(`${base}/`)
  assert.equal(home.status, 200)
  assert.match(home.headers.get('content-type') || '', /text\/html/)
  assert.match(await home.text(), /许愿台/)

  // 没配 SMTP：/auth/* 必须被关掉（不能把 devCode 暴露到公网）
  const blocked = await fetch(`${base}/auth/code`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'a@b.co', purpose: 'signup' }) })
  assert.equal(blocked.status, 503)

  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/relay`)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', () => reject(new Error('WS 连不上')), { once: true })
  })
  const hello = await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('等 hello-ok 超时')), 4000)
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(String(ev.data))
      if (m.type === 'hello-ok') { clearTimeout(t); resolve(m) }
    })
    ws.send(JSON.stringify({ type: 'hello', role: 'client', hostId: 'selfcheck-host' }))
  })
  assert.equal(hello.role, 'client')
  ws.close()
  console.log('self-check ok:', base)
} finally {
  try { child.kill('SIGTERM') } catch { /* ignore */ }
  setTimeout(() => {
    try { fs.rmSync(tmp, { recursive: true, force: true }) } catch { /* ignore */ }
    process.exit(process.exitCode || 0)
  }, 500)
}
