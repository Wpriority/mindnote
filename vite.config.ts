import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true
  },
  server: {
    port: 5173,
    strictPort: true,
    watch: {
      // Electron 的 userData / 临时目录 / 构建产物不要让 Vite 监听，
      // 否则 Windows 上会因 Cookies 等文件被占用触发 EBUSY 崩溃
      ignored: ['**/.userdata/**', '**/.tmp/**', '**/dist/**', '**/.electron-cache/**']
    }
  }
})
