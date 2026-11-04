"""Muse Voice transcription service for NapkinLive."""

import json
import logging
import httpx

from core.config import META_API_KEY, META_BASE_URL, VOICE_MODEL

logger = logging.getLogger("napkinlive")

_MOCK_SPIKE_TRANSCRIPT = (
    "Now imagine we get a 10x traffic spike on Black Friday. "
    "The user database will start to degrade and we need a Redis circuit breaker."
)

_MOCK_REDUCE_TRANSCRIPT = (
    "Reduce the traffic down to baseline 2,000 RPS and recover degraded services."
)


async def transcribe_audio(audio_bytes: bytes, current_state_str: str = "") -> str:
    """Transcribe voice audio using Muse Voice Transcribe 1.0.

    Args:
        audio_bytes: Raw bytes of the audio file (WebM).
        current_state_str: Optional current graph state JSON to provide contextual fallback.

    Returns:
        Transcript text string.
    """
    # Context-aware fallback based on whether system is already under heavy load
    fallback = _MOCK_SPIKE_TRANSCRIPT
    if current_state_str:
        try:
            st = json.loads(current_state_str)
            if st.get("incoming_rps", 2000) >= 10000:
                fallback = _MOCK_REDUCE_TRANSCRIPT
        except Exception:
            pass

    if not META_API_KEY:
        return fallback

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
            text = result.get("text", "").strip()
            if text:
                return text
            return fallback
    except Exception as exc:
        logger.warning("Muse Voice API call failed: %s; using context-aware fallback", exc)
        return fallback
