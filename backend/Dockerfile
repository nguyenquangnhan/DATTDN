# DocuGraph RAG Backend - Dockerfile (Hugging Face Spaces & Cloud VPS Ready)
FROM python:3.12-slim

# System dependencies for PaddleOCR, PyMuPDF, OpenCV
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    ca-certificates \
    libgl1 \
    libglib2.0-0 \
    libgomp1 \
    libsm6 \
    libxext6 \
    libxrender1 \
    && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces requires non-root user (uid 1000)
RUN useradd -m -u 1000 user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    HF_HOME=/home/user/.cache/huggingface \
    PADDLEX_HOME=/home/user/.cache/paddlex \
    PYTHONUNBUFFERED=1 \
    PORT=7860

WORKDIR /app

# Install CPU-only PyTorch first (much smaller & faster for CPU Spaces)
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir torch==2.6.0 --index-url https://download.pytorch.org/whl/cpu

# Install backend dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend source code
COPY app ./app

# Ensure writable upload & cache directories for uid 1000
RUN mkdir -p /app/uploads /home/user/.cache/huggingface /home/user/.paddleocr && \
    chown -R user:user /app /home/user

USER user

EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
