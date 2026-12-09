# Real-time Multilingual Speech-to-Text (Hinglish)

A full-stack web application for real-time multilingual (Hindi + English / Hinglish) speech-to-text transcription with live partial/final streaming, PostgreSQL/SQLite persistence, and a transcript history CRUD dashboard.

## Architecture

- **Frontend (`frontend/`)**: React 18, TypeScript (`strict: true`), Vite, Tailwind CSS, TanStack Query, Web Audio API (`AudioWorklet` downsampling to 16 kHz mono PCM16).
- **Backend (`backend/`)**: Python 3.11, FastAPI, async SQLAlchemy 2.x + Alembic, Pydantic v2, WebSocket `/ws/transcribe`, REST `/api/transcriptions`.
- **STT Engine**: `faster-whisper` (`small` on CPU by default, `language=None` for per-utterance auto-detection) behind a swappable `STTProvider` interface.
- **Database**: PostgreSQL 16 (via Docker Compose) or SQLite (`sqlite+aiosqlite`) for zero-setup local dev.

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` if you want to customize settings:
   ```bash
   cp .env.example .env
   ```
2. Start all services (`db`, `api`, `web`):
   ```bash
   docker compose up --build
   ```
3. Open [http://localhost:5173](http://localhost:5173).

## Local Development

### Backend
```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run tests and type-checking:
```bash
pytest
mypy app
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Build for production:
```bash
npm run build
```

## API Overview

- `GET /api/health` — Liveness check
- `POST /api/transcriptions` — Save a completed transcript with segments
- `GET /api/transcriptions?page=1&page_size=20&q=` — Paginated list & text search
- `GET /api/transcriptions/{id}` — Fetch single transcript
- `PATCH /api/transcriptions/{id}` — Update title or transcript text
- `DELETE /api/transcriptions/{id}` — Delete transcript (cascades segments)
- `WS /ws/transcribe` — Real-time PCM16 audio streaming (`session.ready`, `transcript.partial`, `transcript.final`, `session.ended`, `error`)
