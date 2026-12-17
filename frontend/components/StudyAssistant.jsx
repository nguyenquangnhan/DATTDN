'use client'

import { useState, useEffect } from 'react'
import {
  Sparkles,
  BookOpen,
  HelpCircle,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  XCircle,
  Loader,
  Lightbulb,
  Tag,
  RotateCcw,
} from 'lucide-react'
import {
  getNotebookSummary,
  generateNotebookSummary,
  getNotebookQuiz,
  generateNotebookQuiz,
} from '../lib/api'

export default function StudyAssistant({ notebookId }) {
  const [subTab, setSubTab] = useState('summary') // 'summary' | 'quiz'

  // Summary state
  const [summary, setSummary] = useState(null)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [summaryError, setSummaryError] = useState('')
  const [copiedSummary, setCopiedSummary] = useState(false)

  // Quiz state
  const [quiz, setQuiz] = useState(null)
  const [numQuestions, setNumQuestions] = useState(5)
  const [loadingQuiz, setLoadingQuiz] = useState(false)
  const [quizError, setQuizError] = useState('')
  const [answers, setAnswers] = useState({}) // qIndex -> optionIndex
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!notebookId) return
    setSummary(null)
    setQuiz(null)
    setAnswers({})
    setSubmitted(false)
    setSummaryError('')
    setQuizError('')

    getNotebookSummary(notebookId)
      .then((res) => {
        if (res && res.tldr) setSummary(res)
      })
      .catch(() => {})

    getNotebookQuiz(notebookId)
      .then((res) => {
        if (res && Array.isArray(res.questions) && res.questions.length > 0) setQuiz(res)
      })
      .catch(() => {})
  }, [notebookId])

  const handleGenerateSummary = async (force = false) => {
    setLoadingSummary(true)
    setSummaryError('')
    try {
      const data = await generateNotebookSummary(notebookId, force)
      setSummary(data)
    } catch (err) {
      setSummaryError(err.message || 'Không thể sinh bản tóm tắt')
    } finally {
      setLoadingSummary(false)
    }
  }

  const handleCopyMarkdown = async () => {
    if (!summary) return
    const md = [
      `# Tóm tắt đa tầng (DocuGraph AI)\n`,
      `## Tóm tắt nhanh (TL;DR)\n${summary.tldr}\n`,
      `## Luận điểm chính (Key Takeaways)\n${(summary.key_takeaways || [])
        .map((k, i) => `${i + 1}. **${k.title}**: ${k.detail}${k.page_ref ? ` *(${k.page_ref})*` : ''}`)
        .join('\n')}\n`,
      `## Thuật ngữ cốt lõi\n${(summary.key_terms || [])
        .map((t) => `- **${t.term}**: ${t.definition}`)
        .join('\n')}\n`,
    ].join('\n')
    try {
      await navigator.clipboard.writeText(md)
      setCopiedSummary(true)
      setTimeout(() => setCopiedSummary(false), 1800)
    } catch {}
  }

  const handleGenerateQuiz = async (force = false) => {
    setLoadingQuiz(true)
    setQuizError('')
    try {
      const data = await generateNotebookQuiz(notebookId, numQuestions, force)
      setQuiz(data)
      setAnswers({})
      setSubmitted(false)
    } catch (err) {
      setQuizError(err.message || 'Không thể tạo bộ trắc nghiệm')
    } finally {
      setLoadingQuiz(false)
    }
  }

  const correctCount = quiz
    ? quiz.questions.reduce((acc, q, idx) => acc + (answers[idx] === q.correct_index ? 1 : 0), 0)
    : 0

  return (
    <div className="surface-card rounded-2xl h-[calc(100vh-14rem)] lg:h-[calc(100vh-11.5rem)] min-h-[460px] max-h-[780px] flex flex-col overflow-hidden">
      {/* Header + Sub-tabs */}
      <div className="border-b border-slate-200/70 dark:border-slate-800 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 bg-white/60 dark:bg-slate-900/60 flex-shrink-0">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
          <button
            onClick={() => setSubTab('summary')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              subTab === 'summary'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Tóm tắt đa tầng</span>
          </button>
          <button
            onClick={() => setSubTab('quiz')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              subTab === 'quiz'
                ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Trắc nghiệm AI</span>
          </button>
        </div>

        {subTab === 'summary' && summary && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              {copiedSummary ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedSummary ? 'Đã chép' : 'Copy MD'}</span>
            </button>
            <button
              onClick={() => handleGenerateSummary(true)}
              disabled={loadingSummary}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
              <span>Tạo lại</span>
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
        {subTab === 'summary' ? (
          loadingSummary ? (
            <div className="flex flex-col items-center justify-center h-full py-12 gap-3">
              <Loader className="h-8 w-8 animate-spin text-blue-500" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                AI đang phân tích toàn bộ tài liệu &amp; tạo tóm tắt đa tầng...
              </p>
            </div>
          ) : !summary ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-10 px-4">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/25 flex items-center justify-center mb-4">
                <Sparkles className="h-7 w-7 text-blue-600 dark:text-blue-400" />
              </div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                Tóm tắt thông minh đa tầng (TL;DR + Key Takeaways)
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mb-5">
                Tự động trích xuất tóm tắt ngắn, luận điểm trọng tâm kèm số trang, bảng thuật ngữ cốt lõi và gợi ý ôn thi. Lưu cache Zero-Token cho cả nhóm học!
              </p>
              {summaryError && (
                <p className="text-xs text-red-500 mb-3 bg-red-50 dark:bg-red-500/15 px-3 py-2 rounded-xl">
                  {summaryError}
                </p>
              )}
              <button
                onClick={() => handleGenerateSummary(false)}
                className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
              >
                <Sparkles className="h-4 w-4" />
                <span>Tạo tóm tắt AI ngay</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5 animate-fade-in">
              {/* TL;DR */}
              <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/25">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Tóm tắt nhanh (Executive TL;DR)
                  </span>
                  {summary.cached && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold">
                      Zero-Token Cache
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{summary.tldr}</p>
              </div>

              {/* Key Takeaways */}
              {summary.key_takeaways?.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3 flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-blue-500" />
                    <span>Luận điểm trọng tâm ({summary.key_takeaways.length})</span>
                  </h3>
                  <div className="space-y-2.5">
                    {summary.key_takeaways.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {idx + 1}. {item.title}
                          </h4>
                          {item.page_ref && (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 font-medium flex-shrink-0">
                              {item.page_ref}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Terms */}
              {summary.key_terms?.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3 flex items-center gap-2">
                    <Tag className="h-4 w-4 text-violet-500" />
                    <span>Thuật ngữ cốt lõi</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {summary.key_terms.map((t, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-violet-50/50 dark:bg-violet-500/10 border border-violet-200/60 dark:border-violet-500/20"
                      >
                        <p className="text-xs font-bold text-violet-700 dark:text-violet-300">{t.term}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                          {t.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Study Tips */}
              {summary.study_tips?.length > 0 && (
                <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/25">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-2 flex items-center gap-1.5">
                    <Lightbulb className="h-4 w-4" />
                    <span>Gợi ý ôn tập nhanh</span>
                  </h3>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 list-disc pl-4">
                    {summary.study_tips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )
        ) : (
          /* ── QUIZ TAB ── */
          loadingQuiz ? (
            <div className="flex flex-col items-center justify-center h-full py-12 gap-3">
              <Loader className="h-8 w-8 animate-spin text-violet-500" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                AI đang biên soạn {numQuestions} câu hỏi trắc nghiệm kèm giải thích...
              </p>
            </div>
          ) : !quiz ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-10 px-4">
              <div className="w-14 h-14 rounded-2xl bg-violet-50 dark:bg-violet-500/15 border border-violet-100 dark:border-violet-500/25 flex items-center justify-center mb-4">
                <HelpCircle className="h-7 w-7 text-violet-600 dark:text-violet-400" />
              </div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                Tự động sinh Trắc nghiệm ôn tập AI
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mb-4">
                Sinh bộ câu hỏi 4 đáp án từ tài liệu trong notebook, tự chấm điểm và giải thích chi tiết từng câu.
              </p>
              <div className="flex items-center gap-2 mb-5">
                {[5, 8, 10].map((n) => (
                  <button
                    key={n}
                    onClick={() => setNumQuestions(n)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      numQuestions === n
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {n} câu hỏi
                  </button>
                ))}
              </div>
              {quizError && (
                <p className="text-xs text-red-500 mb-3 bg-red-50 dark:bg-red-500/15 px-3 py-2 rounded-xl">
                  {quizError}
                </p>
              )}
              <button
                onClick={() => handleGenerateQuiz(false)}
                className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
              >
                <Sparkles className="h-4 w-4" />
                <span>Tạo bộ trắc nghiệm ({numQuestions} câu)</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100">
                    {quiz.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {quiz.questions.length} câu hỏi · Đã chọn {Object.keys(answers).length}/{quiz.questions.length}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {submitted && (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                      Điểm: {correctCount}/{quiz.questions.length}
                    </span>
                  )}
                  <button
                    onClick={() => handleGenerateQuiz(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Đề mới</span>
                  </button>
                </div>
              </div>

              {quiz.questions.map((q, qIdx) => {
                const chosen = answers[qIdx]
                return (
                  <div
                    key={qIdx}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 space-y-2.5"
                  >
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Câu {qIdx + 1}: {q.question}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, oIdx) => {
                        const isChosen = chosen === oIdx
                        const isCorrect = oIdx === q.correct_index
                        let cls =
                          'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                        if (!submitted && isChosen) {
                          cls =
                            'bg-blue-50 dark:bg-blue-500/20 border-blue-500 text-blue-700 dark:text-blue-200 font-semibold'
                        } else if (submitted && isCorrect) {
                          cls =
                            'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-semibold'
                        } else if (submitted && isChosen && !isCorrect) {
                          cls =
                            'bg-red-50 dark:bg-red-500/20 border-red-500 text-red-700 dark:text-red-300'
                        }

                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 transition-all ${cls}`}
                          >
                            <span>
                              <strong className="mr-1.5">{['A', 'B', 'C', 'D'][oIdx]}.</strong>
                              {opt}
                            </span>
                            {submitted && isCorrect && <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />}
                            {submitted && isChosen && !isCorrect && <XCircle className="h-4 w-4 text-red-500 flex-shrink-0" />}
                          </button>
                        )
                      })}
                    </div>

                    {submitted && (
                      <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 text-xs text-slate-700 dark:text-slate-200">
                        <strong className="text-blue-700 dark:text-blue-300">Giải thích: </strong>
                        {q.explanation}
                        {q.page_ref && (
                          <span className="ml-1.5 text-blue-600 dark:text-blue-400 font-semibold">
                            ({q.page_ref})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}

              <div className="flex items-center justify-end gap-2 pt-2">
                {!submitted ? (
                  <button
                    onClick={() => setSubmitted(true)}
                    disabled={Object.keys(answers).length === 0}
                    className="btn-primary px-6 py-2.5 rounded-xl text-sm font-bold"
                  >
                    Nộp bài &amp; Xem đáp án
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setAnswers({})
                      setSubmitted(false)
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Làm lại bài này</span>
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  )
}
