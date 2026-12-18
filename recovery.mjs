import { spawn } from 'node:child_process'
import { dirname } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

// A clean exit can be an intentional quit or single-instance handoff.
// Never retry it, and never start a second copy while a child is alive.
export function launch(exe, observe = 12000) {
  return new Promise(resolve => {
    const app = spawn(exe, [], { cwd: dirname(exe), detached: true, stdio: 'ignore' })
    const timer = setTimeout(() => {
      app.unref()
      resolve(true)
    }, observe)
    app.once('error', () => {
      clearTimeout(timer)
      resolve(false)
    })
    app.once('exit', code => {
      clearTimeout(timer)
      resolve(code === 0)
    })
  })
}

export async function reopen(exe, attempt = launch, pause = wait) {
  for (const delay of [0, 1500, 4000]) {
    if (delay) await pause(delay)
    try {
      if (await attempt(exe)) return true
    } catch { /* A synchronous spawn failure is retryable too. */ }
  }
  return false
}
