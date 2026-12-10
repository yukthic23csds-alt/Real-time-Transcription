# 🎙️ Real-time Multilingual Speech-to-Text

> Speak in Hindi, English, or a mix of both, and watch the transcript appear live. Save it, search it, edit it, and manage it from a clean history dashboard.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-async-009688?logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![Whisper](https://img.shields.io/badge/STT-faster--whisper-black)
![Database](https://img.shields.io/badge/DB-PostgreSQL%20%7C%20SQLite-4169E1?logo=postgresql&logoColor=white)

---

## 🎬 Demo

<!-- Replace with your own screenshot or GIF -->
![Live transcription demo](docs/demo.gif)

| Live transcription | History dashboard |
|---|---|
| ![Record page](docs/record.png) | ![History page](docs/history.png) |

---

## ✨ Features

- **Live transcription:** words appear while you speak (`partial`), then lock in when you pause (`final`).
- **Hinglish-ready:** the language is auto-detected per utterance, so Hindi and English can be mixed in one sentence.
- **Self-hosted and open source:** runs `faster-whisper` locally, with no API key and no audio leaving your machine.
- **Swappable engines:** the speech engine sits behind an `STTProvider` interface, so another provider (for example Gemini Live) can be added without touching routes or UI.
- **History dashboard:** full CRUD on saved transcripts, with search and pagination.
- **Flexible database:** PostgreSQL via Docker Compose, or SQLite for zero-setup local development.
- **Typed end to end:** strict TypeScript on the frontend, Pydantic v2 and full type hints on the backend.

---

## 🧱 Architecture

```mermaid
graph TD
    User["User (Browser + Microphone)"]

    subgraph Frontend["Frontend: React + Vite"]
        Rec["Recorder + AudioWorklet<br/>PCM16, 16 kHz, mono"]
        Live["Live transcript view"]
        Dash["History dashboard (CRUD)"]
    end

    subgraph Backend["Backend: FastAPI"]
        WS["WebSocket /ws/transcribe"]
        Session["StreamSession: buffer + VAD"]
        Provider["STTProvider interface"]
        REST["REST /api/transcriptions"]
        Svc["Service + Repository layer"]
    end

    FW["faster-whisper (local)"]
    DB[("PostgreSQL / SQLite")]

    User -->|speaks| Rec
    Rec -->|binary audio frames| WS
    WS --> Session --> Provider --> FW
    Session -->|partial / final events| WS
    WS --> Live
    Live -->|save on stop| REST
    Dash <-->|GET POST PATCH DELETE| REST
    REST --> Svc --> DB
```

### How the live stream works

Whisper is not natively streaming, so the backend simulates it:

1. The browser captures microphone audio, downsamples it to **16 kHz mono PCM16**, and sends it over a WebSocket in small binary frames.
2. The server keeps a rolling buffer for the current utterance. Roughly every second it re-transcribes the buffer and emits a **`transcript.partial`** event.
3. When voice-activity detection hears silence, the utterance is transcribed one last time and emitted as **`transcript.final`**, and the buffer is cleared.
4. On **Stop**, the client saves the finals as a transcript through the REST API.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript (strict), Vite, Tailwind CSS, TanStack Query |
| Audio capture | Web Audio API with `AudioWorklet` |
| Backend | Python 3.11, FastAPI, Uvicorn |
| Speech-to-text | `faster-whisper` (`small` on CPU by default, `language=None` for auto-detect) |
| Database | PostgreSQL 16 or SQLite (`sqlite+aiosqlite`) |
| ORM and migrations | SQLAlchemy 2.x (async), Alembic |
| Validation | Pydantic v2 |
| Containers | Docker Compose |

---

## 📁 Project Structure

```text
.
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── alembic/                  # migrations
│   └── app/
│       ├── main.py               # app factory, CORS, routers
│       ├── core/                 # config, db session, error handling
│       ├── models/               # SQLAlchemy models
│       ├── schemas/              # Pydantic request/response + stream events
│       ├── repositories/         # database access
│       ├── services/
│       │   ├── transcription_service.py
│       │   ├── stream_session.py # per-connection buffer + VAD state
│       │   └── stt/              # STTProvider interface + providers
│       ├── routers/              # REST + WebSocket endpoints
│       └── tests/
└── frontend/
    └── src/
        ├── api/                  # typed API client + query hooks
        ├── audio/                # AudioWorklet + mic hook
        ├── hooks/                # useLiveTranscription
        ├── components/           # recorder, live view, table, edit dialog
        ├── pages/                # Record, History
        └── types/                # API types mirroring the backend
```

---

## 🚀 Getting Started

### Option 1: Docker Compose (recommended)

```bash
cp .env.example .env        # optional: customise settings
docker compose up --build
```

Then open **http://localhost:5173**.

> The first run downloads the Whisper model, so the first transcription may take a while.

### Option 2: Run locally

**Backend**

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

To use SQLite instead of PostgreSQL, set `DATABASE_URL` to a `sqlite+aiosqlite:///...` URL in your `.env`.

**Frontend**

```bash
cd frontend
npm install
npm run dev
```

The app runs at **http://localhost:5173** and the API at **http://localhost:8000** (interactive docs at `/docs`).

### Configuration

All settings are read from environment variables through `pydantic-settings`. See [`.env.example`](.env.example) for the full list of supported variables. Never commit your real `.env`.

---

## 📡 API Reference

### REST

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Liveness check |
| `POST` | `/api/transcriptions` | Save a completed transcript with its segments |
| `GET` | `/api/transcriptions?page=1&page_size=20&q=` | Paginated list with text search, newest first |
| `GET` | `/api/transcriptions/{id}` | Fetch a single transcript |
| `PATCH` | `/api/transcriptions/{id}` | Update the title or correct the transcript text |
| `DELETE` | `/api/transcriptions/{id}` | Delete a transcript (segments cascade) |

Errors use one shape everywhere: `{ "error": { "code": "...", "message": "..." } }`.

### WebSocket: `/ws/transcribe`

**Client sends**

```jsonc
{ "type": "start", "sample_rate": 16000, "language_hint": null }   // text frame
// ...binary frames: PCM16 little-endian, 16 kHz, mono...
{ "type": "stop" }                                                  // text frame
```

**Server sends**

```jsonc
{ "type": "session.ready", "session_id": "..." }
{ "type": "transcript.partial", "utterance_id": 1, "text": "...", "language": "hi" }
{ "type": "transcript.final", "utterance_id": 1, "text": "...", "language": "en",
  "start_ms": 0, "end_ms": 2400 }
{ "type": "session.ended" }
{ "type": "error", "code": "...", "message": "..." }
```

---

## 🧪 Testing and Quality

```bash
# backend
cd backend
pytest
mypy app

# frontend
cd frontend
npm run build      # type-checks and builds
```

---

## 🩺 Troubleshooting

| Problem | Fix |
|---|---|
| Browser says the microphone is blocked | Allow mic access for the site. Browsers only grant it on `localhost` or HTTPS. |
| First transcription is slow | The Whisper model is downloading and loading. Later runs are faster. |
| Transcription lags behind speech | You are likely on CPU. Use a smaller model or run on a machine with a GPU. |
| Hindi words come out poorly | Use a larger Whisper model. Very small models are weak on Hindi. |
| Frontend cannot reach the API | Check that the backend is on port `8000` and that CORS allows the frontend origin. |

---

## ⚠️ Known Limitations

- **Simulated streaming:** Whisper is not a true streaming model, so partial results are re-transcriptions of a growing buffer and may change slightly before the final result locks in.
- **CPU latency:** the default `small` model on CPU can lag behind fast speech. A GPU or a smaller model improves responsiveness.
- **Hindi accuracy:** smaller Whisper models are weaker on Hindi and Hinglish. Larger models help, at the cost of speed.
- **Per-utterance language detection:** language is detected per utterance, so very short utterances may be misclassified.
- **Single-user:** there is no authentication yet, so all transcripts are shared in one history.

---

## 🗺️ Roadmap

- [x] Live partial and final transcription over WebSocket
- [x] Transcript history with create, read, update, delete, search, pagination
- [ ] Optional Gemini Live provider behind `STTProvider`
- [ ] Export transcripts as `.txt` or `.srt`
- [ ] Per-segment language badges in the dashboard
- [ ] Authentication and per-user history

---

## 📄 License

Add your license here (for example MIT) before publishing.
