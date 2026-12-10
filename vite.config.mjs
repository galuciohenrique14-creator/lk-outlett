import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import { createLocalStore } from './server/local.mjs'
import { handleStore } from './server/store.mjs'
import { createLocalAdmin } from './server/local-admin.mjs'
import { validatePublicEnvironment } from './server/keys.mjs'
import { emitPageHeads } from './server/page-head.mjs'

export default defineConfig(({ mode, command }) => {
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') }
  validatePublicEnvironment(env)
  const plugin = {
    name: 'lk-outlet-store',
    configureServer(server) {
      const local = env.VITE_SUPABASE_URL ? null : createLocalStore()
      const admin = local ? createLocalAdmin().catch(() => null) : null
      server.middlewares.use('/api/store', (req, res) => handleStore(req, res, env, local, admin))
      server.httpServer?.on('close', () => { void local?.close() })
    },
  }
  return {
    server: {
      fs: {
        allow: [fileURLToPath(new URL('.', import.meta.url))],
        deny: ['**/.env*', '**/.git/**', '**/.local/**', '**/api/**', '**/server/**', '**/supabase/**', '**/*.{crt,pem,key}'],
      },
      watch: { ignored: ['**/.local/**'] },
    },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    plugins: [react(), tailwind(), emitPageHeads(), ...(command === 'serve' ? [plugin] : [])],
  }
})


