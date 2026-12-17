# 📱 DocuGraph RAG Mobile (React Native + Expo)

Ứng dụng di động đa nền tảng (**Android & iOS**) kết nối chung Backend FastAPI với bản Web Next.js — hỗ trợ:
- Đăng nhập / Đăng ký (JWT lưu trong `expo-secure-store`)
- Quản lý Notebook (tạo, xóa, Pull-to-Refresh đồng bộ dữ liệu)
- **Chụp ảnh tài liệu OCR** bằng Camera (tự động resize & đổi `.HEIC` của iPhone sang `.jpg`), chọn PDF, chọn ảnh thư viện, thêm URL
- **Hỏi đáp AI (Hybrid GraphRAG)** kèm thẻ trích dẫn tên file & số trang (`Trang X`)
- **Đồ thị tri thức 2D (Knowledge Graph)** tương tác cảm ứng (kéo, zoom 2 ngón, chạm node xem mô tả)
- **Dark Mode / Light Mode** & **Cấu hình Backend URL trực tiếp trong app** (nút ⚙️ `Server`)

---

## 🚀 Cách chạy trên iPhone & Android từ máy Windows

### Bước 1: Chạy Backend mở ra mạng (`0.0.0.0`)
```powershell
docker-compose up -d
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### Bước 2: Mở HTTPS cho điện thoại kết nối (khuyên dùng Cloudflare Tunnel miễn phí)
```powershell
# Cài 1 lần (Windows):
winget install --id Cloudflare.cloudflared

# Mở tunnel HTTPS trỏ về Backend port 8000:
cloudflared tunnel --url http://localhost:8000
```
Copy đường dẫn `https://xxxx.trycloudflare.com` hiện ra trên terminal.

*(Hoặc nếu dùng chung Wi-Fi ở nhà không bị chặn LAN, bạn có thể dùng IP LAN của laptop, ví dụ `http://192.168.1.10:8000` và mở port `8000` trong Windows Firewall.)*

### Bước 3: Chạy Expo trên máy tính & quét QR bằng điện thoại
```powershell
cd mobile
npx expo start --tunnel
```
- **Trên iPhone:** Cài app **Expo Go** từ App Store → mở Camera iPhone quét mã QR trên terminal.
- **Trên Android:** Cài app **Expo Go** từ CH Play → mở Expo Go quét mã QR trên terminal.
- **Cấu hình Server trong app:** Trên màn hình Đăng nhập, bấm nút **`Server`** (góc trên phải) → dán URL `https://xxxx.trycloudflare.com` → bấm **Kiểm tra & Lưu** → đăng nhập và dùng ngay!

---

## 📦 Đóng gói file `.apk` cài độc lập cho Android (Miễn phí qua EAS Build)

```powershell
cd mobile
npm install -g eas-cli
eas login
eas build -p android --profile preview
```
Sau khi build xong (~5–10 phút trên cloud), tải file `.apk` về điện thoại Android cài trực tiếp. Khi đổi server/tunnel, chỉ cần bấm nút **`Server`** trong app để nhập URL mới — **không cần build lại `.apk`**!
