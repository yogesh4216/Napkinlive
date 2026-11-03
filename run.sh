#!/usr/bin/env bash
# ==============================================================================
# NapkinLive — One-command native runner (starts backend & frontend)
# ==============================================================================
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "🚀 Starting NapkinLive..."

# 1. Start backend in background
echo "📦 Starting FastAPI backend on http://localhost:8000..."
cd "$DIR/backend"
if [ ! -d ".venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
else
    source .venv/bin/activate
fi

uvicorn main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

# Trap Ctrl+C to kill backend
cleanup() {
    echo ""
    echo "🛑 Shutting down NapkinLive..."
    kill "$BACKEND_PID" 2>/dev/null || true
    exit 0
}
trap cleanup SIGINT SIGTERM EXIT

# 2. Start frontend in foreground
echo "⚡ Starting Next.js frontend on http://localhost:3000..."
cd "$DIR/frontend"
if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm install
fi

npm run dev

