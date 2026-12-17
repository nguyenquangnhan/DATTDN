import './globals.css'
import { Inter } from 'next/font/google'
import { AuthProvider } from '../context/AuthContext'
import { ThemeProvider } from '../context/ThemeContext'

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata = {
  title: 'DocuGraph RAG — Nền Tảng Trích Xuất & Hỏi Đáp Tài Liệu Thông Minh',
  description: 'Trích xuất văn bản OCR, xây dựng đồ thị tri thức (Knowledge Graph) và hỏi đáp AI trên tài liệu với DocuGraph RAG.',
  keywords: 'DocuGraph RAG, OCR, AI, RAG, Knowledge Graph, PDF, Chat, Neo4j, Gemini',
}

export default function RootLayout({ children }) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased transition-colors duration-200`}>
        <ThemeProvider>
          <AuthProvider>
            <div className="min-h-screen">
              {children}
            </div>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
