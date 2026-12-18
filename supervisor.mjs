import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { reopen } from './recovery.mjs'
import { createInterface } from 'node:readline'

if (!process.connected) process.exit(1)
const target = JSON.parse(process.env.DSH_RESTART_TARGET)
if (target.host !== process.ppid) process.exit(1)
delete process.env.ELECTRON_RUN_AS_NODE
const command = readFileSync(new URL('./relaunch.ps1', import.meta.url), 'utf8')
const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
const worker = spawn(ps, ['-NoProfile', '-NonInteractive', '-Command', command], {
  windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
})
delete process.env.DSH_RESTART_TARGET

let ready = false
let committed = false
const timeout = setTimeout(() => process.exit(1), 75000)
const cancel = () => {
  if (!committed) worker.stdin.destroy()
}
process.once('disconnect', cancel)
process.on('error', cancel)
worker.stdin.on('error', cancel)
createInterface({ input: worker.stdout }).once('line', line => {
  if (line !== 'ready' || !process.connected) return cancel()
  ready = true
  process.send('ready')
})
process.once('message', message => {
  if (!ready || message !== 'go') return cancel()
  // From here on, losing the Host connection is part of a successful restart.
  committed = true
  worker.stdin.end('go\n')
})
worker.once('exit', code => {
  clearTimeout(timeout)
  if (process.connected) process.disconnect()
  if (!committed || code !== 0) return
  reopen(target.exe)
})
