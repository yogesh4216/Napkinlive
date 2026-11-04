"""SAM 3.1 sketch segmentation service for NapkinLive."""

import base64
import json
import logging
import httpx

from core.config import META_API_KEY, META_BASE_URL, SAM_MODEL

logger = logging.getLogger("napkinlive")


# ── Mock fallback data ────────────────────────────────────────────────────────
_MOCK_SEGMENTATION = {
    "model": SAM_MODEL,
    "masks": [
        {
            "label": "box",
            "confidence": 0.95,
            "bbox": {"x": 0.05, "y": 0.08, "w": 0.18, "h": 0.14},
            "mask_rle": "mock-rle-gateway",
        },
        {
            "label": "box",
            "confidence": 0.91,
            "bbox": {"x": 0.30, "y": 0.25, "w": 0.15, "h": 0.12},
            "mask_rle": "mock-rle-auth-svc",
        },
        {
            "label": "cylinder",
            "confidence": 0.89,
            "bbox": {"x": 0.55, "y": 0.25, "w": 0.14, "h": 0.16},
            "mask_rle": "mock-rle-user-db",
        },
        {
            "label": "box",
            "confidence": 0.87,
            "bbox": {"x": 0.75, "y": 0.25, "w": 0.14, "h": 0.12},
            "mask_rle": "mock-rle-redis-cache",
        },
        {
            "label": "box",
            "confidence": 0.84,
            "bbox": {"x": 0.55, "y": 0.60, "w": 0.15, "h": 0.12},
            "mask_rle": "mock-rle-ml-model",
        },
        {
            "label": "arrow",
            "confidence": 0.92,
            "bbox": {"x": 0.20, "y": 0.12, "w": 0.10, "h": 0.15},
            "mask_rle": "mock-rle-arrow-1",
        },
        {
            "label": "arrow",
            "confidence": 0.88,
            "bbox": {"x": 0.44, "y": 0.28, "w": 0.10, "h": 0.04},
            "mask_rle": "mock-rle-arrow-2",
        },
    ],
}


async def segment_sketch(image_bytes: bytes) -> dict:
    """Call SAM 3.1 to segment hand-drawn boxes, cylinders, and arrows.

    Args:
        image_bytes: Raw bytes of the sketch image (JPEG/PNG).

    Returns:
        dict with masks, bboxes, and confidence scores.
    """
    if not META_API_KEY:
        return _MOCK_SEGMENTATION

    image_b64 = base64.b64encode(image_bytes).decode()

    payload = {
        "model": SAM_MODEL,
        "input": [
            {
                "type": "input_text",
                "text": "Segment all hand-drawn boxes, cylinders, and arrows.",
            },
            {
                "type": "input_image",
                "image_url": f"data:image/png;base64,{image_b64}",
            },
        ],
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{META_BASE_URL}/responses",
                headers={
                    "Authorization": f"Bearer {META_API_KEY}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.warning("SAM 3.1 API call failed: %s; falling back to mock segmentation", exc)
        return _MOCK_SEGMENTATION
