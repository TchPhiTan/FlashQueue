import express from 'express'
import { resolve } from 'node:path'
import { createApp } from '../../api/app.js'

// Serve the same built SPA, routes and worker against a fresh database on each test run.
const runtime = createApp({ path: ':memory:' })
const directory = resolve('dist/web')
runtime.app.use(express.static(directory))
runtime.app.get('/{*path}', (_request, response) => response.sendFile(resolve(directory, 'index.html')))
const server = runtime.app.listen(4187, '127.0.0.1', () => runtime.worker.start())
process.once('SIGTERM', () =>
  server.close(() => {
    void runtime.close()
  }),
)
