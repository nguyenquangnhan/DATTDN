'use client'

import { useState } from 'react'
import { Eye, EyeOff, Mail, Lock, User, Sparkles, ArrowRight, Loader2, Sun, Moon } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

export default function AuthModal() {
  const { login, register, loginWithGoogle } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [form, setForm] = useState({ email: '', password: '', fullName: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      if (mode === 'login') {
        await login(form.email, form.password)
      } else {
        if (!form.fullName.trim()) {
          setError('Vui lòng nhập họ và tên')
          setLoading(false)
          return
        }
        await register(form.email, form.password, form.fullName)
      }
    } catch (err) {
      setError(err.message || 'Đã có lỗi xảy ra. Vui lòng thử lại.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 sm:p-6 overflow-hidden transition-colors duration-200">
      {/* Top-right Theme Toggle */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20">
        <button
          type="button"
          onClick={toggleTheme}
          className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-amber-300 shadow-md backdrop-blur-md transition-all"
          title={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
          aria-label="Chuyển đổi giao diện sáng/tối"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Decorative ambient orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-24 -left-16 w-80 sm:w-96 h-80 sm:h-96 rounded-full bg-blue-500/15 dark:bg-blue-500/20 blur-3xl" />
        <div className="absolute -bottom-24 -right-16 w-96 sm:w-[460px] h-96 sm:h-[460px] rounded-full bg-violet-500/15 dark:bg-violet-500/20 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-[430px] animate-fade-in">
        {/* Logo & Brand */}
        <div className="text-center mb-6 sm:mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl mb-3.5 bg-gradient-to-br from-blue-600 to-violet-600 shadow-lg shadow-blue-500/30">
            <Sparkles className="h-7 w-7 sm:h-8 sm:w-8 text-white" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight gradient-text mb-1.5">
            DocuGraph RAG
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Nền tảng trích xuất &amp; hỏi đáp tài liệu thông minh
          </p>
        </div>

        {/* Auth Card */}
        <div className="glass-card rounded-3xl p-6 sm:p-8 shadow-2xl">
          {/* Tab switcher */}
          <div className="flex bg-slate-100 dark:bg-slate-800/80 rounded-xl p-1 mb-6 border border-slate-200/70 dark:border-slate-700/60">
            {['login', 'register'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m)
                  setError('')
                  setForm({ email: '', password: '', fullName: '' })
                }}
                className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 ${
                  mode === m
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {m === 'login' ? 'Đăng nhập' : 'Đăng ký'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full name field (register only) */}
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Họ và tên
                </label>
                <div className="relative">
                  <User className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    id="auth-fullname"
                    name="fullName"
                    type="text"
                    value={form.fullName}
                    onChange={handleChange}
                    placeholder="Nguyễn Văn A"
                    required
                    className="w-full pl-10 pr-4 py-2.5 input-dark rounded-xl text-sm"
                  />
                </div>
              </div>
            )}

            {/* Email */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Email
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="name@example.com"
                  required
                  className="w-full pl-10 pr-4 py-2.5 input-dark rounded-xl text-sm"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Mật khẩu{' '}
                {mode === 'register' && (
                  <span className="font-normal text-slate-400 dark:text-slate-500">
                    (ít nhất 6 ký tự)
                  </span>
                )}
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="w-full pl-10 pr-11 py-2.5 input-dark rounded-xl text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 transition-colors"
                  aria-label="Hiện/ẩn mật khẩu"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Error message */}
            {error && (
              <div className="bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-red-600 dark:text-red-300 flex items-center gap-2">
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            {/* Submit button */}
            <button
              id="auth-submit"
              type="submit"
              disabled={loading}
              className="w-full py-3 btn-primary rounded-xl text-sm sm:text-[15px] font-bold flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25 mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <span>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700/80" />
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">hoặc</span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700/80" />
          </div>

          {/* Google Sign-In */}
          <GoogleSignInButton onSuccess={loginWithGoogle} />

          {/* Features teaser */}
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex gap-1.5 sm:gap-2 flex-wrap justify-center">
            {['📁 PDF & Ảnh OCR', '🌐 URL', '💬 Hybrid GraphRAG', '📊 Knowledge Graph'].map((f) => (
              <span
                key={f}
                className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/80 px-2.5 py-1 rounded-full border border-slate-200/80 dark:border-slate-700/80"
              >
                {f}
              </span>
            ))}
          </div>
        </div>

        <p className="text-center mt-5 text-xs text-slate-400 dark:text-slate-500">
          Bằng cách tiếp tục, bạn đồng ý với Điều khoản dịch vụ của chúng tôi.
        </p>
      </div>
    </div>
  )
}

// ── Google Sign-In Button ─────────────────────────────────────────────────────

function GoogleSignInButton({ onSuccess }) {
  const [loading] = useState(false)

  const handleGoogleClick = () => {
    alert('Để sử dụng đăng nhập Google, vui lòng điền GOOGLE_CLIENT_ID vào backend/.env và tích hợp Google Sign-In SDK ở frontend.')
  }

  return (
    <button
      id="google-signin-btn"
      type="button"
      onClick={handleGoogleClick}
      disabled={loading}
      className="w-full py-3 px-4 bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/90 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2.5 transition-all shadow-sm"
    >
      <svg width="18" height="18" viewBox="0 0 18 18">
        <path fill="#4285F4" d="M16.51 8H8.98v3h4.3c-.18 1-.74 1.48-1.6 2.04v2.01h2.6a7.8 7.8 0 0 0 2.38-5.88c0-.57-.05-.66-.15-1.18z" />
        <path fill="#34A853" d="M8.98 17c2.16 0 3.97-.72 5.3-1.94l-2.6-2a4.8 4.8 0 0 1-7.18-2.54H1.83v2.07A8 8 0 0 0 8.98 17z" />
        <path fill="#FBBC05" d="M4.5 10.52a4.8 4.8 0 0 1 0-3.04V5.41H1.83a8 8 0 0 0 0 7.18l2.67-2.07z" />
        <path fill="#EA4335" d="M8.98 4.18c1.17 0 2.23.4 3.06 1.2l2.3-2.3A8 8 0 0 0 1.83 5.4L4.5 7.49a4.77 4.77 0 0 1 4.48-3.31z" />
      </svg>
      <span>Đăng nhập với Google</span>
    </button>
  )
}
