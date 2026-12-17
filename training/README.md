# 🧠 Training — Fine-tune Embedding Model cho DocuGraph RAG

Thư mục này chứa toàn bộ quy trình chuẩn bị dữ liệu và huấn luyện (fine-tune) mô hình **Embedding tiếng Việt** (`bkai-foundation-models/vietnamese-bi-encoder`, 768 chiều) để thay thế API `gemini-embedding-001` trong hệ thống **DocuGraph RAG**.

## 📁 Cấu trúc thư mục

```text
training/
├── README.md                      # Hướng dẫn sử dụng
├── generate_dataset.py            # Script đọc PDF của dự án & sinh cặp (query, positive) bằng Gemini
├── train_embedding_colab.ipynb    # Notebook chạy Fine-tune & vẽ biểu đồ trên Google Colab (GPU T4)
├── data/                          # Chứa train/val/test.jsonl sau khi chạy generate_dataset.py
└── .gitignore
```

## 🚀 Quy trình thực hiện (3 bước)

### Bước 1: Sinh dữ liệu từ các file PDF của dự án (chạy trên máy bạn)

Script dùng lại môi trường ảo `backend/.venv` và `GEMINI_API_KEY` trong `backend/.env` nên không cần cài thêm thư viện:

```powershell
# Từ thư mục gốc THUCTAP:
.\backend\.venv\Scripts\python.exe training\generate_dataset.py
```

Tùy chọn hữu ích:
- Chạy thử nhanh với 10 chunk đầu tiên:
  ```powershell
  .\backend\.venv\Scripts\python.exe training\generate_dataset.py --max-chunks 10
  ```
- Chỉ định thư mục PDF riêng:
  ```powershell
  .\backend\.venv\Scripts\python.exe training\generate_dataset.py --pdf-dirs RAGS backend/uploads
  ```

Kết quả được lưu vào `training/data/`:
- `custom_train.jsonl` (80%)
- `custom_val.jsonl` (10%)
- `custom_test.jsonl` (10%)

### Bước 2: Huấn luyện (Fine-tune) trên Google Colab

1. Mở [Google Colab](https://colab.research.google.com/) và tải file `training/train_embedding_colab.ipynb` lên.
2. Vào **Runtime → Change runtime type → chọn `T4 GPU`**.
3. Tải 3 file `custom_train.jsonl`, `custom_val.jsonl`, `custom_test.jsonl` lên Google Drive vào thư mục `MyDrive/docugraph_training/data/` *(nếu chưa chạy Bước 1, notebook vẫn tự chạy được bằng bộ dữ liệu mở `UIT-ViQuAD2.0`)*.
4. Bấm **Run all** để:
   - Đo điểm mốc (**Baseline**) trên tập Test.
   - Fine-tune mô hình bằng `MultipleNegativesRankingLoss`.
   - Xuất biểu đồ **Training Loss** và bảng so sánh **Baseline vs Fine-tuned**.
   - Nén mô hình thành file `vietnamese-embedding-finetuned.zip` trong Google Drive.

### Bước 3: Tải model về & Tích hợp vào Backend

Giải nén `vietnamese-embedding-finetuned.zip` vào thư mục:
```text
backend/models/vietnamese-embedding-finetuned/
```
Sau đó cấu hình `embedding_service.py` sử dụng mô hình local này và chạy lại `backend/evaluate_ragas.py` để so sánh kết quả RAGAS.
