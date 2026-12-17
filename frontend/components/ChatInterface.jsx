"use client";

import { useState, useRef, useEffect } from "react";
import {
  Send,
  MessageSquare,
  User,
  Bot,
  Loader,
  Trash2,
  Copy,
  Check,
  Sparkles,
  FileText,
} from "lucide-react";
import { sendChatMessage, clearChatHistory, getChatHistory } from "../lib/api";

const SUGGESTED_PROMPTS = [
  "Tóm tắt các nội dung chính trong tài liệu",
  "Liệt kê các thông tin, mốc thời gian và số liệu quan trọng",
  "Những khái niệm hoặc chủ thể chính trong tài liệu là gì?",
];

export default function ChatInterface({ notebookId }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [copiedIdx, setCopiedIdx] = useState(null);
  const sourcesRef = useRef([]);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent]);

  useEffect(() => {
    if (!notebookId) {
      setMessages([]);
      return;
    }

    const loadHistory = async () => {
      setIsLoadingHistory(true);
      try {
        const history = await getChatHistory(notebookId);
        if (Array.isArray(history)) {
          const mapped = history.map((msg) => ({
            role: msg.role,
            content: msg.content,
            sources: msg.sources_used || [],
          }));
          setMessages(mapped);
        }
      } catch (error) {
        console.error("Error loading chat history:", error);
      } finally {
        setIsLoadingHistory(false);
      }
    };

    loadHistory();
  }, [notebookId]);

  const sendQuestion = async (questionText) => {
    const trimmed = questionText.trim();
    if (!trimmed || isLoading || !notebookId) return;

    const userMessage = { role: "user", content: trimmed };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput("");
    setIsLoading(true);
    setStreamingContent("");
    sourcesRef.current = [];

    try {
      let fullContent = "";

      await sendChatMessage(notebookId, userMessage.content, {
        onContent: (chunk) => {
          fullContent += chunk;
          setStreamingContent(fullContent);
        },
        onSources: (srcList) => {
          sourcesRef.current = srcList || [];
        },
        onDone: (fullResponse) => {
          const assistantMessage = {
            role: "assistant",
            content: fullResponse || fullContent,
            sources: sourcesRef.current,
          };
          setMessages([...newMessages, assistantMessage]);
          setStreamingContent("");
          setIsLoading(false);
        },
      });
    } catch (error) {
      console.error("Chat error:", error);
      setMessages([
        ...newMessages,
        {
          role: "assistant",
          content:
            "Xin lỗi, đã có lỗi xảy ra khi xử lý câu hỏi. Vui lòng thử lại sau.",
        },
      ]);
      setStreamingContent("");
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await sendQuestion(input);
  };

  const handleCopy = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const clearChat = async () => {
    if (!confirm("Xóa toàn bộ lịch sử trò chuyện của notebook này?")) return;
    setMessages([]);
    setStreamingContent("");
    sourcesRef.current = [];
    if (notebookId) {
      try {
        await clearChatHistory(notebookId);
      } catch (e) {
        console.error("Error clearing chat history:", e);
      }
    }
  };

  return (
    <div className="surface-card rounded-2xl h-[calc(100vh-14rem)] lg:h-[calc(100vh-11.5rem)] min-h-[460px] max-h-[780px] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-slate-200/70 dark:border-slate-800 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 flex-shrink-0 bg-white/60 dark:bg-slate-900/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/25 flex items-center justify-center flex-shrink-0">
            <MessageSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 truncate">
              Trợ lý hỏi đáp tài liệu
            </h2>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:block">
              Hybrid GraphRAG · Trích dẫn nguồn &amp; số trang
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clearChat}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors flex-shrink-0"
            title="Xóa lịch sử chat"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Xóa lịch sử</span>
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-4">
        {isLoadingHistory ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-6 w-6 border-2 border-blue-500/20 border-t-blue-500" />
          </div>
        ) : messages.length === 0 && !streamingContent ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-3 py-6">
            <div className="w-14 h-14 sm:w-16 sm:h-16 mb-4 rounded-2xl bg-gradient-to-br from-blue-50 to-violet-50 dark:from-blue-500/15 dark:to-violet-500/15 border border-blue-100 dark:border-blue-500/25 flex items-center justify-center">
              <Sparkles className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
              Sẵn sàng hỏi đáp tài liệu của bạn
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md">
              Tải lên file PDF, ảnh hoặc đường dẫn web, sau đó đặt câu hỏi hoặc chọn nhanh gợi ý bên dưới.
            </p>

            {/* Quick-start prompt chips */}
            <div className="mt-6 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2 w-full max-w-xl">
              {SUGGESTED_PROMPTS.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendQuestion(prompt)}
                  disabled={isLoading || !notebookId}
                  className="text-left sm:text-center text-xs px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-200/80 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-500/30 transition-all"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex items-start gap-2.5 sm:gap-3 animate-fade-in ${
                  message.role === "user" ? "justify-end" : ""
                }`}
              >
                {message.role === "assistant" && (
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/60 dark:border-blue-500/25 flex items-center justify-center">
                      <Bot className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    </div>
                  </div>
                )}

                <div
                  className={`group relative max-w-[88%] sm:max-w-[78%] px-3.5 sm:px-4 py-3 rounded-2xl ${
                    message.role === "user"
                      ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                      : "bg-slate-50 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border border-slate-200/70 dark:border-slate-700/80"
                  }`}
                >
                  <p className="text-sm whitespace-pre-wrap leading-relaxed break-words">
                    {message.content}
                  </p>

                  {/* Copy button on assistant response */}
                  {message.role === "assistant" && (
                    <div className="mt-2 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => handleCopy(message.content, index)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                        title="Sao chép câu trả lời"
                      >
                        {copiedIdx === index ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" />
                            <span className="text-emerald-600 dark:text-emerald-400">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Source citations with page number */}
                  {message.sources && message.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/80">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                        Nguồn trích dẫn:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {message.sources.map((src, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 text-[11px] bg-white dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-slate-700 shadow-xs max-w-full"
                          >
                            <FileText className="h-3 w-3 text-blue-500 dark:text-blue-400 flex-shrink-0" />
                            <span className="truncate max-w-[160px] sm:max-w-[220px]">
                              {src.source_name}
                            </span>
                            {src.page_number != null && (
                              <span className="text-blue-600 dark:text-blue-400 font-semibold flex-shrink-0">
                                · Trang {src.page_number}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {message.role === "user" && (
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                      <User className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Streaming response */}
            {streamingContent && (
              <div className="flex items-start gap-2.5 sm:gap-3 animate-fade-in">
                <div className="flex-shrink-0 mt-0.5">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/60 dark:border-blue-500/25 flex items-center justify-center">
                    <Bot className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 px-3.5 sm:px-4 py-3 rounded-2xl max-w-[88%] sm:max-w-[78%] border border-slate-200/70 dark:border-slate-700/80">
                  <p className="text-sm whitespace-pre-wrap leading-relaxed break-words">
                    {streamingContent}
                  </p>
                  <span className="inline-block w-1.5 h-4 bg-blue-500 animate-pulse rounded-sm ml-0.5 align-middle" />
                </div>
              </div>
            )}
          </>
        )}

        {isLoading && !streamingContent && (
          <div className="flex items-start gap-2.5 sm:gap-3 animate-fade-in">
            <div className="flex-shrink-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/60 dark:border-blue-500/25 flex items-center justify-center">
                <Loader className="h-4 w-4 text-blue-600 dark:text-blue-400 animate-spin" />
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/90 px-4 py-3 rounded-2xl border border-slate-200/70 dark:border-slate-700/80">
              <div className="flex items-center gap-2">
                <Loader className="h-4 w-4 text-blue-600 dark:text-blue-400 animate-spin" />
                <span className="text-sm text-slate-500 dark:text-slate-400">Đang tìm kiếm &amp; suy luận...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-slate-200/70 dark:border-slate-800 p-3 sm:p-4 flex-shrink-0 bg-white/70 dark:bg-slate-900/70">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              notebookId
                ? "Đặt câu hỏi về tài liệu của bạn..."
                : "Chọn một notebook trước..."
            }
            className="flex-1 min-w-0 px-3.5 sm:px-4 py-2.5 input-dark rounded-xl text-sm"
            disabled={isLoading || !notebookId}
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading || !notebookId}
            className="btn-primary px-3.5 sm:px-4 py-2.5 rounded-xl flex items-center justify-center gap-1.5 flex-shrink-0"
            title="Gửi câu hỏi"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline text-sm font-medium">Gửi</span>
          </button>
        </form>
      </div>
    </div>
  );
}
