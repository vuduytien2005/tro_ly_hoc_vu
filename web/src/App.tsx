import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import StudentLayout from './components/StudentLayout'
import { RequireRole, homeFor, useAuth } from './lib/auth'
import LoginPage from './pages/LoginPage'

// Mỗi trang tải riêng khi mở lần đầu: trang đăng nhập không phải tải trình hiển thị markdown của
// chat, sinh viên không phải tải thư viện biểu đồ của quản trị. Layout bọc <Outlet> bằng Suspense
// nên thanh bên vẫn hiện trong lúc tải.
const ChatPage = lazy(() => import('./pages/ChatPage'))
const StudyPage = lazy(() => import('./pages/StudyPage'))
const ProceduresPage = lazy(() => import('./pages/ProceduresPage'))
const AdminLayout = lazy(() => import('./components/AdminLayout'))
const OverviewPage = lazy(() => import('./pages/admin/OverviewPage'))
const DocumentsPage = lazy(() => import('./pages/admin/DocumentsPage'))
const RetrievalPage = lazy(() => import('./pages/admin/RetrievalPage'))
const McpPage = lazy(() => import('./pages/admin/McpPage'))
const AuditPage = lazy(() => import('./pages/admin/AuditPage'))
const StatsPage = lazy(() => import('./pages/admin/StatsPage'))
const AccountsPage = lazy(() => import('./pages/admin/AccountsPage'))
const StudentsPage = lazy(() => import('./pages/admin/StudentsPage'))
const SectionsPage = lazy(() => import('./pages/admin/SectionsPage'))
const RequestsPage = lazy(() => import('./pages/admin/RequestsPage'))
const KnowledgePage = lazy(() => import('./pages/admin/KnowledgePage'))

function Home() {
  const { user, loading } = useAuth()
  if (loading) return null
  return <Navigate to={user ? homeFor(user.vai_tro) : '/login'} replace />
}

const loading = (
  <div className="flex h-full items-center justify-center text-slate-500">Đang tải…</div>
)

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireRole role="sinh_vien">
            <StudentLayout />
          </RequireRole>
        }
      >
        {/* Một route cho cả /chat và /chat/:id: tạo hội thoại mới không làm remount trang
            -> luồng SSE của câu hỏi đầu tiên không bị cắt. */}
        <Route path="/chat/:id?" element={<ChatPage />} />
        <Route path="/hoc-tap" element={<StudyPage />} />
        <Route path="/thu-tuc" element={<ProceduresPage />} />
      </Route>
      {/* Sinh viên vào /admin -> RequireRole chuyển về /chat */}
      <Route
        path="/admin"
        element={
          <RequireRole role="admin">
            <Suspense fallback={loading}>
              <AdminLayout />
            </Suspense>
          </RequireRole>
        }
      >
        <Route index element={<Navigate to="/admin/tong-quan" replace />} />
        <Route path="tong-quan" element={<OverviewPage />} />
        <Route path="tai-lieu" element={<DocumentsPage />} />
        <Route path="thu-truy-xuat" element={<RetrievalPage />} />
        <Route path="mcp" element={<McpPage />} />
        <Route path="nhat-ky" element={<AuditPage />} />
        <Route path="thong-ke" element={<StatsPage />} />
        <Route path="tai-khoan" element={<AccountsPage />} />
        <Route path="sinh-vien" element={<StudentsPage />} />
        <Route path="lop-hoc-phan" element={<SectionsPage />} />
        <Route path="don-tu" element={<RequestsPage />} />
        <Route path="tri-thuc" element={<KnowledgePage />} />
        <Route path="*" element={<Navigate to="/admin/tong-quan" replace />} />
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
