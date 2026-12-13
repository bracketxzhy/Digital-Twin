import asyncio
import json
from collections.abc import AsyncIterator
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException

from backend.app.config import Settings

PROVIDER_TIMEOUT = 62
STREAM_FALLBACK_STATUSES = {400, 405, 415, 422, 501}


def provider_request(settings: Settings, messages: list[dict[str, str]], stream: bool) -> tuple[str, dict, dict]:
    if settings.ai_provider.strip().lower() not in {"chatgpt", "openai", "openai-compatible"}:
        raise HTTPException(503, "AI provider is not configured or supported")
    base = settings.ai_base_url.strip().rstrip("/")
    try:
        parsed = urlsplit(base)
        valid = parsed.scheme == "https" and parsed.hostname and not any(
            (parsed.username, parsed.password, parsed.query, parsed.fragment)
        )
        _ = parsed.port
    except ValueError:
        valid = False
    key = settings.ai_api_key.get_secret_value().strip()
    if not valid or not settings.ai_model.strip() or not key:
        raise HTTPException(503, "AI configuration is incomplete or invalid")
    if parsed.path.rstrip("/").endswith("/chat/completions"):
        url = base
    else:
        url = base + ("/chat/completions" if parsed.path.rstrip("/").endswith("/v1") else "/v1/chat/completions")
    return url, {"Authorization": f"Bearer {key}"}, {
        "model": settings.ai_model, "messages": messages, "stream": stream
    }


def parse_completion(response: httpx.Response, default_model: str) -> tuple[str, str]:
    if not response.is_success:
        raise HTTPException(502, "AI provider returned an error")
    try:
        data = response.json()
        content = data["choices"][0]["message"]["content"]
        model = data.get("model")
        if not isinstance(content, str) or not content.strip():
            raise ValueError
        return content, model if isinstance(model, str) else default_model
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        raise HTTPException(502, "AI provider returned an invalid response") from None


async def complete(client: httpx.AsyncClient, settings: Settings, messages: list[dict[str, str]]) -> tuple[str, str]:
    url, headers, payload = provider_request(settings, messages, False)
    try:
        async with asyncio.timeout(PROVIDER_TIMEOUT):
            response = await client.post(url, headers=headers, json=payload)
        return parse_completion(response, settings.ai_model)
    except (TimeoutError, httpx.TimeoutException):
        raise HTTPException(504, "AI provider timed out") from None
    except (httpx.RequestError, UnicodeError):
        raise HTTPException(502, "Unable to connect to AI provider") from None


async def stream_completion(settings: Settings, messages: list[dict[str, str]]) -> AsyncIterator[bool | str]:
    url, headers, payload = provider_request(settings, messages, True)
    try:
        async with httpx.AsyncClient(timeout=45.0, follow_redirects=False) as client:
            async with asyncio.timeout(PROVIDER_TIMEOUT):
                async with client.stream("POST", url, headers=headers, json=payload) as response:
                    if response.is_success:
                        media_type = response.headers.get("content-type", "").lower()
                        if "application/json" in media_type:
                            await response.aread()
                            text, _ = parse_completion(response, settings.ai_model)
                            yield False
                            yield text
                            return
                        yield True
                        finished = produced = False
                        async for line in response.aiter_lines():
                            if not line.startswith("data:"):
                                continue
                            data = line[5:].strip()
                            if data == "[DONE]":
                                finished = True
                                break
                            if not data:
                                continue
                            frame = json.loads(data)
                            if frame.get("error"):
                                raise HTTPException(502, "AI provider returned a streaming error")
                            for choice in frame.get("choices") or []:
                                finished |= bool(choice.get("finish_reason"))
                                text = (choice.get("delta") or {}).get("content")
                                if isinstance(text, str) and text:
                                    produced = True
                                    yield text
                        if not produced or not finished:
                            raise HTTPException(502, "AI provider stream ended without a complete reply")
                        return
                    if response.status_code not in STREAM_FALLBACK_STATUSES:
                        raise HTTPException(502, "AI provider returned an error")
                yield False
                text, _ = await complete(client, settings, messages)
                yield text
    except (TimeoutError, httpx.TimeoutException):
        raise HTTPException(504, "AI provider timed out") from None
    except (httpx.RequestError, UnicodeError):
        raise HTTPException(502, "Unable to connect to AI provider") from None
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(502, "AI provider returned an invalid stream") from None
