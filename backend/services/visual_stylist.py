"""Muse Image visual styling service for NapkinLive."""

from typing import Optional

import httpx

from core.config import META_API_KEY, META_BASE_URL, IMAGE_MODEL


_MOCK_ICON_URL = "https://placehold.co/128x128/0a0a0a/00e5ff?text={node_type}"


async def generate_node_icon(node_type: str) -> Optional[str]:
    """Generate a minimalist isometric 3D icon for an architecture node.

    Args:
        node_type: One of gateway, service, database, cache, queue, ml_model.

    Returns:
        URL of the generated image, or a placeholder on failure/mock.
    """
    if not META_API_KEY:
        return _MOCK_ICON_URL.format(node_type=node_type)

    prompt = (
        f"Minimalist isometric 3D glowing cyan {node_type} icon on dark "
        "obsidian background, clean vector style"
    )

    payload = {
        "model": IMAGE_MODEL,
        "prompt": prompt,
        "n": 1,
        "size": "256x256",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{META_BASE_URL}/images/generations",
                headers={
                    "Authorization": f"Bearer {META_API_KEY}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
            return data.get("data", [{}])[0].get("url")
    except Exception:
        return _MOCK_ICON_URL.format(node_type=node_type)
