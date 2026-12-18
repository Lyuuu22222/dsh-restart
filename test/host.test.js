import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { name, apply, route, desktop } from '../host.js'

const runtime = {
  platform: 'win32', pid: 111, ppid: 101, connected: true,
  execPath: 'C:/App/DeepSeek Harness.exe',
  argv: ['', 'C:/App/@deepseek-ai/dsh-desktop-host/lib/index.js', '', 'C:/Profile']
}
const owner = { principal: { kind: 'owner' } }
async function request(endpoint, changes = {}, peer = owner, res = {}) {
  let result
  await endpoint.handler({
    method: 'POST', headers: { 'x-dsh-restart': 'confirmed' },
    socket: { remoteAddress: '127.0.0.1' }, ...changes
  }, { writeHead(status) { result = status }, end() {}, ...res }, peer)
  return result
}

test('bundle and client register under one identity', () => {
  const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name, name)
  for (const path of Object.values(pkg.exports)) {
    for (const lang of ['zh-CN', 'en']) assert.ok(read(path.replace('*', lang)))
  }
  assert.ok(read(pkg.dsh.bundle.patch).includes("name: '" + name + "'"))
  let module
  runInNewContext(read(pkg.exports['./client']), {
    window: { __ModuleLoader__: { load(value) { module = value } } },
    location: { protocol: 'https:' }
  })
  assert.equal(module.id, name)
  module.factory().apply({ effect: () => assert.fail('Web must stay unchanged') })
})

test('disposal belongs to the DSH scope', () => {
  let closed = false
  apply({ effect: register => register()(), webServer: { register(endpoint) {
    assert.equal(endpoint.auth, 'required')
    assert.equal(endpoint.path, '/' + name)
    return () => { closed = true }
  } } })
  assert.equal(closed, true)
})

test('reject unrelated processes and disconnected hosts', () => {
  for (const delta of [{ platform: 'linux' }, { connected: false }, { argv: [] },
    { execPath: 'node.exe' }, { ppid: 0 }]) {
    assert.equal(desktop({ ...runtime, ...delta }), null)
  }
})

test('only local owner requests with explicit confirmation are eligible', async () => {
  const endpoint = route(runtime, () => assert.fail(), () => false)
  assert.equal(await request(endpoint, { method: 'GET' }), 405)
  assert.equal(await request(endpoint, {}, null), 403)
  assert.equal(await request(endpoint, {}, { principal: { kind: 'guest' } }), 403)
  assert.equal(await request(endpoint, { socket: { remoteAddress: '192.0.2.5' } }), 403)
  assert.equal(await request(endpoint, { headers: {} }), 403)
  assert.equal(await request(endpoint, { headers: {
    'x-dsh-restart': 'confirmed', 'sec-fetch-site': 'cross-site'
  } }), 403)
})

test('reject parallel requests and release the guard after failure', async () => {
  const decisions = []
  let release
  const endpoint = route(runtime, (target, done) => {
    assert.equal(target.shell, runtime.ppid)
    release = done
    return go => decisions.push(go)
  }, () => false)
  assert.deepEqual(await Promise.all([request(endpoint), request(endpoint)]), [202, 409])
  release()
  assert.equal(await request(endpoint, {}, owner, { destroyed: true }), undefined)
  assert.deepEqual(decisions, [true, false])
})

test('profile changes before and during preparation block restart', async () => {
  let locked = true
  const decisions = []
  const endpoint = route(runtime, () => {
    locked = true
    return go => decisions.push(go)
  }, () => locked)
  assert.equal(await request(endpoint), 409)
  locked = false
  assert.equal(await request(endpoint), 409)
  assert.deepEqual(decisions, [false])
})

test('helper errors allow retry', async () => {
  const endpoint = route(runtime, () => { throw Error('unavailable') }, () => false)
  assert.equal(await request(endpoint), 503)
  assert.equal(await request(endpoint), 503)
})
