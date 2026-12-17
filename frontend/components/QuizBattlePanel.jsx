'use client'

import { useState, useEffect } from 'react'
import {
  Trophy,
  Swords,
  Play,
  Copy,
  Check,
  Clock,
  Users,
  CheckCircle2,
  XCircle,
  Loader,
  LogOut,
} from 'lucide-react'
import {
  createBattleRoom,
  joinBattleRoom,
  startBattleRoom,
  getBattleRoom,
  submitBattleAnswer,
} from '../lib/api'

export default function QuizBattlePanel({ myNotebooks = [] }) {
  const [selectedNotebookId, setSelectedNotebookId] = useState('')
  const [numQuestions, setNumQuestions] = useState(5)
  const [joinPin, setJoinPin] = useState('')
  const [room, setRoom] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copiedPin, setCopiedPin] = useState(false)
  const [answerFeedback, setAnswerFeedback] = useState(null)

  // Poll server clock every 1s while inside an active battle room
  useEffect(() => {
    if (!room?.room_code || room.phase === 'finished') return
    const timer = setInterval(async () => {
      try {
        const latest = await getBattleRoom(room.room_code)
        setRoom(latest)
      } catch {}
    }, 1000)
    return () => clearInterval(timer)
  }, [room?.room_code, room?.phase])

  // Clear feedback when moving to a new question
  useEffect(() => {
    setAnswerFeedback(null)
  }, [room?.current_question?.index])

  const handleCreateRoom = async () => {
    if (!selectedNotebookId) return
    setBusy(true)
    setError('')
    try {
      const data = await createBattleRoom(selectedNotebookId, numQuestions)
      setRoom(data)
    } catch (err) {
      setError(err.message || 'Không thể tạo phòng đấu trí')
    } finally {
      setBusy(false)
    }
  }

  const handleJoinRoom = async (e) => {
    e.preventDefault()
    if (!joinPin.trim()) return
    setBusy(true)
    setError('')
    try {
      const data = await joinBattleRoom(joinPin.trim())
      setRoom(data)
      setJoinPin('')
    } catch (err) {
      setError(err.message || 'Không tìm thấy phòng với mã PIN này')
    } finally {
      setBusy(false)
    }
  }

  const handleStart = async () => {
    if (!room) return
    setBusy(true)
    try {
      const data = await startBattleRoom(room.room_code)
      setRoom(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleAnswer = async (optIdx) => {
    if (!room?.current_question || room.phase !== 'question' || room.current_question.my_answer !== null) return
    try {
      const res = await submitBattleAnswer(room.room_code, room.current_question.index, optIdx)
      if (res.state) setRoom(res.state)
      if (res.accepted) {
        setAnswerFeedback({
          is_correct: res.is_correct,
          points_earned: res.points_earned,
        })
      }
    } catch (err) {
      setError(err.message)
    }
  }

  const copyPin = async (pin) => {
    try {
      await navigator.clipboard.writeText(pin)
      setCopiedPin(true)
      setTimeout(() => setCopiedPin(false), 1800)
    } catch {}
  }

  // ── Inside a Battle Room ──
  if (room) {
    const q = room.current_question

    return (
      <div className="space-y-5 animate-fade-in">
        {/* Room Header */}
        <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Swords className="h-5 w-5 text-violet-500" />
              <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
                Phòng Đấu Trí · {room.notebook_title}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Chủ phòng: {room.host_name} · {room.total_questions} câu hỏi · 15 giây/câu
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => copyPin(room.room_code)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-50 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-500/30 text-violet-700 dark:text-violet-300 font-mono text-sm font-extrabold tracking-widest"
            >
              <span>PIN: {room.room_code}</span>
              {copiedPin ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setRoom(null)}
              className="p-2 rounded-xl text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15"
              title="Thoát phòng"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* WAITING ROOM */}
        {room.phase === 'waiting' && (
          <div className="surface-card rounded-2xl p-6 text-center space-y-5">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400">
              <Users className="h-8 w-8" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                Phòng chờ ({room.leaderboard.length} người chơi)
              </h4>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Gửi mã PIN <strong className="font-mono text-violet-600 dark:text-violet-400">{room.room_code}</strong> cho bạn bè trên Web, Android hoặc iPhone để cùng thi đấu!
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              {room.leaderboard.map((p) => (
                <span
                  key={p.user_id}
                  className="px-3.5 py-1.5 rounded-full text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                >
                  {p.is_host ? '👑 ' : '🎮 '}
                  {p.name}
                </span>
              ))}
            </div>

            {room.is_host ? (
              <button
                onClick={handleStart}
                disabled={busy}
                className="btn-primary inline-flex items-center gap-2 px-7 py-3 rounded-xl text-base font-bold shadow-lg"
              >
                <Play className="h-5 w-5" />
                <span>Bắt đầu trận đấu ngay!</span>
              </button>
            ) : (
              <p className="text-sm text-amber-600 dark:text-amber-400 font-medium">
                Đang chờ chủ phòng ({room.host_name}) bấm bắt đầu...
              </p>
            )}
          </div>
        )}

        {/* COUNTDOWN 3..2..1 */}
        {room.phase === 'countdown' && (
          <div className="surface-card rounded-2xl p-14 text-center">
            <p className="text-sm uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-2">
              Chuẩn bị!
            </p>
            <div className="text-7xl font-black gradient-text animate-pulse">{Math.ceil(room.seconds_left)}</div>
          </div>
        )}

        {/* QUESTION / REVEAL */}
        {(room.phase === 'question' || room.phase === 'reveal') && q && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 surface-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300">
                  Câu {q.index + 1} / {q.total}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-sm font-extrabold px-3 py-1 rounded-full ${
                    room.phase === 'question'
                      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  <span>
                    {room.phase === 'question'
                      ? `${Math.ceil(room.seconds_left)}s`
                      : `Câu tiếp sau ${Math.ceil(room.seconds_left)}s`}
                  </span>
                </span>
              </div>

              <h4 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 leading-snug">
                {q.question}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {q.options.map((opt, idx) => {
                  const isMine = q.my_answer === idx
                  const isCorrect = room.phase === 'reveal' && q.correct_index === idx
                  let cls =
                    'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-blue-400'
                  if (room.phase === 'question' && isMine) {
                    cls = 'bg-blue-600 border-blue-600 text-white font-bold'
                  } else if (room.phase === 'reveal' && isCorrect) {
                    cls = 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold'
                  } else if (room.phase === 'reveal' && isMine && !isCorrect) {
                    cls = 'bg-red-500/20 border-red-500 text-red-700 dark:text-red-300'
                  }

                  return (
                    <button
                      key={idx}
                      disabled={room.phase !== 'question' || q.my_answer !== null}
                      onClick={() => handleAnswer(idx)}
                      className={`p-4 rounded-xl border text-left text-sm flex items-center justify-between gap-2 transition-all ${cls}`}
                    >
                      <span>
                        <strong className="mr-1.5">{['A', 'B', 'C', 'D'][idx]}.</strong>
                        {opt}
                      </span>
                      {room.phase === 'reveal' && isCorrect && <CheckCircle2 className="h-5 w-5 text-emerald-500 flex-shrink-0" />}
                      {room.phase === 'reveal' && isMine && !isCorrect && <XCircle className="h-5 w-5 text-red-500 flex-shrink-0" />}
                    </button>
                  )
                })}
              </div>

              {answerFeedback && room.phase === 'question' && (
                <div
                  className={`p-3 rounded-xl text-sm font-semibold ${
                    answerFeedback.is_correct
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-300'
                  }`}
                >
                  {answerFeedback.is_correct
                    ? `Chính xác! +${answerFeedback.points_earned} điểm tốc độ`
                    : 'Chưa chính xác — chờ công bố đáp án nhé!'}
                </div>
              )}

              {room.phase === 'reveal' && q.explanation && (
                <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/25 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  <strong className="text-blue-700 dark:text-blue-300">Giải thích: </strong>
                  {q.explanation}
                </div>
              )}
            </div>

            {/* Live Leaderboard */}
            <div className="surface-card rounded-2xl p-5 h-fit">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3 flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" />
                <span>Bảng xếp hạng trực tiếp</span>
              </h4>
              <div className="space-y-2">
                {room.leaderboard.map((p, i) => (
                  <div
                    key={p.user_id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60"
                  >
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      #{i + 1} {p.name}
                    </span>
                    <span className="text-sm font-extrabold text-blue-600 dark:text-blue-400">
                      {p.score}đ
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* FINISHED PODIUM TOP 3 */}
        {room.phase === 'finished' && (
          <div className="surface-card rounded-2xl p-6 sm:p-8 text-center space-y-6">
            <Trophy className="h-14 w-14 text-amber-400 mx-auto" />
            <div>
              <h3 className="text-2xl font-extrabold gradient-text">Vinh danh Bảng vàng!</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Trận đấu đã kết thúc — cảm ơn tất cả người chơi!
              </p>
            </div>

            <div className="max-w-md mx-auto space-y-2.5">
              {room.leaderboard.map((p, idx) => (
                <div
                  key={p.user_id}
                  className={`flex items-center justify-between p-4 rounded-2xl border ${
                    idx === 0
                      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}</span>
                    <div className="text-left">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{p.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Đúng {p.correct_count}/{room.total_questions} câu
                      </p>
                    </div>
                  </div>
                  <span className="text-lg font-extrabold text-blue-600 dark:text-blue-400">{p.score}đ</span>
                </div>
              ))}
            </div>

            <button
              onClick={() => setRoom(null)}
              className="btn-primary px-6 py-2.5 rounded-xl text-sm font-bold"
            >
              Quay về sảnh Đấu trí
            </button>
          </div>
        )}
      </div>
    )
  }

  // ── Battle Lobby (Create or Join) ──
  return (
    <div className="space-y-5 animate-fade-in">
      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Host: Create Room */}
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-500/15 flex items-center justify-center">
              <Swords className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Tạo phòng Đấu trí (Chủ phòng)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sinh mã PIN 6 số để thi đấu trắc nghiệm cùng bạn bè
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <select
              value={selectedNotebookId}
              onChange={(e) => setSelectedNotebookId(e.target.value)}
              className="w-full px-3.5 py-2.5 input-dark rounded-xl text-sm"
            >
              <option value="">-- Chọn Notebook làm đề thi --</option>
              {myNotebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.title} ({nb.source_count || 0} tài liệu)
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              {[5, 8, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setNumQuestions(n)}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    numQuestions === n
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {n} câu
                </button>
              ))}
            </div>

            <button
              onClick={handleCreateRoom}
              disabled={!selectedNotebookId || busy}
              className="w-full btn-primary py-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              {busy ? <Loader className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
              <span>{busy ? 'Đang tạo phòng & đề thi...' : 'Tạo phòng đấu trí'}</span>
            </button>
          </div>
        </div>

        {/* Player: Join Room by 6-digit PIN */}
        <form onSubmit={handleJoinRoom} className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 flex items-center justify-center">
              <Trophy className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Vào phòng bằng mã PIN 6 số
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Đồng bộ thời gian thực giữa Web, Android &amp; iPhone
              </p>
            </div>
          </div>

          <input
            value={joinPin}
            onChange={(e) => setJoinPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Nhập mã PIN 6 số (VD: 849201)"
            maxLength={6}
            className="w-full px-4 py-3 input-dark rounded-xl text-center text-xl font-mono font-extrabold tracking-[0.35em]"
          />

          <button
            type="submit"
            disabled={joinPin.length < 6 || busy}
            className="w-full btn-primary py-3 rounded-xl text-sm font-bold"
          >
            Tham gia phòng đấu trí
          </button>
        </form>
      </div>
    </div>
  )
}
