import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

/**
 * Demo vs REST is decided at build time. Production builds default to REST so no demo
 * code or localhost fallback ships unless explicitly built with VITE_BACKEND_MODE=demo.
 */
function isDemoBuild(command: 'build' | 'serve', mode: string): boolean {
  const raw = (loadEnv(mode, process.cwd(), 'VITE_').VITE_BACKEND_MODE ?? '').trim().toLowerCase()
  if (raw === 'demo') return true
  if (raw === 'rest' || mode === 'rest') return false
  return command === 'serve' || mode === 'demo'
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => ({
  define: {
    __ASSIGNX_DEMO__: JSON.stringify(isDemoBuild(command, mode)),
  },
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
          if (/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion'
          if (id.includes('node_modules/socket.io-client/') || id.includes('node_modules/engine.io-client/')) return 'realtime'
          if (id.includes('node_modules/lucide-react/')) return 'icons'
          return undefined
        },
      },
    },
  },
}))
