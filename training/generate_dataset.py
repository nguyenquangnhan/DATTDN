r"""Generate Vietnamese (query, positive) retrieval dataset from project PDFs.

Uses PyMuPDF (fitz) to extract text and Gemini REST API (via httpx) to generate
natural Vietnamese questions for each chunk.

Usage (from project root THUCTAP):
    .\backend\.venv\Scripts\python.exe training\generate_dataset.py
    .\backend\.venv\Scripts\python.exe training\generate_dataset.py --max-chunks 15
"""

import argparse
import hashlib
import json
import os
import random
import sys
import time
from pathlib import Path

import fitz  # PyMuPDF
import httpx
from dotenv import load_dotenv

# Project paths
ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_ENV = ROOT_DIR / "backend" / ".env"
DEFAULT_OUTPUT_DIR = Path(__file__).resolve().parent / "data"

PROMPT_TEMPLATE = """Bạn là chuyên gia tạo dữ liệu huấn luyện cho hệ thống tìm kiếm tài liệu (RAG) tiếng Việt.
Hãy đọc đoạn văn bản dưới đây và tạo đúng {num_q} câu hỏi tiếng Việt tự nhiên mà người dùng thực tế có thể hỏi để tìm thông tin trong đoạn văn này.

Yêu cầu:
- Câu hỏi phải trả lời được HOÀN TOÀN dựa trên thông tin trong đoạn văn.
- Diễn đạt tự nhiên, đa dạng cách hỏi (không copy nguyên văn tiêu đề hay câu trong đoạn văn).
- Không dùng các cụm từ chung chung như "trong đoạn văn trên", "tài liệu này nói gì".
- Mỗi câu hỏi nên rõ ngữ cảnh (có nhắc tên đối tượng/khái niệm cụ thể để câu hỏi đứng độc lập vẫn hiểu được).

Đoạn văn bản:
\"\"\"
{chunk}
\"\"\"
"""


def file_md5(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(65536), b""):
            h.update(block)
    return h.hexdigest()


def collect_unique_pdfs(pdf_dirs: list[Path]) -> list[Path]:
    seen_hashes: set[str] = set()
    unique_pdfs: list[Path] = []
    for folder in pdf_dirs:
        if not folder.exists():
            print(f"[WARN] Không tìm thấy thư mục: {folder}")
            continue
        for pdf_path in sorted(folder.glob("*.pdf")):
            digest = file_md5(pdf_path)
            if digest not in seen_hashes:
                seen_hashes.add(digest)
                unique_pdfs.append(pdf_path)
            else:
                print(f"[SKIP] Trùng nội dung: {pdf_path.name}")
    return unique_pdfs


def split_text_recursive(text: str, chunk_size: int = 1000, chunk_overlap: int = 200) -> list[str]:
    """Lightweight recursive text splitter matching backend chunking parameters."""
    text = text.strip()
    if not text:
        return []
    if len(text) <= chunk_size:
        return [text]

    separators = ["\n\n", "\n", ". ", " "]
    chunks: list[str] = []
    start = 0
    n = len(text)

    while start < n:
        end = min(start + chunk_size, n)
        if end < n:
            cut = -1
            for sep in separators:
                pos = text.rfind(sep, start + chunk_size // 2, end)
                if pos != -1:
                    cut = pos + len(sep)
                    break
            if cut != -1:
                end = cut

        piece = text[start:end].strip()
        if len(piece) >= 150:
            chunks.append(piece)

        if end >= n:
            break
        start = max(end - chunk_overlap, start + 1)

    return chunks


def extract_and_chunk_pdf(pdf_path: Path, chunk_size: int, chunk_overlap: int) -> list[str]:
    doc = fitz.open(str(pdf_path))
    pages_text = []
    for page in doc:
        text = page.get_text("text").strip()
        if text:
            pages_text.append(text)
    doc.close()

    full_text = "\n\n".join(pages_text)
    if not full_text.strip():
        print(f"[WARN] {pdf_path.name} không có text chọn được (có thể là PDF scan), bỏ qua.")
        return []

    return split_text_recursive(full_text, chunk_size=chunk_size, chunk_overlap=chunk_overlap)


def generate_questions_for_chunk(
    http_client: httpx.Client,
    api_key: str,
    model: str,
    chunk: str,
    num_questions: int,
    max_retries: int = 3,
) -> list[str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    prompt = PROMPT_TEMPLATE.format(num_q=num_questions, chunk=chunk)
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.4,
            "thinkingConfig": {"thinkingBudget": 0},
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "questions": {
                        "type": "ARRAY",
                        "items": {"type": "STRING"},
                    }
                },
                "required": ["questions"],
            },
        },
    }

    for attempt in range(1, max_retries + 1):
        try:
            resp = http_client.post(url, params={"key": api_key}, json=payload, timeout=60.0)
            resp.raise_for_status()
            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(raw_text)
            questions = parsed.get("questions", [])
            clean_qs = [q.strip() for q in questions if isinstance(q, str) and len(q.strip()) >= 15]
            return clean_qs[:num_questions]
        except Exception as e:
            wait_sec = 3 * attempt
            print(f"  [Retry {attempt}/{max_retries}] Lỗi gọi Gemini: {e}. Đợi {wait_sec}s...")
            time.sleep(wait_sec)
    return []


def save_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def main():
    parser = argparse.ArgumentParser(description="Sinh dataset (query, positive) từ PDF cho fine-tune Embedding.")
    parser.add_argument(
        "--pdf-dirs",
        nargs="+",
        default=["RAGS", "backend/uploads"],
        help="Các thư mục chứa file PDF (mặc định: RAGS backend/uploads)",
    )
    parser.add_argument("--output-dir", default=str(DEFAULT_OUTPUT_DIR), help="Thư mục lưu file .jsonl")
    parser.add_argument("--chunk-size", type=int, default=1000)
    parser.add_argument("--chunk-overlap", type=int, default=200)
    parser.add_argument("--questions-per-chunk", type=int, default=3)
    parser.add_argument("--max-chunks", type=int, default=0, help="Giới hạn số chunk để test nhanh (0 = không giới hạn)")
    parser.add_argument("--sleep", type=float, default=1.0, help="Thời gian nghỉ (giây) giữa mỗi lần gọi API")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    # Load GEMINI_API_KEY from backend/.env
    if BACKEND_ENV.exists():
        load_dotenv(BACKEND_ENV)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model_name = os.getenv("CHAT_MODEL", "gemini-2.5-flash").strip()

    if not api_key or api_key == "your_gemini_api_key_here":
        print(f"[ERROR] Không tìm thấy GEMINI_API_KEY hợp lệ trong {BACKEND_ENV}")
        sys.exit(1)

    pdf_dirs = [ROOT_DIR / d for d in args.pdf_dirs]
    pdfs = collect_unique_pdfs(pdf_dirs)
    if not pdfs:
        print("[ERROR] Không tìm thấy file PDF nào.")
        sys.exit(1)

    print(f"Tìm thấy {len(pdfs)} file PDF duy nhất:")
    all_chunks: list[dict] = []
    for pdf in pdfs:
        chunks = extract_and_chunk_pdf(pdf, args.chunk_size, args.chunk_overlap)
        print(f"  - {pdf.name}: {len(chunks)} chunks")
        for idx, text in enumerate(chunks):
            all_chunks.append({"source": pdf.name, "chunk_id": f"{pdf.stem}_{idx}", "text": text})

    if args.max_chunks > 0:
        all_chunks = all_chunks[: args.max_chunks]
        print(f"Giới hạn xử lý {len(all_chunks)} chunks (--max-chunks).")

    if not all_chunks:
        print("[ERROR] Không trích xuất được chunk nào.")
        sys.exit(1)

    grouped_by_chunk: list[list[dict]] = []

    print(f"\nBắt đầu sinh câu hỏi bằng {model_name}...")
    with httpx.Client() as http_client:
        for i, item in enumerate(all_chunks, start=1):
            questions = generate_questions_for_chunk(
                http_client=http_client,
                api_key=api_key,
                model=model_name,
                chunk=item["text"],
                num_questions=args.questions_per_chunk,
            )
            pairs = [
                {
                    "query": q,
                    "positive": item["text"],
                    "source": item["source"],
                    "chunk_id": item["chunk_id"],
                }
                for q in questions
            ]
            if pairs:
                grouped_by_chunk.append(pairs)
            print(f"  [{i}/{len(all_chunks)}] {item['chunk_id']} -> {len(pairs)} câu hỏi", flush=True)
            if args.sleep > 0 and i < len(all_chunks):
                time.sleep(args.sleep)

    # Split theo CHUNK để tránh data leakage giữa train / val / test
    random.seed(args.seed)
    random.shuffle(grouped_by_chunk)

    n = len(grouped_by_chunk)
    n_train = max(1, int(n * 0.8))
    n_val = max(1, int(n * 0.1)) if n >= 5 else 0

    train_groups = grouped_by_chunk[:n_train]
    val_groups = grouped_by_chunk[n_train : n_train + n_val]
    test_groups = grouped_by_chunk[n_train + n_val :]

    train_rows = [row for g in train_groups for row in g]
    val_rows = [row for g in val_groups for row in g]
    test_rows = [row for g in test_groups for row in g]

    out_dir = Path(args.output_dir)
    save_jsonl(out_dir / "custom_train.jsonl", train_rows)
    save_jsonl(out_dir / "custom_val.jsonl", val_rows)
    save_jsonl(out_dir / "custom_test.jsonl", test_rows)

    print("\n✅ Hoàn tất sinh dataset!")
    print(f"  - Train: {len(train_rows)} cặp ({len(train_groups)} chunks) -> {out_dir / 'custom_train.jsonl'}")
    print(f"  - Val:   {len(val_rows)} cặp ({len(val_groups)} chunks) -> {out_dir / 'custom_val.jsonl'}")
    print(f"  - Test:  {len(test_rows)} cặp ({len(test_groups)} chunks) -> {out_dir / 'custom_test.jsonl'}")


if __name__ == "__main__":
    main()
