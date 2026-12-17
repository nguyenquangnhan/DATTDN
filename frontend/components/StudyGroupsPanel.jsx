'use client'

import { useState, useEffect } from 'react'
import {
  Users,
  Plus,
  LogIn,
  Copy,
  Check,
  Share2,
  BookOpen,
  Trash2,
  ArrowLeft,
  Sparkles,
  HelpCircle,
  Loader,
} from 'lucide-react'
import {
  getStudyGroups,
  createStudyGroup,
  joinStudyGroup,
  getStudyGroupDetail,
  shareNotebookToGroup,
  leaveStudyGroup,
} from '../lib/api'

export default function StudyGroupsPanel({ myNotebooks = [], onOpenSharedNotebook }) {
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedGroup, setSelectedGroup] = useState(null)
  const [groupDetail, setGroupDetail] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Forms
  const [newName, setNewName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [shareNotebookId, setShareNotebookId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [copiedCode, setCopiedCode] = useState('')

  const loadGroups = async () => {
    setLoading(true)
    try {
      const data = await getStudyGroups()
      setGroups(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadGroups()
  }, [])

  const openGroup = async (group) => {
    setSelectedGroup(group)
    setLoadingDetail(true)
    setError('')
    setMessage('')
    try {
      const detail = await getStudyGroupDetail(group.id)
      setGroupDetail(detail)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!newName.trim()) return
    setBusy(true)
    setError('')
    try {
      const g = await createStudyGroup(newName.trim())
      setGroups((prev) => [g, ...prev])
      setNewName('')
      openGroup(g)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleJoin = async (e) => {
    e.preventDefault()
    if (!joinCode.trim()) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const res = await joinStudyGroup(joinCode.trim())
      setMessage(res.message || 'Đã tham gia nhóm!')
      setJoinCode('')
      await loadGroups()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleShare = async () => {
    if (!shareNotebookId || !selectedGroup) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const res = await shareNotebookToGroup(selectedGroup.id, shareNotebookId)
      setMessage(res.message || 'Đã chia sẻ notebook!')
      setShareNotebookId('')
      await openGroup(selectedGroup)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleLeave = async (groupId) => {
    if (!confirm('Bạn chắc chắn muốn rời/giải tán nhóm học này?')) return
    try {
      await leaveStudyGroup(groupId)
      setSelectedGroup(null)
      setGroupDetail(null)
      await loadGroups()
    } catch (err) {
      setError(err.message)
    }
  }

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(''), 1800)
    } catch {}
  }

  // ── Group Detail View ──
  if (selectedGroup) {
    return (
      <div className="space-y-5 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => {
              setSelectedGroup(null)
              setGroupDetail(null)
              loadGroups()
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Tất cả nhóm</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => copyCode(selectedGroup.invite_code)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300 text-sm font-bold tracking-wider"
            >
              <span>Mã mời: {selectedGroup.invite_code}</span>
              {copiedCode === selectedGroup.invite_code ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => handleLeave(selectedGroup.id)}
              className="p-2 rounded-xl text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15"
              title="Rời / Giải tán nhóm"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {message && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-300">
            {message}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-sm text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {loadingDetail || !groupDetail ? (
          <div className="flex items-center justify-center py-16">
            <Loader className="h-7 w-7 animate-spin text-blue-500" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Shared Notebooks (Zero-Token) */}
            <div className="lg:col-span-2 space-y-4">
              <div className="surface-card rounded-2xl p-5">
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">
                  Chia sẻ Notebook vào nhóm (Zero-Token Sharing)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                  Xử lý AI 1 lần duy nhất — mọi thành viên trong nhóm xem tóm tắt, đồ thị, chat và làm trắc nghiệm ngay lập tức.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={shareNotebookId}
                    onChange={(e) => setShareNotebookId(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 input-dark rounded-xl text-sm"
                  >
                    <option value="">-- Chọn notebook của bạn để chia sẻ --</option>
                    {myNotebooks.map((nb) => (
                      <option key={nb.id} value={nb.id}>
                        {nb.title} ({nb.source_count || 0} tài liệu)
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleShare}
                    disabled={!shareNotebookId || busy}
                    className="btn-primary px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>Chia sẻ ngay</span>
                  </button>
                </div>
              </div>

              <div className="surface-card rounded-2xl p-5">
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-3">
                  Kho tài liệu chung ({groupDetail.shared_notebooks.length})
                </h3>
                {groupDetail.shared_notebooks.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                    Chưa có notebook nào được chia sẻ vào nhóm này.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {groupDetail.shared_notebooks.map((nb) => (
                      <div
                        key={nb.notebook_id}
                        onClick={() => onOpenSharedNotebook({ id: nb.notebook_id, title: nb.title, source_count: nb.source_count })}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 hover:border-blue-400 cursor-pointer transition-all"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <BookOpen className="h-5 w-5 text-blue-500 flex-shrink-0" />
                            <div className="min-w-0">
                              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                                {nb.title}
                              </h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Chia sẻ bởi {nb.shared_by} · {nb.source_count} tài liệu
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {nb.has_summary && (
                              <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 font-semibold">
                                <Sparkles className="h-3 w-3" /> Tóm tắt
                              </span>
                            )}
                            {nb.has_quiz && (
                              <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 font-semibold">
                                <HelpCircle className="h-3 w-3" /> Quiz
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Members */}
            <div className="surface-card rounded-2xl p-5 h-fit">
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-blue-500" />
                <span>Thành viên ({groupDetail.members.length})</span>
              </h3>
              <div className="space-y-2.5">
                {groupDetail.members.map((m) => (
                  <div
                    key={m.user_id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {m.full_name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{m.email}</p>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        m.role === 'owner'
                          ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {m.role === 'owner' ? 'Trưởng nhóm' : 'Thành viên'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ── Groups List View ──
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Create Group */}
        <form onSubmit={handleCreate} className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-500" />
            <span>Tạo nhóm học tập mới</span>
          </h3>
          <div className="flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="VD: Nhóm Đồ án AI - VKU..."
              className="flex-1 px-3.5 py-2.5 input-dark rounded-xl text-sm"
            />
            <button
              type="submit"
              disabled={!newName.trim() || busy}
              className="btn-primary px-4 py-2.5 rounded-xl text-sm font-semibold"
            >
              Tạo nhóm
            </button>
          </div>
        </form>

        {/* Join Group */}
        <form onSubmit={handleJoin} className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <LogIn className="h-4 w-4 text-violet-500" />
            <span>Tham gia nhóm bằng mã mời 6 ký tự</span>
          </h3>
          <div className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="VD: DG7K2M"
              maxLength={8}
              className="flex-1 px-3.5 py-2.5 input-dark rounded-xl text-sm uppercase tracking-widest font-semibold"
            />
            <button
              type="submit"
              disabled={!joinCode.trim() || busy}
              className="btn-primary px-4 py-2.5 rounded-xl text-sm font-semibold"
            >
              Vào nhóm
            </button>
          </div>
        </form>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader className="h-7 w-7 animate-spin text-blue-500" />
        </div>
      ) : groups.length === 0 ? (
        <div className="surface-card rounded-2xl text-center py-14 px-6">
          <Users className="h-10 w-10 text-blue-500 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            Bạn chưa tham gia nhóm học tập nào
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Tạo nhóm mới hoặc nhập mã mời 6 ký tự từ bạn bè để cùng chia sẻ kho tài liệu Zero-Token.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((g) => (
            <div
              key={g.id}
              onClick={() => openGroup(g)}
              className="surface-card rounded-2xl p-5 hover:border-blue-400/50 cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
                  {g.name}
                </h4>
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300">
                  {g.invite_code}
                </span>
              </div>
              <div className="flex items-center gap-4 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <span>👥 {g.member_count} thành viên</span>
                <span>📚 {g.shared_notebook_count} notebook</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
