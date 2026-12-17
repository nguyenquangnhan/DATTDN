
'use client'

import { useState, useCallback } from 'react'
import { Upload, Link2, FileText, Image, AlertCircle, CheckCircle } from 'lucide-react'
import { uploadDocument, addUrl } from '../lib/api'
import { ACCEPTED_FILE_EXTENSIONS } from '../lib/constants'

export default function DocumentUpload({ notebookId }) {
  const [isUploading, setIsUploading] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [url, setUrl] = useState('')
  const [uploadResults, setUploadResults] = useState([])

  const handleDrag = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }, [])

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(Array.from(e.dataTransfer.files))
    }
  }, [notebookId])

  const handleFiles = async (files) => {
    if (files.length === 0 || !notebookId) return

    setIsUploading(true)
    setUploadResults([])

    const results = []

    // Upload files one by one (backend expects single file)
    for (const file of files) {
      try {
        const data = await uploadDocument(notebookId, file)
        results.push({
          filename: data.original_name || file.name,
          success: data.status === 'ready',
          status: data.status,
          message: data.message,
        })
      } catch (error) {
        results.push({
          filename: file.name,
          error: error.message || 'Failed to upload file',
        })
      }
    }

    setUploadResults(results)

    // Trigger document list refresh
    window.dispatchEvent(new CustomEvent('documentsUpdated'))

    setIsUploading(false)
  }

  const handleFileInput = (e) => {
    if (e.target.files) {
      handleFiles(Array.from(e.target.files))
    }
  }

  const handleUrlSubmit = async (e) => {
    e.preventDefault()
    if (!url.trim() || !notebookId) return

    setIsUploading(true)
    setUploadResults([])

    try {
      const data = await addUrl(notebookId, url.trim())

      setUploadResults([{
        filename: data.original_name || url,
        success: data.status === 'ready',
        status: data.status,
        message: data.message,
      }])
      setUrl('')

      // Trigger document list refresh
      window.dispatchEvent(new CustomEvent('documentsUpdated'))

    } catch (error) {
      console.error('URL processing error:', error)
      setUploadResults([{
        filename: url,
        error: error.message || 'Failed to process URL. Please try again.'
      }])
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-5">
      <h2 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 mb-3.5">Tải tài liệu lên</h2>

      {!notebookId && (
        <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl text-sm text-amber-700 dark:text-amber-300">
          Vui lòng chọn hoặc tạo notebook trước.
        </div>
      )}

      {/* File Upload Area */}
      <div
        className={`relative border-2 border-dashed rounded-xl p-5 sm:p-6 text-center transition-all duration-200 ${
          dragActive
            ? 'border-blue-500/60 bg-blue-50/60 dark:bg-blue-500/10'
            : 'border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/50'
        } ${isUploading || !notebookId ? 'opacity-40 pointer-events-none' : ''}`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        <input
          type="file"
          accept={ACCEPTED_FILE_EXTENSIONS}
          multiple
          onChange={handleFileInput}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          disabled={isUploading || !notebookId}
        />

        <div className="w-11 h-11 mx-auto mb-3 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/25 flex items-center justify-center">
          <Upload className="h-5 w-5 text-blue-600 dark:text-blue-400" />
        </div>
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
          {dragActive ? 'Thả file vào đây' : 'Nhấn để chọn hoặc kéo thả file'}
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500">
          Hỗ trợ PDF, Word (.docx) &amp; Ảnh (PNG, JPG, WebP) — tối đa 10MB/file
        </p>

        {isUploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/85 dark:bg-slate-900/85 rounded-xl">
            <div className="flex items-center space-x-2">
              <div className="animate-spin rounded-full h-5 w-5 border-2 border-blue-500/20 border-t-blue-500"></div>
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Đang xử lý...</span>
            </div>
          </div>
        )}
      </div>

      {/* URL Input */}
      <div className="mt-4">
        <form onSubmit={handleUrlSubmit} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 min-w-0">
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Nhập đường dẫn website (URL)..."
                className="w-full px-3.5 py-2.5 input-dark rounded-xl text-sm"
                disabled={isUploading || !notebookId}
              />
            </div>
            <button
              type="submit"
              disabled={isUploading || !url.trim() || !notebookId}
              className="btn-primary px-4 py-2.5 rounded-xl flex items-center justify-center gap-1.5 text-sm font-medium flex-shrink-0"
            >
              <Link2 className="h-4 w-4" />
              <span>Thêm URL</span>
            </button>
          </div>
        </form>
      </div>

      {/* Upload Results */}
      {uploadResults.length > 0 && (
        <div className="mt-5 space-y-2">
          <h3 className="text-xs font-medium text-slate-500 uppercase tracking-wide">Upload Results</h3>
          {uploadResults.map((result, index) => (
            <div
              key={index}
              className={`flex items-start space-x-2 p-3 rounded-xl text-sm border ${
                result.success
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : result.error
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {result.success ? (
                <CheckCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{result.filename}</div>
                {result.message && (
                  <div className="text-xs mt-1 opacity-80">{result.message}</div>
                )}
                {result.error && (
                  <div className="mt-1">{result.error}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
