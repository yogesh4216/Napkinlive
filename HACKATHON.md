# NapkinLive — Meta Global AI Developer Hackathon Submission Audit

**Track:** Indie Developer Track  
**Problem Statement:** Build for Your World  
**Built Exclusively During Hackathon Window:** Oct 26, 2026 – Nov 4, 2026

---

## 1. How NapkinLive Uses Meta AI Tooling (25% Rubric Weight)

| Meta Model / Tool | Code Location | What It Does in NapkinLive |
| :--- | :--- | :--- |
| **SAM 3.1 (`sam-3.1`)** | `backend/main.py` (`/api/ground-sketch`) | Segments hand-drawn boxes, cylinders, and arrows from a live webcam feed of physical paper (`frame_delta.py` triggers on new ink strokes). |
| **Muse Voice Transcribe (`muse-voice-transcribe-1.0`)** | `backend/main.py` (`/api/voice-director`) | Streams continuous presenter speech and audience Q&A to drive the presentation hands-free. |
| **Muse Spark Open (`meta-models/muse-spark-open-1026`)** | `backend/main.py` (`call_muse_spark_open`) | Runs on Baseten with `reasoning_effort="xhigh"` to compile `SAM 3.1` masks and spoken transcripts into deterministic graph mutations. |
| **Muse Image (`muse-image-1.0`) & Muse Wonder (`muse-wonder-1.0`)** | `backend/main.py` (`/api/ground-sketch`) | Generates custom dark-mode isometric 3D icons constrained within the segmented node geometry. |
| **Muse Spark 1.3 & Muse Code** | `backend/main.py` (`/api/voice-director`) | Synthesizes runnable FastAPI/PyTorch microservice code for newly drawn remediation nodes and verifies compilation via a deterministic Python gate. |

## 2. Deterministic Verification Architecture (20% Technical Depth Weight)

**"The model proposes; deterministic code decides."**

* **Queueing Physics Engine (`frontend/src/lib/queuePhysics.ts`):** Latency, utilization (ρ = λ / μ), and packet drops are calculated deterministically at 60 FPS using M/M/c queueing math — never hallucinated by an LLM.
* **Executable Code Gate (`backend/main.py`):** Every microservice patch generated during live Q&A is syntax- and unit-verified in an isolated subprocess before the `[DETERMINISTIC-CODE-GATE-VERIFIED]` badge turns green.

## 3. Bonus Prize Eligibility Checklist

- [x] **Best Build on Meta Open Weight Models ($10,000):** Powered by `meta-models/muse-spark-open-1026` on Baseten.
- [x] **Best Agentic Use-Case ($5,000):** Autonomous voice-triggered fault injection, architectural node insertion, and verified code synthesis.
- [x] **Best Creative Build ($5,000):** Live sketch-to-isometric dark-mode visual restyling using `Muse Image 1.0` + `Muse Wonder 1.0`.
- [x] **Most Viral Project ($20,000) & Community Vote ($10,000):** Includes 1-click `--mock` replay presets for instant browser testing by community voters.

## 4. Commit History & Build Verification

All code was authored within the hackathon window. Run the following to verify:

```bash
git log --oneline --after="2026-10-26" --before="2026-11-05"
```

## 5. One-Command Reproducibility

```bash
# Clone and run (mock mode — no API keys needed)
git clone <repo-url> && cd napkinlive
cp .env.example .env
docker-compose up --build
# Open http://localhost:3000 → Click "Cached Instant Replay" toggle
```

