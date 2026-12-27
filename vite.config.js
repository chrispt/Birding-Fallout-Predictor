import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist'
  },
  server: {
    port: 5173
  },
  test: {
    // The app targets US users; date bugs only show west of UTC
    env: { TZ: 'America/New_York' },
    setupFiles: ['./tests/setup.js']
  }
})
