import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Sidebar } from './components/shared/Sidebar'
import { BottomNav } from './components/shared/BottomNav'
import { DashboardPage } from './pages/Dashboard'
import { TransactionsPage } from './pages/Transactions'
import { CategoriesPage } from './pages/Categories'
import { ServicesPage } from './pages/Services'
import { UsersPage } from './pages/Users'
import { ProfilePage } from './pages/Profile'
import { LoginPage } from './pages/Login'
import { SignupPage } from './pages/Signup'
import { VerifyEmailPage } from './pages/VerifyEmail'
import { ForgotPasswordPage } from './pages/ForgotPassword'
import { ResetPasswordPage } from './pages/ResetPassword'
import { AuthSplash, ProtectedRoute } from './components/auth/ProtectedRoute'
import { RequirePermission } from './components/auth/RequirePermission'
import { StatusMessage } from './components/shared/StatusMessage'
import { Spinner } from './components/shared/Spinner'
import { ThemeProvider } from './context/ThemeProvider'
import { AuthProvider } from './context/AuthProvider'
import { useTheme } from './context/ThemeContext'
import { useAccess } from './hooks/useAccess'
import { useBreakpoint } from './hooks/useBreakpoint'
import { radius } from './theme'
import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/verificar-email" element={<VerifyEmailPage />} />
            <Route path="/esqueci-senha" element={<ForgotPasswordPage />} />
            <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            />
          </Routes>
          <Toasts />
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}

function AppShell() {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const { me, failed, isFetching, refetch } = useAccess()

  // Nothing is drawn until the permissions are known, so no forbidden screen or menu item ever flashes.
  if (failed) {
    return (
      <main style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', background: colors.appBackground }}>
        <StatusMessage
          title="Não foi possível carregar sua conta"
          text="O servidor não respondeu. Verifique sua conexão e tente de novo."
        >
          <button type="button" className="status-action" disabled={isFetching} aria-busy={isFetching} onClick={() => void refetch()}>
            {isFetching ? <><Spinner />Carregando…</> : 'Tentar de novo'}
          </button>
        </StatusMessage>
      </main>
    )
  }
  if (!me) return <AuthSplash />

  return (
    <>
      <div data-app-shell style={{
        display: 'flex',
        flexDirection: 'row',
        height: '100dvh',
        // Keeps the content clear of the notch when a phone is held sideways.
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
        background: colors.appBackground,
        overflow: 'hidden',
      }}>
        <Sidebar />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', overflow: 'hidden' }}>
          <Routes>
            <Route path="/" element={<RequirePermission permission="basic"><DashboardPage /></RequirePermission>} />
            <Route path="/transacoes" element={<RequirePermission permission="basic"><TransactionsPage /></RequirePermission>} />
            <Route path="/servicos" element={<RequirePermission permission="services"><ServicesPage /></RequirePermission>} />
            <Route path="/categorias" element={<RequirePermission permission="basic"><CategoriesPage /></RequirePermission>} />
            <Route path="/usuarios" element={<RequirePermission permission="master"><UsersPage /></RequirePermission>} />
            <Route path="/perfil" element={<ProfilePage />} />
          </Routes>
        </div>
      </div>

      {isMobile && <BottomNav />}
    </>
  )
}

function Toasts() {
  const { colors, isDark } = useTheme()
  const { isMobile } = useBreakpoint()
  return (
    <ToastContainer
      position="bottom-right"
      autoClose={4000}
      hideProgressBar={false}
      newestOnTop
      closeOnClick
      theme={isDark ? 'dark' : 'light'}
      // On phones it floats above the BottomNav. The offset belongs to the container: as a margin of the
      // toast, the container still covered the menu and took its taps.
      style={{
        pointerEvents: 'none',
        ...(isMobile && {
          bottom: 'calc(72px + env(safe-area-inset-bottom))',
          left: 'auto',
          right: '16px',
          width: 'min(400px, calc(100vw - 32px))',
        }),
      }}
      toastStyle={{
        pointerEvents: 'auto',
        borderRadius: radius.md,
        background: colors.floatBg,
        color: colors.textPrimary,
        border: `1px solid ${colors.border}`,
        marginBottom: '8px',
      }}
    />
  )
}
