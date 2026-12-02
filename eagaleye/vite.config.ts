import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

const workspaceEnvDir = fileURLToPath(new URL('..', import.meta.url))
const previewPortValue = process.env.PORT?.trim()
const previewPort = previewPortValue ? Number(previewPortValue) : 9000

if (
  !Number.isInteger(previewPort) ||
  previewPort < 1 ||
  previewPort > 65535
) {
  throw new Error('PORT must be an integer between 1 and 65535')
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, workspaceEnvDir, 'VITE_')
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:10000'
  const apiBaseUrl = env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '')

  if (mode === 'production') {
    let parsedApiBaseUrl: URL
    try {
      parsedApiBaseUrl = new URL(apiBaseUrl || '')
    } catch {
      throw new Error('VITE_API_BASE_URL must be set to the production API origin')
    }
    if (
      parsedApiBaseUrl.origin !== apiBaseUrl ||
      parsedApiBaseUrl.protocol !== 'https:' ||
      parsedApiBaseUrl.username ||
      parsedApiBaseUrl.password ||
      parsedApiBaseUrl.search ||
      parsedApiBaseUrl.hash
    ) {
      throw new Error('VITE_API_BASE_URL must be an exact HTTPS origin')
    }
  }

  return {
    envDir: workspaceEnvDir,
    envPrefix: 'VITE_',
    plugins: [react()],
    esbuild: {
      legalComments: 'none',
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            // Keep heavy optional libraries in their own async chunks so they are
            // never pulled into the initial bundle.
            if (id.includes('@vladmandic/human') || id.includes('exceljs')) return undefined
            if (id.includes('react-router') || id.includes('react-dom') || id.includes('scheduler') || id.includes('/react/')) return 'vendor'
            if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'motion'
            if (id.includes('lucide-react')) return 'icons'
            return undefined
          },
        },
      },
    },
    server: {
      port: 9000,
      strictPort: true,
      proxy: {
        '/api': { target: apiProxyTarget, changeOrigin: true },
        '/media': { target: apiProxyTarget, changeOrigin: true },
        '/health': { target: apiProxyTarget, changeOrigin: true },
        '/live': { target: apiProxyTarget, changeOrigin: true },
        '/uploads': { target: apiProxyTarget, changeOrigin: true },
        '/api-docs': { target: apiProxyTarget, changeOrigin: true },
      },
    },
    preview: {
      host: '0.0.0.0',
      port: previewPort,
      strictPort: true,
      allowedHosts: ['hansariabook.in'],
    },
  }
})
