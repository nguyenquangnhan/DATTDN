'use client'

import { useState, useEffect } from 'react'
import {
  Plus,
  BookOpen,
  Trash2,
  ArrowLeft,
  MessageSquare,
  Share2,
  Sparkles,
  LogOut,
  FileText,
  ChevronDown,
  Clock,
  FolderOpen,
  Sun,
  Moon,
  Users,
  Swords,
  GraduationCap,
} from 'lucide-react'
import DocumentUpload from '../components/DocumentUpload'
import ChatInterface from '../components/ChatInterface'
import DocumentList from '../components/DocumentList'
import KnowledgeGraph from '../components/KnowledgeGraph'
import StudyAssistant from '../components/StudyAssistant'
import StudyGroupsPanel from '../components/StudyGroupsPanel'
import QuizBattlePanel from '../components/QuizBattlePanel'
import AuthModal from '../components/AuthModal'
import { getNotebooks, createNotebook, deleteNotebook, getNotebook } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

export default function Home() {
  const { user, loading: authLoading, logout } = useAuth()
  const [notebooks, setNotebooks] = useState([])
  const [selectedNotebook, setSelectedNotebook] = useState(null)
  const [isCreating, setIsCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [dashboardTab, setDashboardTab] = useState('notebooks') // 'notebooks' | 'groups' | 'battle'
  const [activeTab, setActiveTab] = useState('chat') // 'chat' | 'study' | 'graph'
  const [mobilePanel, setMobilePanel] = useState('chat') // 'sources' | 'chat' | 'study' | 'graph'

  const loadNotebooks = async () => {
    setIsLoading(true)
    try {
      const data = await getNotebooks()
      setNotebooks(data || [])
    } catch (error) {
      console.error('Error loading notebooks:', error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (user) loadNotebooks()
  }, [user])

  useEffect(() => {
    if (!selectedNotebook?.id) return
    const refreshNotebook = async () => {
      try {
        const updated = await getNotebook(selectedNotebook.id)
        if (updated) {
          setSelectedNotebook(updated)
          setNotebooks((prev) =>
            prev.map((n) => (n.id === updated.id ? { ...n, source_count: updated.sources?.length ?? n.source_count } : n))
          )
        }
      } catch (err) {
        console.error('Error refreshing notebook:', err)
      }
    }
    window.addEventListener('documentsUpdated', refreshNotebook)
    return () => window.removeEventListener('documentsUpdated', refreshNotebook)
  }, [selectedNotebook?.id])

  const handleCreateNotebook = async (e) => {
    e.preventDefault()
    if (!newTitle.trim()) return

    try {
      const notebook = await createNotebook(newTitle.trim())
      setNotebooks([notebook, ...notebooks])
      setSelectedNotebook(notebook)
      setNewTitle('')
      setIsCreating(false)
      setMobilePanel('sources')
    } catch (error) {
      console.error('Error creating notebook:', error)
    }
  }

  const handleDeleteNotebook = async (id) => {
    if (!confirm('Xóa notebook này và toàn bộ tài liệu bên trong?')) return

    try {
      await deleteNotebook(id)
      setNotebooks(notebooks.filter((n) => n.id !== id))
      if (selectedNotebook?.id === id) {
        setSelectedNotebook(null)
      }
    } catch (error) {
      console.error('Error deleting notebook:', error)
    }
  }

  const handleSelectNotebook = async (notebook) => {
    try {
      const fullNotebook = await getNotebook(notebook.id)
      setSelectedNotebook(fullNotebook)
      const count = fullNotebook?.sources?.length ?? fullNotebook?.source_count ?? 0
      setMobilePanel(count > 0 ? 'chat' : 'sources')
    } catch (error) {
      console.error('Error loading notebook:', error)
      setSelectedNotebook(notebook)
    }
  }

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="animate-spin rounded-full h-9 w-9 border-2 border-blue-500/20 border-t-blue-500" />
      </div>
    )
  }

  if (!user) return <AuthModal />

  // ── Notebook workspace view ──
  if (selectedNotebook) {
    const sourceCount = selectedNotebook.sources?.length ?? selectedNotebook.source_count ?? 0

    return (
      <div className="min-h-screen flex flex-col">
        <header className="glass-card border-t-0 border-x-0 px-3 sm:px-6 py-3 sm:py-3.5 sticky top-0 z-30">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                onClick={() => setSelectedNotebook(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex-shrink-0"
                title="Quay lại danh sách"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline text-sm font-medium">Quay lại</span>
              </button>
              <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block flex-shrink-0" />
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 truncate">
                  {selectedNotebook.title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-500/25">
                <FileText className="h-3.5 w-3.5" />
                <span>{sourceCount}</span>
                <span className="hidden sm:inline">tài liệu</span>
              </span>
              <ThemeToggle />
              <UserMenu user={user} logout={logout} />
            </div>
          </div>
        </header>

        {/* Mobile / Tablet Tab Switcher (< lg) */}
        <div className="lg:hidden sticky top-[57px] sm:top-[61px] z-20 px-3 sm:px-6 pt-3 pb-1 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-md">
          <div className="grid grid-cols-4 gap-1 surface-card rounded-xl p-1">
            <button
              onClick={() => setMobilePanel('sources')}
              className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-all ${
                mobilePanel === 'sources'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shadow-sm border border-emerald-100 dark:border-emerald-500/25'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Tài liệu</span>
            </button>
            <button
              onClick={() => {
                setMobilePanel('chat')
                setActiveTab('chat')
              }}
              className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-all ${
                mobilePanel === 'chat'
                  ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 shadow-sm border border-blue-100 dark:border-blue-500/25'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Chat AI</span>
            </button>
            <button
              onClick={() => {
                setMobilePanel('study')
                setActiveTab('study')
              }}
              className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-all ${
                mobilePanel === 'study'
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 shadow-sm border border-amber-100 dark:border-amber-500/25'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Ôn tập</span>
            </button>
            <button
              onClick={() => {
                setMobilePanel('graph')
                setActiveTab('graph')
              }}
              className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-all ${
                mobilePanel === 'graph'
                  ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 shadow-sm border border-violet-100 dark:border-violet-500/25'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Đồ thị</span>
            </button>
          </div>
        </div>

        <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex-1">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* Left Panel */}
            <div
              className={`lg:col-span-4 space-y-5 animate-fade-in ${
                mobilePanel === 'sources' ? 'block' : 'hidden lg:block'
              }`}
            >
              <DocumentUpload notebookId={selectedNotebook.id} />
              <DocumentList notebookId={selectedNotebook.id} />
            </div>

            {/* Right Panel */}
            <div
              className={`lg:col-span-8 space-y-4 animate-fade-in ${
                mobilePanel === 'sources' ? 'hidden lg:block' : 'block'
              }`}
              style={{ animationDelay: '60ms' }}
            >
              {/* Desktop Tab Switcher */}
              <div className="hidden lg:flex space-x-1 surface-card rounded-xl p-1">
                <button
                  onClick={() => {
                    setActiveTab('chat')
                    setMobilePanel('chat')
                  }}
                  className={`flex-1 flex items-center justify-center space-x-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                    activeTab === 'chat'
                      ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 shadow-sm border border-blue-100/70 dark:border-blue-500/25'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" />
                  <span>Chat AI</span>
                </button>
                <button
                  onClick={() => {
                    setActiveTab('study')
                    setMobilePanel('study')
                  }}
                  className={`flex-1 flex items-center justify-center space-x-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                    activeTab === 'study'
                      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 shadow-sm border border-amber-100/70 dark:border-amber-500/25'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  <span>Tóm tắt &amp; Quiz</span>
                </button>
                <button
                  onClick={() => {
                    setActiveTab('graph')
                    setMobilePanel('graph')
                  }}
                  className={`flex-1 flex items-center justify-center space-x-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                    activeTab === 'graph'
                      ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 shadow-sm border border-violet-100/70 dark:border-violet-500/25'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Share2 className="h-4 w-4" />
                  <span>Đồ thị tri thức</span>
                </button>
              </div>

              {activeTab === 'graph' ? (
                <KnowledgeGraph notebookId={selectedNotebook.id} />
              ) : activeTab === 'study' ? (
                <StudyAssistant notebookId={selectedNotebook.id} />
              ) : (
                <ChatInterface notebookId={selectedNotebook.id} />
              )}
            </div>
          </div>
        </main>
      </div>
    )
  }

  // ── Dashboard view ──
  return (
    <div className="min-h-screen flex flex-col">
      <header className="glass-card border-t-0 border-x-0 px-4 sm:px-6 py-4 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center shadow-md shadow-blue-500/25 flex-shrink-0">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold gradient-text truncate">DocuGraph RAG</h1>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                Trích xuất &amp; Hỏi đáp tài liệu thông minh với GraphRAG
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
            <ThemeToggle />
            <UserMenu user={user} logout={logout} />
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex-1">
        {/* Dashboard Section Tabs: Notebooks | Nhóm học tập | Đấu trí Quiz */}
        <div className="flex flex-wrap gap-1.5 surface-card rounded-2xl p-1.5 mb-7 w-full sm:w-fit">
          {[
            { id: 'notebooks', label: 'Notebooks', icon: BookOpen },
            { id: 'groups', label: 'Nhóm học tập', icon: Users },
            { id: 'battle', label: 'Đấu trí Quiz', icon: Swords },
          ].map((tab) => {
            const Icon = tab.icon
            const active = dashboardTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setDashboardTab(tab.id)}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {dashboardTab === 'groups' ? (
          <StudyGroupsPanel
            myNotebooks={notebooks}
            onOpenSharedNotebook={(nb) => handleSelectNotebook(nb)}
          />
        ) : dashboardTab === 'battle' ? (
          <QuizBattlePanel myNotebooks={notebooks} />
        ) : (
          <>
        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8 animate-fade-in">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100">Notebooks của bạn</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {notebooks.length > 0
                ? `Bạn đang có ${notebooks.length} notebook tài liệu`
                : 'Tạo notebook mới để tải PDF, ảnh hoặc đường dẫn web lên hỏi đáp'}
            </p>
          </div>

          <div className="w-full sm:w-auto">
            {isCreating ? (
              <form
                onSubmit={handleCreateNotebook}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 w-full sm:w-auto"
              >
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Nhập tên notebook..."
                  className="flex-1 sm:w-64 px-4 py-2.5 input-dark rounded-xl text-sm"
                  autoFocus
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!newTitle.trim()}
                    className="flex-1 sm:flex-none btn-primary px-5 py-2.5 rounded-xl text-sm font-medium"
                  >
                    Tạo mới
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreating(false)
                      setNewTitle('')
                    }}
                    className="px-4 py-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors"
                  >
                    Hủy
                  </button>
                </div>
              </form>
            ) : (
              <button
                onClick={() => setIsCreating(true)}
                className="w-full sm:w-auto btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium shadow-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Tạo Notebook mới</span>
              </button>
            )}
          </div>
        </div>

        {/* Notebooks Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="surface-card rounded-2xl p-5 h-36 loading-shimmer" />
            ))}
          </div>
        ) : notebooks.length === 0 ? (
          <div className="surface-card rounded-2xl text-center py-16 px-6 animate-fade-in">
            <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-5 rounded-2xl bg-gradient-to-br from-blue-50 to-violet-50 dark:from-blue-500/15 dark:to-violet-500/15 border border-blue-100 dark:border-blue-500/25 flex items-center justify-center">
              <BookOpen className="h-8 w-8 sm:h-10 sm:w-10 text-blue-500 dark:text-blue-400" />
            </div>
            <h3 className="text-lg sm:text-xl font-semibold text-slate-800 dark:text-slate-100 mb-2">
              Chưa có notebook nào
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6">
              Hãy tạo notebook đầu tiên để tải tài liệu PDF, hình ảnh (OCR) hoặc trang web và bắt đầu hỏi đáp cùng AI.
            </p>
            <button
              onClick={() => setIsCreating(true)}
              className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium"
            >
              <Plus className="h-4 w-4" />
              <span>Tạo Notebook đầu tiên</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {notebooks.map((notebook, idx) => (
              <div
                key={notebook.id}
                className="surface-card rounded-2xl p-5 hover:border-blue-400/50 dark:hover:border-blue-400/40 hover:shadow-lg hover:shadow-blue-500/10 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group animate-fade-in flex flex-col justify-between"
                style={{ animationDelay: `${idx * 50}ms` }}
                onClick={() => handleSelectNotebook(notebook)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-500/15 dark:to-indigo-500/15 border border-blue-100/80 dark:border-blue-500/25 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <BookOpen className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {notebook.title}
                      </h3>
                      {notebook.description ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {notebook.description}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                          Nhấn để mở không gian tài liệu &amp; chat
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDeleteNotebook(notebook.id)
                    }}
                    className="text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 p-1.5 rounded-lg opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all flex-shrink-0"
                    title="Xóa notebook"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                    <FileText className="h-3 w-3" />
                    {notebook.source_count || 0} tài liệu
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                    <Clock className="h-3 w-3" />
                    {formatDate(notebook.created_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
          </>
        )}
      </main>
    </div>
  )
}

// ── ThemeToggle Component ─────────────────────────────────────────────────────

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      onClick={toggleTheme}
      className="p-2 rounded-xl bg-white dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-amber-300 transition-all shadow-sm"
      title={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
      aria-label="Chuyển đổi giao diện sáng/tối"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  )
}

// ── UserMenu Component ────────────────────────────────────────────────────────

function UserMenu({ user, logout }) {
  const [open, setOpen] = useState(false)
  const initials = (user?.full_name || user?.email || 'U')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

  return (
    <div className="relative">
      <button
        id="user-menu-btn"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 rounded-xl p-1 sm:pr-2.5 cursor-pointer transition-all shadow-sm"
      >
        {user?.avatar_url ? (
          <img
            src={user.avatar_url}
            alt=""
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg object-cover"
          />
        ) : (
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white text-xs font-bold">
            {initials}
          </div>
        )}
        <span className="hidden sm:inline text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 max-w-[120px] truncate">
          {user?.full_name || user?.email?.split('@')[0] || 'User'}
        </span>
        <ChevronDown
          className={`hidden sm:block h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-[calc(100%+8px)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-2 shadow-xl min-w-[210px] z-50 animate-fade-in">
            <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 mb-1.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user?.full_name || 'Người dùng'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{user?.email}</p>
            </div>
            <button
              id="logout-btn"
              onClick={() => {
                setOpen(false)
                logout()
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 font-medium transition-colors"
            >
              <LogOut className="h-4 w-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </>
      )}
    </div>
  )
}
