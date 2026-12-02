"""Let pytest run from the repo root as well as from backend/ (imports are backend-relative)."""

import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
