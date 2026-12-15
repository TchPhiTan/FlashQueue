import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const settings = {
    host: env.WEB_HOST || '127.0.0.1',
    port: Number(env.WEB_PORT || 4173),
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:' + (env.API_PORT || 4174) },
  }
  return {
    root: 'web',
    resolve: { alias: { '@': fileURLToPath(new URL('./web/src', import.meta.url)) } },
    plugins: [react()],
    server: settings,
    preview: settings,
    build: {
      outDir: '../dist/web',
      emptyOutDir: true,
      rollupOptions: { output: { manualChunks: { charts: ['recharts'], diagram: ['@xyflow/react'] } } },
    },
  }
})
