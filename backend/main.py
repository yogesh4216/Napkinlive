"""NapkinLive Multimodal Engine – FastAPI gateway, REST endpoints & WebSocket.

Orchestrates 6 Meta AI models for real-time sketch-to-simulation:
  Stage 1  SAM 3.1 sketch grounding
  Stage 2  Muse Voice transcription
  Stage 3  Spark Open graph compilation / mutation
  Stage 4  Muse Image icon styling
  Stage 5  Spark Code verification

Run with:
    uvicorn main:app --reload          # live API mode
    uvicorn main:app --reload --mock   # (set ENABLE_MOCK_FALLBACK=true)
"""

from __future__ import annotations

import base64
import json
import logging
import pathlib

from fastapi import FastAPI, File, Form, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from core.config import META_API_KEY, ENABLE_MOCK_FALLBACK
from core.frame_delta import has_significant_sketch_change
from services.sam_segmenter import segment_sketch
from services.voice_transcriber import transcribe_audio
from services.spark_director import compile_graph_from_sketch, mutate_graph_from_voice
from services.visual_stylist import generate_node_icon
from services.code_verifier import verify_generated_code

# ── Logging ───────────────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("napkinlive")

# ── Preset cache directory ────────────────────────────────────────────────────
CACHE_DIR = pathlib.Path(__file__).parent / "storage" / "cache"

# ── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="NapkinLive Multimodal Engine",
    description=(
        "Real-time sketch-to-simulation backend powering NapkinLive – "
        "orchestrates SAM 3.1, Muse Voice, Spark Open, Muse Image, "
        "and Spark Code for the Meta Global AI Developer Hackathon."
    ),
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _load_preset(name: str) -> dict:
    """Load a preset JSON file from storage/cache/."""
    path = CACHE_DIR / f"{name}.json"
    if not path.exists():
        return {"error": f"Preset '{name}' not found"}
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _use_mock(explicit_mock: bool = False) -> bool:
    """Determine whether to use mock data instead of live APIs."""
    return explicit_mock or ENABLE_MOCK_FALLBACK or not META_API_KEY


# ══════════════════════════════════════════════════════════════════════════════
#  REST Endpoints
# ══════════════════════════════════════════════════════════════════════════════


@app.get("/")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok", "project": "NapkinLive"}


@app.get("/api/presets/{preset_name}")
async def get_preset(preset_name: str):
    """Return a cached preset JSON file by name."""
    return _load_preset(preset_name)


@app.post("/api/ground-sketch")
async def ground_sketch(
    image: UploadFile = File(...),
    mock: bool = Form(False),
):
    """Stage 1 + 3 + 4 pipeline: SAM segmentation → Spark graph → Muse icons.

    Accepts a sketch image upload and returns the compiled architecture graph.
    """
    if _use_mock(mock):
        logger.info("ground-sketch: returning preset_initial_sketch (mock mode)")
        return _load_preset("preset_initial_sketch")

    # Stage 1 – SAM 3.1 segmentation
    image_bytes = await image.read()
    logger.info("ground-sketch: running SAM 3.1 segmentation (%d bytes)", len(image_bytes))
    sam_masks = await segment_sketch(image_bytes)

    # Stage 3 – Spark Open graph compilation
    image_b64 = base64.b64encode(image_bytes).decode()
    logger.info("ground-sketch: compiling graph via Spark Open")
    graph = await compile_graph_from_sketch(sam_masks, image_b64)

    # Stage 4 – Muse Image icon generation for each node
    nodes = graph.get("nodes", [])
    for node in nodes:
        if not node.get("icon_url"):
            icon_url = await generate_node_icon(node.get("node_type", "service"))
            node["icon_url"] = icon_url

    # Assemble response
    graph["sam_masks"] = sam_masks
    if "provenance_badges" not in graph:
        graph["provenance_badges"] = []
    graph["provenance_badges"] = list(
        set(graph["provenance_badges"])
        | {"SAM-3.1-SEGMENTED", "MUSE-SPARK-OPEN-1026-COMPILED", "MUSE-IMAGE-1.0-STYLIZED"}
    )

    logger.info("ground-sketch: pipeline complete – %d nodes", len(nodes))
    return graph


@app.post("/api/voice-director")
async def voice_director(
    audio: UploadFile = File(...),
    current_state: str = Form("{}"),
    mock_step: str = Form(""),
):
    """Stage 2 + 3 + 5 pipeline: Voice transcription → Spark mutation → Code verify.

    Accepts audio upload + current graph state, returns the mutated graph.
    """
    # ── Mock shortcuts ────────────────────────────────────────────────────
    if mock_step == "spike":
        logger.info("voice-director: returning preset_spike_mutation (mock)")
        return _load_preset("preset_spike_mutation")
    if mock_step == "remediate":
        logger.info("voice-director: returning preset_redis_remediation (mock)")
        return _load_preset("preset_redis_remediation")

    if _use_mock():
        logger.info("voice-director: returning preset_spike_mutation (global mock)")
        return _load_preset("preset_spike_mutation")

    # Stage 2 – Muse Voice transcription
    audio_bytes = await audio.read()
    logger.info("voice-director: transcribing audio (%d bytes)", len(audio_bytes))
    transcript = await transcribe_audio(audio_bytes)
    logger.info("voice-director: transcript = '%s'", transcript[:120])

    # Stage 3 – Spark Open graph mutation
    logger.info("voice-director: mutating graph via Spark Open")
    mutation = await mutate_graph_from_voice(current_state, transcript)

    # Stage 5 – Code verification (if code was generated)
    code = mutation.get("generated_code")
    verification_passed = True
    if code:
        logger.info("voice-director: verifying generated code")
        verification_passed = await verify_generated_code(code)

    # Assemble response
    mutation["transcript"] = transcript
    mutation["verification_passed"] = verification_passed
    if "provenance_badges" not in mutation:
        mutation["provenance_badges"] = []
    mutation["provenance_badges"] = list(
        set(mutation["provenance_badges"])
        | {
            "MUSE-VOICE-TRANSCRIBE-1.0",
            "MUSE-SPARK-OPEN-1026-DIRECTOR",
            "DETERMINISTIC-CODE-GATE-VERIFIED" if verification_passed else "CODE-GATE-RETRY"
        }
    )

    logger.info("voice-director: pipeline complete")
    return mutation


# ══════════════════════════════════════════════════════════════════════════════
#  WebSocket – Real-time live session
# ══════════════════════════════════════════════════════════════════════════════


@app.websocket("/ws/live-session")
async def live_session(websocket: WebSocket):
    """Real-time session accepting sketch frames and voice chunks.

    Expects JSON messages:
        {"type": "sketch_frame", "data": "<base64 image>"}
        {"type": "voice_chunk",  "data": "<base64 audio>"}

    Sends back JSON results over the same WebSocket.
    """
    await websocket.accept()
    logger.info("ws: live session connected")

    # Session state
    prev_frame_bytes: bytes | None = None
    current_graph_state: str = "{}"

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json({"error": "Invalid JSON"})
                continue

            msg_type = msg.get("type")
            data_b64 = msg.get("data", "")

            # ── Sketch frame ──────────────────────────────────────────────
            if msg_type == "sketch_frame":
                try:
                    frame_bytes = base64.b64decode(data_b64)
                except Exception:
                    await websocket.send_json({"error": "Invalid base64 image"})
                    continue

                # Frame delta check
                if prev_frame_bytes is not None:
                    if not has_significant_sketch_change(prev_frame_bytes, frame_bytes):
                        await websocket.send_json({
                            "type": "sketch_ack",
                            "changed": False,
                        })
                        continue

                prev_frame_bytes = frame_bytes

                # Run ground-sketch pipeline
                if _use_mock():
                    result = _load_preset("preset_initial_sketch")
                else:
                    sam_masks = await segment_sketch(frame_bytes)
                    image_b64 = base64.b64encode(frame_bytes).decode()
                    result = await compile_graph_from_sketch(sam_masks, image_b64)
                    for node in result.get("nodes", []):
                        if not node.get("icon_url"):
                            node["icon_url"] = await generate_node_icon(
                                node.get("node_type", "service")
                            )
                    result["sam_masks"] = sam_masks

                current_graph_state = json.dumps(result)
                await websocket.send_json({
                    "type": "sketch_result",
                    "changed": True,
                    "graph": result,
                })

            # ── Voice chunk ───────────────────────────────────────────────
            elif msg_type == "voice_chunk":
                try:
                    audio_bytes = base64.b64decode(data_b64)
                except Exception:
                    await websocket.send_json({"error": "Invalid base64 audio"})
                    continue

                if _use_mock():
                    result = _load_preset("preset_spike_mutation")
                else:
                    transcript = await transcribe_audio(audio_bytes)
                    result = await mutate_graph_from_voice(
                        current_graph_state, transcript
                    )
                    code = result.get("generated_code")
                    if code:
                        result["verification_passed"] = await verify_generated_code(code)
                    result["transcript"] = transcript

                current_graph_state = json.dumps(result)
                await websocket.send_json({
                    "type": "voice_result",
                    "mutation": result,
                })

            else:
                await websocket.send_json({"error": f"Unknown type: {msg_type}"})

    except WebSocketDisconnect:
        logger.info("ws: live session disconnected")
    except Exception as exc:
        logger.exception("ws: unexpected error: %s", exc)
        try:
            await websocket.close(code=1011, reason=str(exc)[:120])
        except Exception:
            pass
