import { defineConfig, loadEnv } from 'vite'
import { api } from './server/api.ts'

// Local prototype. Never expose the key through a VITE_ variable.
export default defineConfig(({ mode }) => {
  const key = loadEnv(mode, process.cwd(), 'GEMINI_API_KEY').GEMINI_API_KEY
  return {
    server: { host: '127.0.0.1', cors: false },
    preview: { host: '127.0.0.1', cors: false },
    plugins: [
      {
        name: 'proofnote-api',
        configureServer(server) {
          server.middlewares.use(api(key, mode !== 'baseline'))
        },
        configurePreviewServer(server) {
          server.middlewares.use(api(key, mode !== 'baseline'))
        },
      },
    ],
  }
})
