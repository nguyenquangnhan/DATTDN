# 📚 DocuGraph RAG — Nền Tảng Quét Văn Bản, Hỏi Đáp Hybrid GraphRAG & Học Tập Cộng Tác Đa Nền Tảng

> **DocuGraph RAG (DocuGraph AI)** là hệ thống quản lý tri thức và hỗ trợ học tập thông minh trên **Web & Mobile**, kết hợp **mô hình Vietnamese Embedding tự fine-tune**, **Hybrid GraphRAG (Vector + Full-Text RRF + Đồ thị tri thức Neo4j)**, **OCR đa mô hình** và **Multi-LLM Auto-Fallback (Gemini / Groq / OpenAI)**.
>
> *Đồ án Chuyên ngành 2 — Khoa Khoa học Máy tính, Trường Đại học CNTT & Truyền thông Việt – Hàn (VKU).*

---

## 🌟 Tổng Quan Công Nghệ & Công Cụ Sử Dụng

| Hạng mục | Công nghệ / Công cụ | Vai trò |
|---|---|---|
| **Web Frontend** | Next.js `15.5.31`, React `19.3.1`, Tailwind CSS `3.4`, Lucide Icons, `react-force-graph-2d` | Giao diện Responsive, Dark/Light Mode đồng bộ, Đồ thị tri thức 2D tương tác |
| **Mobile App** | React Native, Expo SDK `58`, `expo-secure-store`, `expo-image-manipulator`, `react-native-webview` | Ứng dụng đa nền tảng **Android & iOS**, chụp ảnh OCR (tự resize & đổi `.HEIC → .jpg`), đồng bộ thời gian thực |
| **Backend API** | Python `3.12+`, FastAPI, Uvicorn, SQLAlchemy (async), `asyncpg`, `httpx` | API REST + SSE Streaming bất đồng bộ, kiến trúc Decoupled Client-Server |
| **AI Embedding (Tự huấn luyện)** | **Fine-tuned Vietnamese Bi-Encoder** (`nhanne/docugraph-vietnamese-embedding`, gốc `bkai-foundation-models/vietnamese-bi-encoder`, 768 chiều) qua PyTorch & Transformers | Tạo vector ngữ nghĩa tiếng Việt chạy local (tùy chọn chuyển `EMBEDDING_PROVIDER=gemini` 768 chiều trên Cloud nhẹ) |
| **AI LLM (Multi-LLM Fallback)** | **Google Gemini** (`gemini-2.5-flash`) · **Groq** (`llama-3.3-70b-versatile`) · **OpenAI** (`gpt-4o-mini`) | Hỏi đáp RAG, trích xuất Đồ thị tri thức, Tóm tắt đa tầng, Sinh trắc nghiệm AI (tự động chuyển dự phòng khi hết quota 429) |
| **Xử lý tài liệu & OCR** | PyMuPDF (`fitz`), `python-docx`, PaddleOCR (`PP-OCRv4/v5`), Gemini Vision OCR, BeautifulSoup4 | Đọc PDF text/scan, Word `.docx`, ảnh chụp, cào nội dung Web URL kèm đánh số trang |
| **Cơ sở dữ liệu kép** | **PostgreSQL 16** (Neon / Docker) + **Neo4j 5** (AuraDB / Docker) | PostgreSQL lưu dữ liệu quan hệ & Cache Zero-Token (9 bảng); Neo4j lưu Đồ thị tri thức, Vector Index 768 chiều & Full-Text Index |
| **Bảo mật & Xác thực** | PyJWT (HS256), `bcrypt`, Google OAuth2 | Xác thực Email/Mật khẩu + Google Sign-In, phân quyền chủ sở hữu & thành viên nhóm |
| **Huấn luyện & Đánh giá AI** | Google Colab (GPU T4), `MultipleNegativesRankingLoss`, RAGAS Framework | Fine-tune trên ~20.000 mẫu (`UIT-ViQuAD 2.0` + dữ liệu dự án) & đánh giá Retrieval/RAG |
| **Triển khai & DevOps** | Docker Compose, Render, Vercel, Neon, Neo4j AuraDB, Hugging Face Hub, Expo EAS Build | Chạy local bằng Docker hoặc deploy Cloud 24/7 miễn phí trên mọi mạng |

---

## 🏗️ Kiến Trúc Hệ Thống

```
┌──────────────────────────────────────────────────────────────────────────┐
│                        CLIENT (ĐA NỀN TẢNG)                              │
│  Web App (Next.js 15 · Vercel)    │   Mobile App (Expo · Android & iOS)  │
│  Dark/Light Mode · Responsive     │   Camera OCR · Offline Canvas Graph  │
└─────────────────────────────┬────────────────────────────────────────────┘
                              │ HTTPS REST API / SSE Streaming (JWT)
                              ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                     BACKEND API (FastAPI · Render / Local)               │
│  Routers: /api/auth  /api/notebooks  /sources  /chat  /graph             │
│           /study (Summary & Quiz)    /groups   /battle (Quiz Battle)     │
│                                                                          │
│  ┌──────────────────────┐ ┌─────────────────────┐ ┌───────────────────┐ │
│  │ document_processor   │ │ embedding_service   │ │ llm_service       │ │
│  │ PDF/DOCX/URL/OCR     │ │ Fine-tuned Local    │ │ Multi-LLM Auto    │ │
│  │ (Paddle / Gemini Vis)│ │ or Gemini (768-dim) │ │ Gemini→Groq→OpenAI│ │
│  └──────────────────────┘ └─────────────────────┘ └───────────────────┘ │
│  ┌──────────────────────┐ ┌─────────────────────┐ ┌───────────────────┐ │
│  │ rag_service          │ │ study_service       │ │ neo4j_service     │ │
│  │ Hybrid RRF (70/30)   │ │ Summary/Quiz Cache  │ │ KG + Vector + FT  │ │
│  └──────────────────────┘ └─────────────────────┘ └───────────────────┘ │
└──────────────────┬───────────────────────────────────┬───────────────────┘
                   ▼                                   ▼
   ┌───────────────────────────────┐   ┌─────────────────────────────────┐
   │   PostgreSQL 16 (Neon Cloud)  │   │     Neo4j 5 (AuraDB Cloud)      │
   │  users, notebooks, sources,   │   │  :Notebook, :Source, :Chunk     │
   │  chat_messages, summaries,    │   │  chunk_vector_index (768-dim)   │
   │  quizzes, study_groups,       │   │  chunk_fulltext_index (Lucene)  │
   │  members, group_notebooks     │   │  Knowledge Graph Entities/Rels  │
   └───────────────────────────────┘   └─────────────────────────────────┘
```

---

## ☁️ Hạ Tầng Triển Khai (Deploy Ở Đâu?)

Dự án được thiết kế để chạy mượt ở **cả 2 chế độ**: **Cloud 24/7 (0đ, mọi mạng Wi-Fi/4G/5G)** và **Local Full AI (Docker + Model tự train 540MB)**.

| Thành phần | Nền tảng Deploy | Ghi chú cấu hình |
|---|---|---|
| **Web Frontend** | **Vercel** (`Root Directory: frontend`) | Tự động CI/CD từ nhánh `main` GitHub, HTTPS sẵn, biến môi trường `NEXT_PUBLIC_API_URL` trỏ về Backend Render |
| **Backend API** | **Render.com** (Blueprint [render.yaml](render.yaml), Region Singapore) | Dùng [requirements.render.txt](backend/requirements.render.txt) siêu nhẹ (~160MB RAM) phù hợp gói Free 512MB RAM (`EMBEDDING_PROVIDER=gemini`, Gemini Vision OCR). Dùng `cron-job.org` ping `/api/health` mỗi 10 phút để giữ thức 24/7 |
| **PostgreSQL** | **Neon.tech** (Serverless Postgres, SSL) | Lưu trữ 9 bảng dữ liệu quan hệ & Cache Zero-Token; [database.py](backend/app/database.py) tự chuẩn hóa `postgresql+asyncpg://` + SSL |
| **Neo4j Graph & Vector DB** | **Neo4j AuraDB Free** | Lưu trữ Knowledge Graph, `chunk_vector_index` (768 chiều, cosine) và `chunk_fulltext_index` |
| **Fine-tuned Model Hub** | **Hugging Face Model Hub** | Trọng số model tự huấn luyện lưu công khai tại [`nhanne/docugraph-vietnamese-embedding`](https://huggingface.co/nhanne/docugraph-vietnamese-embedding) |
| **Mobile App** | **Expo Go** (iOS/Android) & **Expo EAS Build** (`.apk` Android) | Cấu hình sẵn [mobile/eas.json](mobile/eas.json) để đóng gói file `.apk` cài độc lập trên mọi máy Android |
| **VPS Full Model (Tùy chọn)** | **Docker** ([backend/Dockerfile](backend/Dockerfile)) | Dành cho máy chủ $\ge 4\text{GB}$ RAM để chạy trực tiếp 100% model tự train local + PaddleOCR |

---

## 🚀 Các Tính Năng Chính

1. **Nạp & Quét Tài Liệu Đa Định Dạng:** Hỗ trợ PDF (text & PDF scan OCR), Word (`.docx`), ảnh chụp (`.png`, `.jpg`, `.heic` trên iPhone) và đường dẫn Web URL; tự động lưu vết **số trang** cho từng đoạn văn.
2. **Hỏi Đáp Hybrid GraphRAG + Trích Dẫn Trang:** Kết hợp **70% Vector Search + 30% Full-Text Search** theo thuật toán **RRF (Reciprocal Rank Fusion)** cùng ngữ cảnh Đồ thị tri thức Neo4j; phản hồi Streaming kèm thẻ trích dẫn `[Tên file - Trang X]`.
3. **Đồ Thị Tri Thức Tương Tác (Knowledge Graph):** Tự động trích xuất Thực thể & Quan hệ, trực quan hóa 2D tương tác trên cả Web (`react-force-graph-2d`) và Mobile (`WebView` Canvas).
4. **Trợ Lý Học Tập AI (Zero-Token Cache):**
   - **Tóm tắt đa tầng:** `TL;DR`, ý chính kèm số trang, bảng thuật ngữ quan trọng và mẹo ôn tập.
   - **Sinh câu hỏi trắc nghiệm AI:** Tạo 3–10 câu hỏi trắc nghiệm kèm giải thích chi tiết & số trang; lưu cache trong PostgreSQL để mở lại **0 tốn token**.
5. **Nhóm Học Tập (Study Groups — Zero-Token Sharing):** Tạo nhóm sinh mã mời **6 ký tự**, chia sẻ Sổ tay cho thành viên cùng xem Tóm tắt / làm Quiz / Chat AI / xem Đồ thị mà không cần xử lý lại tài liệu.
6. **Đấu Trí Trắc Nghiệm Trực Tuyến (Multiplayer Quiz Battle):** Tạo phòng bằng **mã PIN 6 số** từ bộ Quiz của Notebook, đồng bộ thời gian theo **đồng hồ máy chủ (Server Clock)** (`waiting → countdown 3s → question 15s → reveal 5s → finished`), tính điểm tốc độ `100 + int(seconds_left * 10)` và vinh danh **Top 3 Podium**.
7. **Multi-LLM Auto-Fallback:** Tự động chuyển đổi dự phòng giữa **Gemini → Groq → OpenAI** khi gặp lỗi giới hạn lượt gọi (HTTP 429) hoặc sự cố mạng.

---

## 📈 Kết Quả Fine-Tune Mô Hình Vietnamese Embedding

Huấn luyện từ `bkai-foundation-models/vietnamese-bi-encoder` (768 chiều) bằng `MultipleNegativesRankingLoss` trên ~20.000 mẫu (`UIT-ViQuAD 2.0` + dữ liệu PDF dự án, `epochs=3`, `batch_size=32`, `lr=2e-5`, `fp16=True`):

| Metric (Tập Test) | Baseline (Gốc) | Fine-tuned | Cải thiện |
|---|---:|---:|---:|
| **Accuracy@1** | 72.46% | **80.19%** | **+7.73%** |
| **Accuracy@3** | 84.28% | **91.96%** | **+7.68%** |
| **Recall@5** | 88.74% | **94.45%** | **+5.71%** |
| **MRR@10** | 0.7923 | **0.8646** | **+0.0723** |
| **NDCG@10** | 0.8244 | **0.8904** | **+0.0660** |

---

## 🗄️ Cơ Sở Dữ Liệu

### PostgreSQL 16 (9 bảng)
- `users` · `notebooks` · `sources` · `chat_messages`
- `notebook_summaries` · `notebook_quizzes` *(Cache Zero-Token)*
- `study_groups` · `study_group_members` · `study_group_notebooks`

### Neo4j 5 (Graph & Hybrid Search)
- **Nodes:** `:Notebook`, `:Source`, `:Chunk` (gắn `embedding` 768 chiều & `page_number`), các nút thực thể (`:Person`, `:Organization`, `:Concept`, ...)
- **Indexes:** `chunk_vector_index` (VECTOR, 768-dim, cosine) & `chunk_fulltext_index` (FULLTEXT Lucene trên `Chunk.content`)

---

## 📁 Cấu Trúc Thư Mục

```text
THUCTAP/
├── backend/                          # Python FastAPI Backend
│   ├── app/
│   │   ├── main.py                   # Entry point, warm-up model, CORS, routers
│   │   ├── config.py                 # Pydantic Settings (.env)
│   │   ├── database.py               # Async SQLAlchemy + auto Neon SSL
│   │   ├── models/                   # user.py, notebook.py, study.py
│   │   ├── routers/                  # auth, notebooks, sources, chat, graph, study, groups, battle
│   │   └── services/                 # llm_service, rag_service, study_service, embedding_service,
│   │                                 # neo4j_service, document_processor, notebook_service, auth_service
│   ├── Dockerfile                    # Docker image full (PyTorch CPU + PaddleOCR, port 7860)
│   ├── requirements.txt              # Dependencies đầy đủ (Local / VPS)
│   ├── requirements.render.txt       # Dependencies siêu nhẹ cho Render Free (512MB RAM)
│   ├── evaluate_ragas.py             # Đánh giá chất lượng RAG với RAGAS
│   └── .env.example
├── frontend/                         # Next.js 15 Web Application
│   ├── app/                          # layout.jsx, page.jsx, globals.css
│   ├── components/                   # AuthModal, ChatInterface, DocumentUpload, DocumentList,
│   │                                 # SourceViewer, KnowledgeGraph, StudyAssistant,
│   │                                 # StudyGroupsPanel, QuizBattlePanel
│   ├── context/                      # AuthContext.jsx, ThemeContext.jsx (Dark/Light Mode)
│   └── lib/                          # api.js, constants.js
├── mobile/                           # React Native + Expo SDK 58 (Android & iOS)
│   ├── src/screens/                  # Auth, Notebooks, Workspace, SourcesTab, ChatTab,
│   │                                 # StudyTab, GraphTab, GroupsTab, BattleTab
│   ├── src/components/               # ServerUrlModal.js (đổi URL Backend ngay trong app)
│   ├── app.json & eas.json           # Cấu hình quyền Camera & build APK
├── training/                         # Pipeline tạo dataset & notebook Fine-tune Colab T4
├── model/                            # Trọng số model fine-tune local (gitignored)
├── docker-compose.yml                # PostgreSQL 16 + Neo4j 5.12 local
└── render.yaml                       # Render Blueprint deploy tự động
```

---

## 📖 Hướng Dẫn Cài Đặt & Cách Sử Dụng

### 1. Chạy Local Đầy Đủ (Có Model Tự Train + PaddleOCR)

**Yêu cầu:** Python `>= 3.12`, Node.js `>= 18`, Docker Desktop, và ít nhất 1 API Key (`GEMINI_API_KEY`, `GROQ_API_KEY` hoặc `OPENAI_API_KEY`).

```bash
# Bước 1: Khởi động PostgreSQL 16 & Neo4j 5.12 local
docker-compose up -d

# Bước 2: Cấu hình Backend
cd backend
cp .env.example .env
# Mở backend/.env điền GEMINI_API_KEY (và tùy chọn GROQ_API_KEY, OPENAI_API_KEY)

# Bước 3: Cài đặt & chạy Backend (port 8000)
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
pip install -e .
uvicorn app.main:app --host 0.0.0.0 --port 8000

# Bước 4: Chạy Web Frontend (port 3000)
cd ../frontend
npm install
npm run dev
```

- **Web App:** http://localhost:3000
- **API Docs (Swagger):** http://localhost:8000/docs
- **Health & Active LLM Check:** http://localhost:8000/api/health
- **Neo4j Browser:** http://localhost:7474

---

### 2. Chạy Ứng Dụng Mobile (Android & iPhone)

#### Cách A: Chạy nhanh bằng Expo Go (iPhone & Android)
```bash
cd mobile
npm install
npx expo start --lan --port 8081
```
1. Cài **Expo Go** trên App Store / Google Play và mở URL `exp://<IP-LAN-may-tinh>:8081`.
2. Trên màn hình Đăng nhập, bấm biểu tượng **⚙️ (Cài đặt Server)** → nhập URL Backend (link Render `https://...onrender.com` hoặc `http://<IP-LAN>:8000`) → bấm **Kiểm tra kết nối** → **Lưu**.

#### Cách B: Đóng gói file `.apk` cài độc lập cho Android (Miễn phí qua EAS)
```bash
npm install -g eas-cli
eas login
cd mobile
eas build -p android --profile preview
```
Quét mã QR trả về sau khi build để tải và cài trực tiếp file `.apk` lên máy Android.

---

### 3. Deploy Lên Cloud Miễn Phí (24/7 Mọi Mạng)

1. **PostgreSQL (Neon):** Tạo project tại https://neon.tech → lấy `DATABASE_URL`.
2. **Neo4j (AuraDB):** Tạo instance Free tại https://console.neo4j.io → lấy `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`.
3. **Backend (Render):** Vào https://dashboard.render.com → **New + → Blueprint** → kết nối repo GitHub này (tự đọc [render.yaml](render.yaml)) → điền 6 biến bí mật (`DATABASE_URL`, `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, `GEMINI_API_KEY`, `GROQ_API_KEY`).
   - *(Mẹo giữ Render thức 24/7)*: Tạo cronjob miễn phí tại https://cron-job.org ping `https://<ten-service>.onrender.com/api/health` mỗi **10 phút**.
4. **Web Frontend (Vercel):** Vào https://vercel.com → **Import GitHub repo** → chọn `Root Directory = frontend` → thêm biến `NEXT_PUBLIC_API_URL = https://<ten-service>.onrender.com` → bấm **Deploy**.

---

### 4. Hướng Dẫn Sử Dụng Nhanh Cho Người Dùng

1. **Đăng ký / Đăng nhập:** Tạo tài khoản bằng Email & Mật khẩu (hoặc Google OAuth2); chuyển đổi chế độ **Sáng / Tối** ngay trên thanh tiêu đề.
2. **Tạo Sổ tay & Nạp tài liệu:** Bấm **Tạo Notebook** → tải lên PDF, `.docx`, ảnh chụp (trên điện thoại bấm **Chụp ảnh OCR**), hoặc dán URL bài viết → chờ trạng thái chuyển sang **Sẵn sàng**.
3. **Hỏi đáp Hybrid GraphRAG:** Nhập câu hỏi vào khung **Chat AI** → nhận câu trả lời Streaming kèm thẻ trích dẫn `[Tên file · Trang X]`.
4. **Ôn tập thông minh:** Chuyển sang tab **Tóm tắt & Quiz** để tạo bản Tóm tắt đa tầng và sinh bộ trắc nghiệm 3–10 câu luyện tập tức thì.
5. **Khám phá Đồ thị tri thức:** Mở tab **Đồ thị** để quan sát và tương tác với mạng lưới thực thể & mối quan hệ của toàn bộ tài liệu.
6. **Học nhóm & Đấu trí:**
   - Vào **Nhóm học tập** → tạo nhóm lấy mã mời 6 ký tự → chia sẻ Sổ tay cho bạn bè cùng học (Zero-Token).
   - Vào **Đấu trí Quiz** → tạo phòng lấy mã PIN 6 số → bạn bè nhập PIN tham gia đua tốc độ trả lời và xem bảng xếp hạng **Top 3 Podium**.

---

## 🔌 Danh Sách API Chính

| Nhóm | Method & Endpoint | Mô tả |
|---|---|---|
| **Auth** | `POST /api/auth/register`, `/api/auth/login`, `/api/auth/google`, `GET /api/auth/me` | Đăng ký, đăng nhập JWT & Google OAuth2 |
| **Notebooks** | `GET/POST /api/notebooks`, `PATCH/DELETE /api/notebooks/{id}` | Quản lý Sổ tay (đồng bộ PostgreSQL + Neo4j) |
| **Sources** | `POST /api/notebooks/{id}/sources/upload`, `/url`, `GET/DELETE .../sources/{sid}` | Upload PDF/DOCX/Ảnh OCR, cào URL, xem file |
| **Chat RAG** | `POST /api/notebooks/{id}/chat` (SSE), `/chat/sync` (JSON), `GET/DELETE /chat/history` | Hỏi đáp Hybrid GraphRAG streaming & sync |
| **Graph** | `GET /api/notebooks/{id}/graph` | Truy xuất nút & cạnh Đồ thị tri thức Neo4j |
| **Study** | `GET/POST /api/notebooks/{id}/study/summary`, `/study/quiz` | Tóm tắt đa tầng & Sinh Quiz AI (Cache DB) |
| **Groups** | `GET/POST /api/groups`, `POST /api/groups/join`, `POST /api/groups/{gid}/notebooks` | Nhóm học tập, mã mời 6 ký tự, chia sẻ Zero-Token |
| **Battle** | `POST /api/battle/rooms`, `POST /api/battle/{pin}/join`, `/start`, `/answer`, `GET /api/battle/{pin}` | Phòng đấu Quiz mã PIN 6 số, đồng bộ đồng hồ server |
| **System** | `GET /api/health` | Kiểm tra trạng thái server & danh sách LLM đang bật |

---

## 🔧 Biến Môi Trường Mẫu ([backend/.env.example](backend/.env.example))

```env
# Multi-LLM APIs (Auto-Fallback: Gemini -> Groq -> OpenAI)
GEMINI_API_KEY=your_gemini_api_key_here
GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
LLM_PROVIDER=auto

# Databases
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/notebooklm
NEO4J_URI=bolt://localhost:7687
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=neo4j_password

# Embedding ("local" = model tự fine-tune 768-dim | "gemini" = API 768-dim cho Cloud nhẹ)
EMBEDDING_PROVIDER=local
LOCAL_EMBEDDING_MODEL_PATH=../model/vietnamese-embedding-finetuned
LOCAL_EMBEDDING_DEVICE=cpu

# Auth & CORS
JWT_SECRET_KEY=change-me-to-a-strong-random-secret-key
CORS_ORIGINS=http://localhost:3000,http://localhost:8081
```
