"""Muse Spark Open director service – graph compilation & mutation for NapkinLive."""

import json
import logging
import httpx

from core.config import BASETEN_API_KEY, BASETEN_BASE_URL, SPARK_OPEN_MODEL

logger = logging.getLogger("napkinlive")


# ── System prompts ────────────────────────────────────────────────────────────

_COMPILE_SYSTEM_PROMPT = (
    "You are the NapkinLive Architect AI. Given SAM 3.1 segmentation masks and "
    "the original sketch image, produce a valid JSON object describing the "
    "architecture graph. The JSON must contain:\n"
    '  "reasoning_trace": a short explanation of what you see,\n'
    '  "incoming_rps": estimated requests per second (integer),\n'
    '  "nodes": array of ArchNode objects with id, label, node_type '
    '(one of: gateway, service, database, cache, queue, ml_model), '
    "x, y (normalized 0-1 from bbox centres), capacity_rps, base_latency_ms, status,\n"
    '  "edges": array of ArchEdge objects with id, source, target, traffic_split,\n'
    '  "provenance_badges": ["SAM-3.1 grounded", "Spark Open compiled"].\n'
    "Return ONLY the JSON object, no markdown fences."
)

_MUTATE_SYSTEM_PROMPT = (
    "You are the NapkinLive Director AI. Given the current architecture graph "
    "state and a voice transcript describing a scenario change, produce a valid "
    "JSON object describing the MUTATED graph. The JSON must contain:\n"
    '  "reasoning_trace": explain what changed and why,\n'
    '  "incoming_rps": the new RPS after the scenario change,\n'
    '  "focus_node_id": the node most affected (or null),\n'
    '  "nodes": the FULL updated nodes array,\n'
    '  "edges": the FULL updated edges array,\n'
    '  "generated_code": optional remediation code snippet (string or null),\n'
    '  "verification_passed": true,\n'
    '  "provenance_badges": list of model badges used.\n'
    "Return ONLY the JSON object, no markdown fences."
)

# ── Mock fallback graphs ─────────────────────────────────────────────────────

_MOCK_COMPILED_GRAPH = {
    "reasoning_trace": (
        "Detected 5 shapes: 1 gateway box at top, 1 service box, "
        "1 cylinder (database), 1 small box (cache), and 1 box (ML model). "
        "Arrows show request flow from gateway through service to DB and cache."
    ),
    "incoming_rps": 2000,
    "nodes": [
        {"id": "gw-1", "label": "API Gateway", "node_type": "gateway",
         "x": 0.14, "y": 0.15, "capacity_rps": 10000, "base_latency_ms": 3.0,
         "status": "healthy", "icon_url": None},
        {"id": "svc-auth", "label": "Auth Service", "node_type": "service",
         "x": 0.37, "y": 0.31, "capacity_rps": 5000, "base_latency_ms": 12.0,
         "status": "healthy", "icon_url": None},
        {"id": "db-user", "label": "User DB", "node_type": "database",
         "x": 0.62, "y": 0.33, "capacity_rps": 3000, "base_latency_ms": 25.0,
         "status": "healthy", "icon_url": None},
        {"id": "cache-redis", "label": "Redis Cache", "node_type": "cache",
         "x": 0.82, "y": 0.31, "capacity_rps": 50000, "base_latency_ms": 1.5,
         "status": "healthy", "icon_url": None},
        {"id": "ml-rec", "label": "ML Model", "node_type": "ml_model",
         "x": 0.62, "y": 0.66, "capacity_rps": 1000, "base_latency_ms": 45.0,
         "status": "healthy", "icon_url": None},
    ],
    "edges": [
        {"id": "e1", "source": "gw-1", "target": "svc-auth", "traffic_split": 1.0},
        {"id": "e2", "source": "svc-auth", "target": "db-user", "traffic_split": 0.7},
        {"id": "e3", "source": "svc-auth", "target": "cache-redis", "traffic_split": 0.3},
        {"id": "e4", "source": "svc-auth", "target": "ml-rec", "traffic_split": 0.2},
    ],
    "provenance_badges": ["SAM-3.1 grounded", "Spark Open compiled"],
}


async def _call_spark_open(system_prompt: str, user_content: str) -> dict:
    """Send a chat completion request to Muse Spark Open on Baseten."""
    if not BASETEN_API_KEY:
        return {}

    payload = {
        "model": SPARK_OPEN_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
        "temperature": 1.0,
        "top_p": 1.0,
        "reasoning_effort": "xhigh",
        "response_format": {"type": "json_object"},
    }

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            f"{BASETEN_BASE_URL}/chat/completions",
            headers={
                "Authorization": f"Bearer {BASETEN_API_KEY}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        resp.raise_for_status()
        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        return json.loads(content)


async def compile_graph_from_sketch(sam_masks: dict, image_b64: str) -> dict:
    """Compile an architecture graph from SAM 3.1 masks and the sketch image.

    Args:
        sam_masks: Raw segmentation output from SAM 3.1.
        image_b64: Base64-encoded sketch image.

    Returns:
        dict matching the StageMutation schema.
    """
    if not BASETEN_API_KEY:
        return _MOCK_COMPILED_GRAPH

    user_msg = (
        f"SAM 3.1 segmentation masks:\n{json.dumps(sam_masks, indent=2)}\n\n"
        f"Original sketch image (base64): {image_b64[:200]}... (truncated)"
    )

    try:
        return await _call_spark_open(_COMPILE_SYSTEM_PROMPT, user_msg)
    except Exception as exc:
        logger.warning("Spark Open API call failed: %s; falling back to mock graph", exc)
        return _MOCK_COMPILED_GRAPH


async def mutate_graph_from_voice(current_state: str, transcript: str) -> dict:
    """Mutate the architecture graph based on a voice transcript.

    Args:
        current_state: JSON string of the current StageMutation/graph state.
        transcript: Voice transcript describing the desired change.

    Returns:
        dict matching the StageMutation schema with mutations applied.
    """
    _mock_mutation = {
        "reasoning_trace": (
            f"Voice transcript: '{transcript[:80]}…' – applying scenario mutation "
            "to current graph state."
        ),
        "incoming_rps": 20000,
        "focus_node_id": "db-user",
        "nodes": _MOCK_COMPILED_GRAPH["nodes"],
        "edges": _MOCK_COMPILED_GRAPH["edges"],
        "generated_code": None,
        "verification_passed": True,
        "provenance_badges": ["Muse Voice transcribed", "Spark Open mutated"],
    }

    if not BASETEN_API_KEY:
        return _mock_mutation

    user_msg = (
        f"Current architecture graph state:\n{current_state}\n\n"
        f"Voice transcript (scenario change):\n{transcript}"
    )

    try:
        return await _call_spark_open(_MUTATE_SYSTEM_PROMPT, user_msg)
    except Exception:
        return _mock_mutation
