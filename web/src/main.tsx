import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { ApiError } from './lib/api'
import { AuthProvider } from './lib/AuthProvider'
import { reloadForNewBuild } from './lib/lazyPage'
import './index.css'

// Web vừa được đóng gói lại khi tab đang mở: tệp trang cũ không còn -> tải lại một lần để lấy bản mới
window.addEventListener('vite:preloadError', () => void reloadForNewBuild())

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Không thử lại lỗi do người dùng (4xx): vô ích và làm chậm báo lỗi
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
