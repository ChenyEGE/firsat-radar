/**
 * Geliştirme başlatıcısı: API/tarama sunucusu + Vite ön yüzünü birlikte çalıştırır.
 *   npm run dev      -> ikisi birlikte
 *   npm run dev:web  -> yalnızca Vite (sunucu ayrı çalışıyorsa)
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'
const children = []

function run(label, command, args, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    env: { ...process.env, ...extraEnv },
  })
  child.on('exit', (code) => {
    if (code && code !== 0) console.error(`[${label}] çıkış kodu ${code}`)
    shutdown()
  })
  children.push(child)
}

let closing = false
function shutdown() {
  if (closing) return
  closing = true
  for (const c of children) {
    try {
      if (isWin) spawn('taskkill', ['/pid', String(c.pid), '/t', '/f'], { stdio: 'ignore' })
      else c.kill('SIGTERM')
    } catch {
      /* ignore */
    }
  }
  setTimeout(() => process.exit(0), 300)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

run('api', process.execPath, ['server/index.mjs'])
run('web', isWin ? 'npx.cmd' : 'npx', ['vite', ...process.argv.slice(2)])
