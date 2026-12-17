"""DocuGraph Backend - Unified Multi-Provider LLM Service

Supports Google Gemini, Groq API, and OpenAI API with automatic priority
selection and seamless fallback when a provider hits rate limits (429),
quota errors, or network failures.
"""

import asyncio
import json
import logging
import re
from typing import AsyncGenerator, Type

import httpx
from pydantic import BaseModel

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

# Lazy-loaded Gemini clients
_gemini_chat_model = None
_gemini_sdk_client = None

VALID_PROVIDERS = ("gemini", "groq", "openai")


def _clean_key(key: str | None) -> str:
    if not key:
        return ""
    return key.strip().strip('"').strip("'").strip()


def _is_valid_key(key: str | None) -> bool:
    cleaned = _clean_key(key)
    if not cleaned or cleaned.lower().startswith("your_"):
        return False
    return True


def get_configured_providers() -> list[str]:
    """Return ordered list of LLM providers that have a valid API key configured."""
    available = []
    if _is_valid_key(settings.GEMINI_API_KEY):
        available.append("gemini")
    if _is_valid_key(settings.GROQ_API_KEY):
        available.append("groq")
    if _is_valid_key(settings.OPENAI_API_KEY):
        available.append("openai")

    preferred = (settings.LLM_PROVIDER or "auto").strip().lower()
    if preferred in available:
        return [preferred] + [p for p in available if p != preferred]
    return available


def get_active_llm_info() -> dict:
    """Return non-sensitive metadata about configured LLM providers."""
    providers = get_configured_providers()
    models = {
        "gemini": settings.CHAT_MODEL,
        "groq": settings.GROQ_MODEL,
        "openai": settings.OPENAI_MODEL,
    }
    return {
        "preference": settings.LLM_PROVIDER,
        "active_order": providers,
        "models": {p: models[p] for p in providers},
    }


def _normalize_openai_messages(messages: list[tuple[str, str]]) -> list[dict[str, str]]:
    """Convert LangChain-style (role, content) tuples to OpenAI/Groq message dicts."""
    role_map = {
        "system": "system",
        "human": "user",
        "user": "user",
        "ai": "assistant",
        "assistant": "assistant",
    }
    return [
        {"role": role_map.get(role.lower(), "user"), "content": content}
        for role, content in messages
    ]


def _extract_text(content) -> str:
    """Safely coerce LangChain/Gemini string or multimodal block list into plain text."""
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and item.get("type") == "text":
                parts.append(str(item.get("text", "")))
            elif isinstance(item, dict) and "text" in item:
                parts.append(str(item["text"]))
        return "".join(parts)
    return str(content)


def _extract_json_object(text: str) -> dict:
    """Parse JSON safely, stripping optional markdown code fences."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return json.loads(cleaned)


def _get_gemini_chat_model():
    global _gemini_chat_model
    if _gemini_chat_model is None:
        from langchain_google_genai import ChatGoogleGenerativeAI

        _gemini_chat_model = ChatGoogleGenerativeAI(
            model=settings.CHAT_MODEL,
            google_api_key=_clean_key(settings.GEMINI_API_KEY),
            temperature=0.3,
            max_output_tokens=4096,
        )
    return _gemini_chat_model


def _get_gemini_sdk_client():
    global _gemini_sdk_client
    if _gemini_sdk_client is None:
        from google import genai

        _gemini_sdk_client = genai.Client(api_key=_clean_key(settings.GEMINI_API_KEY))
    return _gemini_sdk_client


DEPRECATED_GROQ_MODELS = {"llama-3.3-70b-versatile", "llama3-70b-8192", "llama3-8b-8192"}


def _get_openai_compat_config(provider: str) -> tuple[str, str, str]:
    """Return (base_url, api_key, model) for OpenAI or Groq."""
    if provider == "groq":
        model = (settings.GROQ_MODEL or "openai/gpt-oss-120b").strip()
        if model in DEPRECATED_GROQ_MODELS:
            model = "openai/gpt-oss-120b"
        return (
            settings.GROQ_BASE_URL.rstrip("/"),
            _clean_key(settings.GROQ_API_KEY),
            model,
        )
    if provider == "openai":
        return (
            settings.OPENAI_BASE_URL.rstrip("/"),
            _clean_key(settings.OPENAI_API_KEY),
            settings.OPENAI_MODEL,
        )
    raise ValueError(f"Unsupported OpenAI-compatible provider: {provider}")


# ── Non-Streaming Chat Completion ─────────────────────────────────────────────


async def _call_openai_compat_chat(
    provider: str,
    messages: list[tuple[str, str]],
    temperature: float = 0.3,
    max_tokens: int = 4096,
) -> str:
    base_url, api_key, model = _get_openai_compat_config(provider)
    payload = {
        "model": model,
        "messages": _normalize_openai_messages(messages),
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=90.0) as client:
        resp = await client.post(
            f"{base_url}/chat/completions",
            headers=headers,
            json=payload,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"{provider.upper()} HTTP {resp.status_code}: {resp.text[:300]}")
        data = resp.json()
        return data["choices"][0]["message"]["content"] or ""


async def generate_chat_completion(
    messages: list[tuple[str, str]],
    temperature: float = 0.3,
    max_tokens: int = 4096,
) -> str:
    """Generate a chat response using configured providers with automatic fallback."""
    providers = get_configured_providers()
    if not providers:
        raise RuntimeError(
            "Chưa cấu hình API Key nào (GEMINI_API_KEY, GROQ_API_KEY hoặc OPENAI_API_KEY) trong file .env."
        )

    errors: list[str] = []
    for provider in providers:
        try:
            if provider == "gemini":
                chat_model = _get_gemini_chat_model()
                response = await chat_model.ainvoke(messages)
                return _extract_text(response.content)
            return await _call_openai_compat_chat(
                provider, messages, temperature=temperature, max_tokens=max_tokens
            )
        except Exception as e:
            errors.append(f"{provider}: {str(e)[:220]}")
            logger.warning(f"LLM provider '{provider}' failed in chat completion: {e}. Trying next provider...")

    raise RuntimeError("Tất cả LLM provider đều thất bại: " + " | ".join(errors))


# ── Streaming Chat Completion ─────────────────────────────────────────────────


async def _stream_openai_compat_chat(
    provider: str,
    messages: list[tuple[str, str]],
    temperature: float = 0.3,
    max_tokens: int = 4096,
) -> AsyncGenerator[str, None]:
    base_url, api_key, model = _get_openai_compat_config(provider)
    payload = {
        "model": model,
        "messages": _normalize_openai_messages(messages),
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": True,
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=120.0) as client:
        async with client.stream(
            "POST",
            f"{base_url}/chat/completions",
            headers=headers,
            json=payload,
        ) as resp:
            if resp.status_code >= 400:
                body = await resp.aread()
                raise RuntimeError(
                    f"{provider.upper()} HTTP {resp.status_code}: {body.decode('utf-8', errors='ignore')[:300]}"
                )
            async for line in resp.aiter_lines():
                if not line or not line.startswith("data:"):
                    continue
                data_str = line[5:].strip()
                if data_str == "[DONE]":
                    break
                try:
                    chunk = json.loads(data_str)
                    delta = chunk["choices"][0].get("delta", {})
                    token = delta.get("content")
                    if token:
                        yield token
                except (json.JSONDecodeError, KeyError, IndexError):
                    continue


async def stream_chat_completion(
    messages: list[tuple[str, str]],
    temperature: float = 0.3,
    max_tokens: int = 4096,
) -> AsyncGenerator[str, None]:
    """Stream text tokens from configured LLM providers with automatic fallback."""
    providers = get_configured_providers()
    if not providers:
        raise RuntimeError(
            "Chưa cấu hình API Key nào (GEMINI_API_KEY, GROQ_API_KEY hoặc OPENAI_API_KEY) trong file .env."
        )

    last_error: Exception | None = None
    for provider in providers:
        yielded_any = False
        try:
            if provider == "gemini":
                chat_model = _get_gemini_chat_model()
                async for chunk in chat_model.astream(messages):
                    text = _extract_text(chunk.content)
                    if text:
                        yielded_any = True
                        yield text
            else:
                async for token in _stream_openai_compat_chat(
                    provider, messages, temperature=temperature, max_tokens=max_tokens
                ):
                    yielded_any = True
                    yield token
            return
        except Exception as e:
            last_error = e
            if yielded_any:
                # Stream already started sending partial content to client
                logger.error(f"LLM provider '{provider}' interrupted mid-stream: {e}")
                raise
            logger.warning(f"LLM provider '{provider}' failed to start stream: {e}. Trying next provider...")

    raise RuntimeError(f"Tất cả LLM provider đều thất bại khi stream. Lỗi cuối: {last_error}")


# ── Structured JSON Generation (Summary, Quiz, Knowledge Graph) ───────────────


async def _call_gemini_json(
    prompt: str,
    schema: Type[BaseModel],
    system_instruction: str | None = None,
    temperature: float = 0.3,
) -> dict:
    from google.genai import types

    def _run():
        client = _get_gemini_sdk_client()
        cfg_kwargs = {
            "response_mime_type": "application/json",
            "response_schema": schema,
            "temperature": temperature,
        }
        if system_instruction:
            cfg_kwargs["system_instruction"] = system_instruction

        resp = client.models.generate_content(
            model=settings.CHAT_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(**cfg_kwargs),
        )
        return _extract_json_object(resp.text or "{}")

    return await asyncio.to_thread(_run)


async def _call_openai_compat_json(
    provider: str,
    prompt: str,
    schema: Type[BaseModel],
    system_instruction: str | None = None,
    temperature: float = 0.3,
) -> dict:
    base_url, api_key, model = _get_openai_compat_config(provider)
    schema_json = json.dumps(schema.model_json_schema(), ensure_ascii=False)

    sys_parts = []
    if system_instruction:
        sys_parts.append(system_instruction)
    sys_parts.append(
        "You MUST respond with a single valid JSON object matching this exact JSON Schema "
        "(do not include markdown code fences or extra commentary):\n"
        f"{schema_json}"
    )

    # Groq free tier has a strict per-request token limit (~12k TPM); trim long prompts safely
    effective_prompt = prompt
    if provider == "groq" and len(effective_prompt) > 12000:
        effective_prompt = effective_prompt[:12000] + "\n...[đã rút gọn nội dung để phù hợp giới hạn token]"

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": "\n\n".join(sys_parts)},
            {"role": "user", "content": effective_prompt},
        ],
        "temperature": temperature,
        "max_tokens": 4096,
        "response_format": {"type": "json_object"},
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.post(
            f"{base_url}/chat/completions",
            headers=headers,
            json=payload,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"{provider.upper()} HTTP {resp.status_code}: {resp.text[:300]}")
        data = resp.json()
        content = data["choices"][0]["message"]["content"] or "{}"
        return _extract_json_object(content)


async def generate_json_completion(
    prompt: str,
    schema: Type[BaseModel],
    system_instruction: str | None = None,
    temperature: float = 0.3,
) -> dict:
    """Generate structured JSON matching a Pydantic schema with automatic provider fallback."""
    providers = get_configured_providers()
    if not providers:
        raise RuntimeError(
            "Chưa cấu hình API Key nào (GEMINI_API_KEY, GROQ_API_KEY hoặc OPENAI_API_KEY) trong file .env."
        )

    errors: list[str] = []
    for provider in providers:
        try:
            if provider == "gemini":
                return await _call_gemini_json(
                    prompt=prompt,
                    schema=schema,
                    system_instruction=system_instruction,
                    temperature=temperature,
                )
            return await _call_openai_compat_json(
                provider=provider,
                prompt=prompt,
                schema=schema,
                system_instruction=system_instruction,
                temperature=temperature,
            )
        except Exception as e:
            errors.append(f"{provider}: {str(e)[:220]}")
            logger.warning(f"LLM provider '{provider}' failed in JSON generation: {e}. Trying next provider...")

    raise RuntimeError("Tất cả LLM provider đều thất bại khi tạo JSON: " + " | ".join(errors))
