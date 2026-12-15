import { createApp } from './app.js'

const local = createApp()
const port = Number(process.env.API_PORT ?? 4174)
const host = process.env.API_HOST ?? '127.0.0.1'
const server = local.app.listen(port, host, () => {
  local.worker.start()
  console.log(`FlashQueue Local API listening on http://${host}:${port}/api`)
})
let closing = false
function close() {
  if (closing) return
  closing = true
  server.close(() => {
    void local.close()
  })
}
process.on('SIGINT', close)
process.on('SIGTERM', close)
