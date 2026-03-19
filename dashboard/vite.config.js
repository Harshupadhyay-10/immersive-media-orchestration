import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    hmr: { port: 5174 },
    proxy: {
      '/events': {
        target: 'http://localhost:8765',
        changeOrigin: true,
      }
    }
  }
})