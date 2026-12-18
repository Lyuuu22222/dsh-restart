import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = '@lyuuu22222/dsh-restart'
export const inject = ['webServer']

export function desktop(runtime) {
  const { platform, argv, connected, execPath, pid, ppid } = runtime
  if (platform !== 'win32' || !connected || ppid <= 0 ||
      win32.basename(execPath).toLowerCase() !== 'deepseek harness.exe' ||
      !argv[1]?.replaceAll('\\', '/').endsWith('/@deepseek-ai/dsh-desktop-host/lib/index.js') ||
      !argv[3] || !win32.isAbsolute(argv[3])) return null
  return { exe: execPath, host: pid, shell: ppid, profile: argv[3] }
}

// A normal Windows child is killed with the Host's job when the desktop exits.
// Use IPC to keep the handshake independent of detached console handles.
function prepare(target, release) {
  const env = { ...process.env, DSH_RESTART_TARGET: JSON.stringify(target) }
  for (const key of Object.keys(env)) {
    if (/^(ELECTRON_RUN_AS_NODE|NODE_OPTIONS|NODE_CHANNEL_.*|DSH_DESKTOP_NODE_EXECUTABLE)$/i.test(key)) delete env[key]
  }
  env.ELECTRON_RUN_AS_NODE = '1'
  const helper = fileURLToPath(new URL('./supervisor.mjs', import.meta.url))
  const proc = spawn(process.execPath, [helper], {
    detached: true, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'], env
  })
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (proc.connected) proc.disconnect()
      reject(new Error('Timed out preparing restart'))
    }, 8000)
    const finish = () => {
      clearTimeout(timer)
      release()
      reject(new Error('Restart helper stopped'))
    }
    proc.once('error', finish)
    proc.once('exit', finish)
    proc.once('message', message => {
      clearTimeout(timer)
      if (message !== 'ready' || !proc.connected) {
        if (proc.connected) proc.disconnect()
        reject(new Error('Unexpected reply'))
        return
      }
      resolve(go => new Promise((sent, failed) => {
        proc.send(go ? 'go' : 'cancel', error => error ? failed(error) : sent())
      }))
    })
  })
}

// Counts only. No session names, messages or job output leave the Host.
export function activity(ctx) {
  const agents = ctx.get('agents').list()
  const registry = ctx.get('jobs')
  const jobs = new Set()
  const states = []
  let running = 0, queued = 0
  for (const agent of agents) {
    const active = agent.status === 'running'
    const count = agent.inbox.nextTurn.length + agent.inbox.nextStep.length
    if (!Number.isSafeInteger(count)) throw Error('Invalid inbox')
    if (active) running++
    queued += count
    if (active || count) states.push(JSON.stringify([agent.id, active, count]))
  }
  for (const owner of [undefined, ...agents.map(agent => agent.id)]) {
    for (const job of registry.list(owner)) {
      if (job.status === 'running' || job.status === 'stopping') jobs.add(job.id)
    }
  }
  const snapshot = JSON.stringify([states.sort(), [...jobs].sort()])
  const revision = createHash('sha256').update(snapshot).digest('hex')
  return { running, queued, jobs: jobs.size, revision }
}

export function route(runtime = process, start = prepare, locked = existsSync, inspect) {
  let pending
  return {
    kind: 'exact', path: '/@lyuuu22222/dsh-restart', auth: 'required',
    async handler(req, res, peer) {
      const reply = (code, data) => {
        res.writeHead(code, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      if (req.method !== 'POST') return reply(405)
      if (peer?.principal?.kind !== 'owner' ||
          !['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
          !['inspect', 'confirmed', 'pending'].includes(req.headers['x-dsh-restart']) ||
          ![undefined, 'same-origin'].includes(req.headers['sec-fetch-site'])) return reply(403)
      const target = desktop(runtime)
      if (!target) return reply(503)
      const action = req.headers['x-dsh-restart']
      if (action === 'pending') return reply(pending ? 202 : 204)
      const busy = () => locked(join(target.profile, 'package.json.lock'))
      if (pending || busy()) return reply(409)
      let state
      try { state = inspect() } catch { return reply(503) }
      if (action === 'inspect') return reply(200, state)
      const revision = req.headers['x-dsh-activity']
      if (revision !== state.revision) return reply(412)
      const release = () => { if (pending === release) pending = undefined }
      pending = release
      try {
        const decide = await start(target, release)
        if (res.destroyed || busy() || !runtime.connected) {
          await decide(false)
          if (!res.destroyed) reply(409)
          return
        }
        let current
        try { current = inspect() } catch {
          await decide(false)
          return reply(503)
        }
        if (current.revision !== revision) {
          await decide(false)
          return reply(412)
        }
        await decide(true)
        reply(202)
      } catch {
        release()
        if (!res.destroyed) reply(503)
      }
    }
  }
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register(route(process, prepare, existsSync, () => activity(ctx))))
}
