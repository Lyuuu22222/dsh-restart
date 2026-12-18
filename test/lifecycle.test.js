import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

test('the restart worker survives a real Host exit on Windows', {
  skip: process.platform !== 'win32', timeout: 18000
}, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh restart-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10 }))
  for (const file of ['host.js', 'supervisor.mjs', 'recovery.mjs', 'package.json']) {
    copyFileSync(new URL('../' + file, import.meta.url), join(dir, file))
  }
  // Substitute a harmless worker. The marker must be written after the Node
  // process that initiated restart has gone away. Never open a real desktop.
  writeFileSync(join(dir, 'relaunch.ps1'), `
    $ErrorActionPreference = 'Stop'
    $target = ConvertFrom-Json -InputObject $env:DSH_RESTART_TARGET
    $backend = [Diagnostics.Process]::GetProcessById($target.host)
    $null = $backend.Handle
    [Console]::WriteLine('ready')
    if ([Console]::ReadLine() -ne 'go') { exit 5 }
    if (-not $backend.WaitForExit(5000)) { exit 8 }
    Start-Sleep -Milliseconds 350
    [IO.File]::WriteAllText((Join-Path $target.profile 'survived'), 'ok')
    exit 9
  `)
  const host = spawn(process.execPath, ['--input-type=module', '-e', `
    import { route } from './host.js'
    const runtime = {
      platform: 'win32', connected: true, pid: process.pid, ppid: process.ppid,
      execPath: 'C:/Fixture/DeepSeek Harness.exe',
      argv: ['', '/@deepseek-ai/dsh-desktop-host/lib/index.js', '', process.cwd()]
    }
    await route(runtime, undefined, undefined, () => ({ revision: 'idle' })).handler({
      method: 'POST', headers: { 'x-dsh-restart': 'confirmed', 'x-dsh-activity': 'idle' },
      socket: { remoteAddress: '127.0.0.1' }
    }, {
      writeHead(status) { this.status = status },
      end() { process.exit(this.status === 202 ? 0 : 1) }
    }, { principal: { kind: 'owner' } })
  `], { cwd: dir, windowsHide: true, stdio: 'ignore' })
  const [status] = await once(host, 'exit')
  assert.equal(status, 0)
  const marker = join(dir, 'survived')
  for (let i = 0; i < 60 && !existsSync(marker); i++) await wait(100)
  assert.ok(existsSync(marker))
})
