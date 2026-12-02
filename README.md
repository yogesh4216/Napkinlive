# 🧠 NapkinLive

> **Transform hand-drawn architecture sketches into live, interactive system simulations — powered by 6 Meta AI models.**

[![Meta AI Hackathon](https://img.shields.io/badge/Meta%20AI-Hackathon%202026-blue?style=for-the-badge&logo=meta)](https://ai.meta.com)
[![Track](https://img.shields.io/badge/Track-Indie%20Developer-purple?style=for-the-badge)](https://ai.meta.com)
[![Prize Pool](https://img.shields.io/badge/Prize%20Pool-%24400K-gold?style=for-the-badge)](https://ai.meta.com)

---

## The Problem

Engineers, CS students, and ML researchers spend **8–12 hours** manually drawing static architecture slides in PowerPoint, Excalidraw, or Mermaid before every design review, hackathon pitch, or thesis defense. Yet the moment a judge or professor asks:

> *"What happens if this shard fails under a 10× traffic spike?"*

...static slides become **useless dead pictures**.

## The Solution

**NapkinLive** replaces dead slide decks with a **bi-directional physical-to-digital simulation stage**.

1. 📄 Place a blank sheet of paper under your phone or webcam
2. 🗣️ Speak naturally as you sketch boxes with a marker
3. 🔍 **SAM 3.1** segments your physical ink strokes in real time
4. 🧠 **Muse Spark Open** compiles an interactive dark-mode node graph
5. 🎨 **Muse Image + Wonder** stylize the nodes with glassmorphic 3D icons
6. ⚡ **60 FPS packet physics** simulate real traffic, latency, and failures
7. 💻 **Muse Code** generates runnable microservice code for every component

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    PHYSICAL INPUT LAYER                         │
│  [Webcam / Phone Camera]              [Microphone Stream]      │
└──────────┬──────────────────────────────────┬──────────────────┘
           │ OpenCV Frame-Delta               │ 3s WebM Chunks
           ▼                                  ▼
┌─────────────────────┐        ┌─────────────────────────┐
│ Stage 1: SAM 3.1    │        │ Stage 2: Muse Voice     │
│ Spatial Grounding   │        │ Transcribe 1.0          │
└──────────┬──────────┘        └────────────┬────────────┘
           └──────────┬─────────────────────┘
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 3: Muse Spark Open (Baseten, reasoning_effort="xhigh")   │
│ → Compiles masks + transcript into JSON Graph Mutations         │
└──────────┬──────────────────────────────────┬──────────────────┘
           ▼                                  ▼
┌─────────────────────┐        ┌─────────────────────────┐
│ Stage 4: Muse Image │        │ Stage 5: Muse Code      │
│ + Muse Wonder       │        │ + Muse Spark 1.3        │
│ Visual Styling      │        │ Code Synthesis & Verify  │
└──────────┬──────────┘        └────────────┬────────────┘
           └──────────┬─────────────────────┘
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 6: Deterministic M/M/c Queueing Simulator                │
│ → 60 FPS React Flow Canvas + Little's Law Physics               │
└─────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Option A: Docker (Recommended)

```bash
git clone <repo-url> && cd napkinlive
cp .env.example .env        # Add your API keys (or leave defaults for mock mode)
docker-compose up --build
```

Open [http://localhost:3000](http://localhost:3000)

### Option B: Manual Setup

**Prerequisite: Tesseract OCR** (reads the labels inside your boxes; the Docker image already includes it):

```bash
brew install tesseract              # macOS
sudo apt-get install tesseract-ocr  # Debian / Ubuntu
```

If it's installed somewhere unusual, set `TESSERACT_CMD=/path/to/tesseract`.

**Backend:**
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env      # Add your API keys
uvicorn main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### 🎮 Mock Mode (No API Keys Needed)

Click the **"Cached Instant Replay"** toggle in the top navbar to use pre-recorded responses. This lets judges, voters, and reviewers experience the full 3-stage pipeline with zero configuration.

---

### ✏️ Tips for uploading your own architecture

- Draw each component as a **closed box** (rectangles or database cylinders) with a dark pen on plain paper or a whiteboard.
- Write the label **inside** the box.
- Connect boxes with **arrows**; the arrowhead marks the direction of traffic. If no arrows can be traced, connections are inferred from the layout and the reasoning trace says so.
- Container outlines (e.g. a "VPC" frame around several boxes) are ignored automatically.
- If a diagram can't be read, the app keeps your current graph and shows the reason in the bottom bar.

---

## 📁 Project Structure

```
napkinlive/
├── HACKATHON.md                      # Rubric mapping & commit audit for judges
├── README.md                         # This file
├── .env.example                      # Template for API keys
├── docker-compose.yml                # One-command local spin-up
├── backend/
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── main.py                       # FastAPI gateway + WebSocket + --mock fallback
│   ├── core/
│   │   ├── config.py                 # Env loader and model ID constants
│   │   ├── frame_delta.py            # OpenCV ink-stroke change detector
│   │   └── schemas.py                # Strict Pydantic models
│   ├── services/
│   │   ├── sam_segmenter.py          # SAM 3.1 sketch grounding
│   │   ├── voice_transcriber.py      # Muse Voice Transcribe 1.0
│   │   ├── spark_director.py         # Muse Spark Open graph compiler
│   │   ├── visual_stylist.py         # Muse Image + Muse Wonder
│   │   └── code_verifier.py          # Muse Code + deterministic gate
│   └── storage/cache/                # Offline demo presets
├── frontend/
│   ├── package.json
│   ├── Dockerfile
│   ├── tailwind.config.ts
│   └── src/
│       ├── app/
│       │   ├── layout.tsx
│       │   └── page.tsx              # Main 3-pane workspace
│       ├── components/
│       │   ├── WebcamSketchPane.tsx   # Live camera + SAM 3.1 mask overlays
│       │   ├── InteractiveCanvas.tsx  # React Flow + 60 FPS particle traffic
│       │   ├── SystemNode.tsx         # Glassmorphic custom node
│       │   ├── AmbientVoiceBar.tsx    # Voice waveform + transcript
│       │   ├── CodeInspectorModal.tsx # Generated code viewer
│       │   └── ProvenanceFooter.tsx   # Epistemic provenance badges
│       └── lib/
│           └── queuePhysics.ts       # Deterministic M/M/c queueing engine
```

## 🏆 Meta Model Usage

| Stage | Meta Model | Purpose |
|-------|-----------|---------|
| 1 | **SAM 3.1** | Segments hand-drawn shapes from webcam feed |
| 2 | **Muse Voice Transcribe 1.0** | Real-time speech-to-text |
| 3 | **Muse Spark Open** (Baseten) | Compiles masks + transcript → graph mutations |
| 4 | **Muse Wonder + Muse Image** | Restyles nodes into glassmorphic dark-mode icons |
| 5 | **Muse Spark 1.3 + Muse Code** | Generates & verifies runnable FastAPI code |
| 6 | **Muse Glimmer** | Camera zoom/focus tracking fallback |

## 🔬 Deterministic Verification

**"The AI proposes; deterministic math and code gates decide."**

- **Queueing Physics:** All latency (ρ = λ/μ), utilization, and packet drops are computed via M/M/c math at 60 FPS — never hallucinated.
- **Code Gate:** Every generated code snippet is compiled and tested in an isolated subprocess before the `[VERIFIED]` badge appears.

## 📜 License

MIT License — Built for the Meta Global AI Developer Hackathon 2026.

