import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The Django API runs on :8000 during development; in production both share one domain.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
  preview: { proxy: { '/api': 'http://127.0.0.1:8000' } },
})
