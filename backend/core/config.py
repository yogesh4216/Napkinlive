"""Environment configuration and model ID constants for NapkinLive."""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from backend/ or project root
_backend_dir = Path(__file__).resolve().parent.parent
_root_dir = _backend_dir.parent

if (_backend_dir / ".env").exists():
    load_dotenv(_backend_dir / ".env")
if (_root_dir / ".env").exists():
    load_dotenv(_root_dir / ".env")
# Fallback to backend/.env if neither exists yet
if not (_backend_dir / ".env").exists() and not (_root_dir / ".env").exists():
    load_dotenv(_backend_dir / ".env")

# ── API Keys ──────────────────────────────────────────────────────────────────
META_API_KEY: str = os.getenv("META_API_KEY", "")
BASETEN_API_KEY: str = os.getenv("BASETEN_API_KEY", "")
FIREWORKS_API_KEY: str = os.getenv("FIREWORKS_API_KEY", "")  # optional fallback

# ── Base URLs ─────────────────────────────────────────────────────────────────
META_BASE_URL: str = os.getenv("META_BASE_URL", "https://api.meta.ai/v1")
BASETEN_BASE_URL: str = os.getenv("BASETEN_BASE_URL", "https://inference.baseten.co/v1")

# ── Feature flags ─────────────────────────────────────────────────────────────
ENABLE_MOCK_FALLBACK: bool = os.getenv("ENABLE_MOCK_FALLBACK", "false").lower() == "true"

# ── Model ID constants ────────────────────────────────────────────────────────
SAM_MODEL: str = "sam-3.1"
VOICE_MODEL: str = "muse-voice-transcribe-1.0"
SPARK_OPEN_MODEL: str = "meta-models/muse-spark-open-1026"
IMAGE_MODEL: str = "muse-image-1.0"
WONDER_MODEL: str = "muse-wonder-1.0"
SPARK_CODE_MODEL: str = "muse-spark-1.3"
GLIMMER_MODEL: str = "muse-glimmer-1.0"
