import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { join, win32 } from 'node:path'
import { createInterface } from 'node:readline'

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

// Only this package supplies the command. No HTTP input is forwarded to Windows.
function prepare(target, release) {
  const command = readFileSync(new URL('./relaunch.ps1', import.meta.url), 'utf8')
  const env = { ...process.env, DSH_RESTART_TARGET: JSON.stringify(target) }
  for (const key of Object.keys(env)) {
    if (/^(ELECTRON_RUN_AS_NODE|NODE_OPTIONS|NODE_CHANNEL_FD|DSH_DESKTOP_NODE_EXECUTABLE)$/i.test(key)) delete env[key]
  }
  const ps = join(env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const proc = spawn(ps, ['-NoProfile', '-NonInteractive', '-Command', command], {
    // Windows PowerShell needs working standard handles for the readiness handshake.
    windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], env
  })
  return new Promise((resolve, reject) => {
    const lines = createInterface({ input: proc.stdout })
    const timer = setTimeout(() => {
      proc.stdin.destroy()
      reject(new Error('Timed out preparing restart'))
    }, 8000)
    const finish = () => {
      clearTimeout(timer)
      release()
      reject(new Error('Restart helper stopped'))
    }
    proc.once('error', finish)
    proc.once('exit', finish)
    proc.stdin.on('error', () => reject(new Error('Restart pipe closed')))
    lines.once('line', line => {
      clearTimeout(timer)
      if (line === 'ready') resolve(go => proc.stdin.end(go ? 'go\n' : 'cancel\n'))
      else {
        proc.stdin.destroy()
        reject(new Error('Unexpected reply'))
      }
    })
  })
}

export function route(runtime = process, start = prepare, locked = existsSync) {
  let pending = false
  return {
    kind: 'exact', path: '/@lyuuu22222/dsh-restart', auth: 'required',
    async handler(req, res, peer) {
      const reply = code => {
        res.writeHead(code, { 'Cache-Control': 'no-store' })
        res.end()
      }
      if (req.method !== 'POST') return reply(405)
      if (peer?.principal?.kind !== 'owner' ||
          !['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
          req.headers['x-dsh-restart'] !== 'confirmed' ||
          ![undefined, 'same-origin'].includes(req.headers['sec-fetch-site'])) return reply(403)
      const target = desktop(runtime)
      if (!target) return reply(503)
      const busy = () => locked(join(target.profile, 'package.json.lock'))
      if (pending || busy()) return reply(409)
      pending = true
      const release = () => { pending = false }
      try {
        const decide = await start(target, release)
        if (res.destroyed || busy() || !runtime.connected) {
          decide(false)
          if (!res.destroyed) reply(409)
          return
        }
        decide(true)
        reply(202)
      } catch {
        release()
        if (!res.destroyed) reply(503)
      }
    }
  }
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register(route()))
}
