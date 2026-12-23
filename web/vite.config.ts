/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Trình duyệt chỉ nói chuyện với :5173; Vite chuyển /api và /health sang assistant_api (:8000)
// -> không cần CORS, đường dẫn API ở frontend luôn là tương đối ("/api/...").
const BACKEND = 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Đọc .env ở gốc dự án (chung với backend). Vite chỉ đưa biến có tiền tố VITE_ ra trình duyệt —
  // hiện chỉ VITE_DEMO_ACCOUNTS (đăng nhập nhanh khi demo); khóa API, mật khẩu CSDL không lộ.
  envDir: '..',
  server: {
    port: 5173,
    // Cổng bận thì báo lỗi thay vì lặng lẽ chuyển sang 5174: địa chỉ demo luôn cố định và
    // run_all.ps1 -Watch biết chắc phải canh cổng nào.
    strictPort: true,
    proxy: {
      '/api': { target: BACKEND, changeOrigin: true },
      '/health': { target: BACKEND, changeOrigin: true },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
