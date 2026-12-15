import { spawn } from 'node:child_process'
import { once } from 'node:events'

export async function serve(production) {
  const args = production ? ['dist/server/api/index.js'] : ['--watch', '--import', 'tsx', 'api/index.ts']
  const children = [
    spawn(process.execPath, args, { stdio: 'inherit' }),
    spawn(
      process.execPath,
      ['node_modules/vite/bin/vite.js', ...(production ? ['preview'] : []), '--config', 'vite.config.ts'],
      { stdio: 'inherit' },
    ),
  ]
  const stop = () =>
    children.forEach((child) => {
      if (child.exitCode === null) child.kill('SIGTERM')
    })
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  try {
    const [code] = await Promise.race(children.map((child) => once(child, 'exit')))
    process.exitCode = code ?? 0
  } finally {
    stop()
  }
}
