"""Muse Voice transcription service for NapkinLive."""

import httpx

from core.config import META_API_KEY, META_BASE_URL, VOICE_MODEL


_MOCK_TRANSCRIPT = (
    "Now imagine we get a 10x traffic spike on Black Friday. "
    "The user database will start to degrade and we need a Redis circuit breaker."
)


async def transcribe_audio(audio_bytes: bytes) -> str:
    """Transcribe voice audio using Muse Voice Transcribe 1.0.

    Args:
        audio_bytes: Raw bytes of the audio file (WebM).

    Returns:
        Transcript text string.
    """
    if not META_API_KEY:
        return _MOCK_TRANSCRIPT

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{META_BASE_URL}/audio/transcriptions",
                headers={"Authorization": f"Bearer {META_API_KEY}"},
                files={"file": ("voice.webm", audio_bytes, "audio/webm")},
                data={"model": VOICE_MODEL},
            )
            resp.raise_for_status()
            result = resp.json()
            return result.get("text", "")
    except Exception:
        return _MOCK_TRANSCRIPT
