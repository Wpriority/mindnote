import { spawn } from 'node:child_process'
import electron from 'electron'

const dev = process.argv.includes('--dev')
const electronPath = typeof electron === 'string' ? electron : electron.default

if (!electronPath) {
  throw new Error('找不到 Electron 可执行文件，请先运行 pnpm install')
}

const env = { ...process.env }
// 某些环境（包括 DSH 的 shell）会全局设置 ELECTRON_RUN_AS_NODE=1，
// 导致 electron 以纯 Node 模式启动、拿不到 app 对象。这里显式清掉。
delete env.ELECTRON_RUN_AS_NODE
if (dev) {
  env.VITE_DEV_SERVER_URL = 'http://localhost:5173'
}

const child = spawn(
  electronPath,
  process.env.MINDNOTE_NO_SANDBOX === '1' ? ['--no-sandbox', '.'] : ['.'],
  { stdio: 'inherit', env }
)
child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
  } else {
    process.exit(code ?? 0)
  }
})
