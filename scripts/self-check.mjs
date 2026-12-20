// 自检：起一个临时中继，验证 /health、手机端首页、WS /relay 握手。node scripts/self-check.mjs
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRelayServer } from '../server/relay.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const relay = createRelayServer({ host: '127.0.0.1', port: 0, mobileDir: path.join(root, 'mobile'), log: { log() {} } })
const { port } = await relay.start()
const base = `http://127.0.0.1:${port}`

const health = await (await fetch(`${base}/health`)).json()
assert.equal(health.ok, true)
assert.equal(health.service, 'wishloom-relay')

const home = await fetch(`${base}/`)
assert.equal(home.status, 200)
assert.match(home.headers.get('content-type') || '', /text\/html/)
assert.match(await home.text(), /许愿台/)

const ws = new WebSocket(`ws://127.0.0.1:${port}/relay`)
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
await relay.stop()
console.log('self-check ok:', base)
