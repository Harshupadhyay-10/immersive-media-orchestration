import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    hmr: { port: 5174 },
    proxy: {
      '/events':      { target: 'http://localhost:8765', changeOrigin: true },
      '/run':         { target: 'http://localhost:8765', changeOrigin: true },
      '/restart':     { target: 'http://localhost:8765', changeOrigin: true },
      '/stop':        { target: 'http://localhost:8765', changeOrigin: true },
      '/demo-status': { target: 'http://localhost:8765', changeOrigin: true },
    }
  }
})
