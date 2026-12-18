import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { launch, reopen } from '../recovery.mjs'

test('retry spawn failures and stop on first successful launch', async () => {
  const delays = []
  let attempts = 0
  const ok = await reopen('fixed.exe', exe => {
    assert.equal(exe, 'fixed.exe')
    if (++attempts === 1) throw Error('spawn')
    return attempts === 3
  }, ms => delays.push(ms))
  assert.equal(ok, true)
  assert.deepEqual(delays, [1500, 4000])
  assert.equal(await reopen('fixed.exe', () => true, () => assert.fail()), true)
})

test('missing executable stops after three real spawn failures', async () => {
  let attempts = 0
  assert.equal(await reopen(join(process.execPath, 'missing.exe'), exe => {
    attempts++
    return launch(exe)
  }, () => {}), false)
  assert.equal(attempts, 3)
})
