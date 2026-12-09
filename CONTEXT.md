# CONTEXT.md — Real-time Multilingual Speech-to-Text (Hinglish)

> Master context for AI coding assistants. Read fully before generating code. Treat every section as a hard constraint unless the user overrides it explicitly.

---

## 1. Project Overview

**Summary:** A web app where a user speaks into their microphone and sees a live transcript appear in real time, including code-mixed speech (e.g., Hindi + English in one sentence). Finished transcripts are saved to a database and managed (create, read, update, delete) from a history dashboard.

**Target audience:** Evaluators/reviewers of an assessment task; secondary: end users who dictate notes or meetings in Hinglish.

**Core objective:** Deliver a working vertical slice: mic → live partial/final transcript → persist → dashboard CRUD. Partial completion is acceptable, so every layer must be independently runnable and demoable.

**Non-goals (MVP):** Authentication, multi-user tenancy, speaker diarization, text-to-speech, mobile apps, translation.

---

## 2. Recommended Tech Stack & Rules

### Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 18 + TypeScript + Vite | Fast setup, strong typing |
| UI | Tailwind CSS + shadcn/ui | Quick, clean dashboard |
| Server state | TanStack Query | Caching + mutations for CRUD |
| Audio capture | Web Audio API + AudioWorklet | Low-latency PCM capture |
| Backend | Python 3.11 + FastAPI + Uvicorn | Native WebSocket + async, best ML ecosystem |
| STT (primary, self-hosted, open-source) | `faster-whisper` (model: `large-v3-turbo` or `small` on CPU) | Handles Hindi/English code-switching, runs locally |
| VAD / segmentation | Silero VAD (or `faster-whisper` built-in `vad_filter`) | Detect utterance boundaries |
| STT (optional alt provider) | Gemini Live API (model name per your brief; verify availability before coding) | Native streaming, no GPU needed |
| Database | PostgreSQL 16 (SQLite acceptable for local dev) | Relational, simple |
| ORM / migrations | SQLAlchemy 2.x (async) + Alembic | Standard, explicit |
| Validation | Pydantic v2 | Contracts shared with FastAPI |
| Containers | Docker Compose (`web`, `api`, `db`) | One-command run |

### Key design decision: provider abstraction
The STT engine MUST sit behind an interface so engines are swappable (`faster-whisper` ↔ Gemini Live) without touching routes or frontend.

### Streaming strategy (Whisper is not natively streaming)
- Browser sends 16 kHz mono PCM16 frames over WebSocket (~100–250 ms each).
- Server keeps a rolling buffer. Every ~1 s it transcribes the **current open utterance** and emits a `partial` event.
- On detected silence (VAD) it transcribes the finished utterance and emits a `final` event, then clears the buffer.
- Language is **auto-detected per utterance** (`language=None`); do NOT hard-code `hi` or `en`.

### Strict Coding Rules (anti-hallucination)
1. **Do not invent APIs.** If unsure a library function/parameter exists, say so and check the official docs instead of guessing. Pin versions in `requirements.txt` / `package.json`.
2. **Only use packages listed in Section 2.** Ask before adding a new dependency.
3. **All I/O is async** on the backend (`async def`, `AsyncSession`). Never run blocking model inference on the event loop; use `run_in_executor` / a thread pool.
4. **Audio contract is fixed:** PCM signed 16-bit little-endian, 16000 Hz, mono, binary WebSocket frames. Never change without updating Section 6.
5. **WebSocket messages are JSON text for control/events, binary for audio.** Event shapes are defined in Section 6; do not add fields silently.
6. **Layering:** `routers` → `services` → `repositories` → `models`. Routers never touch the DB session directly; services never import FastAPI.
7. **No hard-coded secrets.** Read config via `pydantic-settings` from `.env`; provide `.env.example`.
8. **Type everything.** Python: full type hints, `mypy`-clean. TypeScript: `strict: true`, no `any`.
9. **Schemas ≠ models.** Pydantic schemas (API) are separate from SQLAlchemy models (DB). Never return ORM objects directly.
10. **Errors:** raise typed domain exceptions in services; map them to HTTP/WS errors in one central handler.
11. **Unicode:** store and render UTF-8 (Devanagari + Latin) everywhere; set `<html lang>` dynamically only if needed, never assume Latin-only.
12. **Mic lifecycle:** always stop `MediaStream` tracks and close `AudioContext` and WebSocket on stop/unmount.
13. **Keep functions small and single-purpose;** stubs first, implementation only when asked.
14. **Do not generate full files unprompted.** Follow the roadmap in Section 7 one step at a time.

---

## 3. Project Folder Structure

```text
speech-to-text/
├── CONTEXT.md
├── docker-compose.yml
├── .env.example
├── README.md
├── backend/
│   ├── pyproject.toml / requirements.txt
│   ├── alembic.ini
│   ├── alembic/
│   │   └── versions/
│   └── app/
│       ├── main.py                  # FastAPI app factory, CORS, router mounting
│       ├── core/
│       │   ├── config.py            # pydantic-settings
│       │   ├── db.py                # async engine + session dependency
│       │   └── errors.py            # domain exceptions + handlers
│       ├── models/                  # SQLAlchemy ORM models
│       │   ├── base.py
│       │   ├── transcription.py
│       │   └── segment.py
│       ├── schemas/                 # Pydantic request/response models
│       │   ├── transcription.py
│       │   └── stream_events.py
│       ├── repositories/
│       │   └── transcription_repo.py
│       ├── services/
│       │   ├── transcription_service.py   # CRUD business logic
│       │   ├── stream_session.py          # per-WS-connection buffer + VAD state
│       │   └── stt/
│       │       ├── base.py                # STTProvider ABC
│       │       ├── faster_whisper_provider.py
│       │       └── gemini_live_provider.py   # optional
│       ├── routers/
│       │   ├── transcriptions.py          # REST CRUD
│       │   ├── stream.py                  # WebSocket /ws/transcribe
│       │   └── health.py
│       └── tests/
│           ├── test_transcriptions_api.py
│           └── test_stream_session.py
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── main.tsx
        ├── App.tsx                        # routes: /, /history
        ├── api/
        │   ├── client.ts                  # fetch wrapper
        │   └── transcriptions.ts          # typed CRUD calls + query hooks
        ├── audio/
        │   ├── pcm-worklet.ts             # AudioWorkletProcessor (downsample → PCM16)
        │   └── useMicStream.ts            # mic permission, start/stop
        ├── hooks/
        │   └── useLiveTranscription.ts    # WS lifecycle + partial/final state
        ├── components/
        │   ├── RecorderPanel.tsx
        │   ├── LiveTranscript.tsx
        │   ├── TranscriptionTable.tsx
        │   ├── TranscriptionEditDialog.tsx
        │   └── ui/                        # shadcn components
        ├── pages/
        │   ├── RecordPage.tsx
        │   └── HistoryPage.tsx
        └── types/
            └── api.ts                     # mirrors Section 6 contracts
```

---

## 4. System Architecture Diagram

```mermaid
graph TD
    User["User (Browser + Microphone)"]

    subgraph Frontend["Frontend - React + Vite"]
        Rec["RecorderPanel + useMicStream"]
        Worklet["AudioWorklet: PCM16 16kHz mono"]
        LiveUI["LiveTranscript view"]
        Dash["History Dashboard - CRUD UI"]
    end

    subgraph Backend["Backend - FastAPI"]
        WS["WebSocket /ws/transcribe"]
        Session["StreamSession: buffer + VAD"]
        Provider["STTProvider interface"]
        REST["REST /api/transcriptions"]
        Svc["TranscriptionService"]
        Repo["TranscriptionRepository"]
    end

    FW["faster-whisper - self-hosted open source"]
    Gemini["Gemini Live API - optional external"]
    DB[("PostgreSQL")]

    User -->|speaks| Rec
    Rec --> Worklet
    Worklet -->|binary audio frames| WS
    WS --> Session
    Session --> Provider
    Provider -->|default| FW
    Provider -.->|alternative| Gemini
    FW -->|text + language| Provider
    Provider --> Session
    Session -->|partial / final JSON events| WS
    WS -->|events| LiveUI
    LiveUI --> User

    LiveUI -->|Save on stop| REST
    Dash -->|GET POST PATCH DELETE| REST
    REST --> Svc
    Svc --> Repo
    Repo --> DB
    DB --> Repo
    REST -->|JSON| Dash
    Dash --> User
```

---

## 5. User Flow / Sequence Diagram

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend (React)
    participant WS as WS /ws/transcribe
    participant SS as StreamSession
    participant STT as STTProvider (faster-whisper)
    participant API as REST API
    participant DB as PostgreSQL

    U->>FE: Click "Start Recording"
    FE->>FE: Request mic permission, start AudioWorklet
    FE->>WS: Open WebSocket
    WS-->>FE: event session.ready
    FE->>WS: JSON start {sample_rate 16000, language_hint null}

    loop While user speaks
        FE->>WS: Binary PCM16 frame
        WS->>SS: append_audio(frame)
        SS->>SS: VAD check + buffer update
        alt Every ~1s inside open utterance
            SS->>STT: transcribe(current_buffer)
            STT-->>SS: text + language
            SS-->>FE: event transcript.partial
        else Silence detected (utterance ended)
            SS->>STT: transcribe(final_utterance)
            STT-->>SS: text + language + timings
            SS-->>FE: event transcript.final
            SS->>SS: clear buffer
        end
    end

    U->>FE: Click "Stop"
    FE->>WS: JSON stop
    SS->>STT: flush remaining audio
    SS-->>FE: event transcript.final (last) + session.ended
    FE->>WS: Close
    FE->>API: POST /api/transcriptions {title, segments}
    API->>DB: INSERT transcription + segments
    DB-->>API: saved rows
    API-->>FE: 201 TranscriptionRead

    U->>FE: Open History page
    FE->>API: GET /api/transcriptions?page=1&q=
    API->>DB: SELECT
    DB-->>API: rows
    API-->>FE: Paginated list
    U->>FE: Edit / Delete a transcript
    FE->>API: PATCH or DELETE /api/transcriptions/{id}
    API->>DB: UPDATE or DELETE
    API-->>FE: 200 / 204
```

---

## 6. Core Data Models & API Contracts

### 6.1 SQL Schema (PostgreSQL)

```sql
CREATE TABLE transcriptions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title         VARCHAR(200) NOT NULL DEFAULT 'Untitled',
    full_text     TEXT         NOT NULL,
    languages     TEXT[]       NOT NULL DEFAULT '{}',   -- e.g. {'hi','en'}
    duration_ms   INTEGER      NOT NULL DEFAULT 0,
    provider      VARCHAR(50)  NOT NULL,                -- 'faster-whisper' | 'gemini-live'
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE transcription_segments (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transcription_id UUID    NOT NULL REFERENCES transcriptions(id) ON DELETE CASCADE,
    seq              INTEGER NOT NULL,                  -- order within transcript
    text             TEXT    NOT NULL,
    language         VARCHAR(10),
    start_ms         INTEGER NOT NULL,
    end_ms           INTEGER NOT NULL,
    UNIQUE (transcription_id, seq)
);

CREATE INDEX idx_transcriptions_created_at ON transcriptions (created_at DESC);
CREATE INDEX idx_transcriptions_fulltext
    ON transcriptions USING GIN (to_tsvector('simple', full_text));
```

### 6.2 Pydantic Schemas (backend/app/schemas)

```python
from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field

class SegmentIn(BaseModel):
    seq: int = Field(ge=0)
    text: str
    language: str | None = None
    start_ms: int = Field(ge=0)
    end_ms: int = Field(ge=0)

class SegmentRead(SegmentIn):
    id: UUID

class TranscriptionCreate(BaseModel):
    title: str = Field(default="Untitled", max_length=200)
    provider: Literal["faster-whisper", "gemini-live"]
    duration_ms: int = Field(ge=0)
    segments: list[SegmentIn]

class TranscriptionUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    full_text: str | None = None          # manual correction of the transcript

class TranscriptionRead(BaseModel):
    id: UUID
    title: str
    full_text: str
    languages: list[str]
    duration_ms: int
    provider: str
    created_at: datetime
    updated_at: datetime
    segments: list[SegmentRead] = []

class TranscriptionPage(BaseModel):
    items: list[TranscriptionRead]
    total: int
    page: int
    page_size: int
```

### 6.3 STT Provider Interface

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass

@dataclass
class SttResult:
    text: str
    language: str | None
    start_ms: int
    end_ms: int

class STTProvider(ABC):
    name: str

    @abstractmethod
    async def transcribe(self, pcm16: bytes, sample_rate: int = 16000,
                         language_hint: str | None = None) -> SttResult: ...

    @abstractmethod
    async def aclose(self) -> None: ...
```

### 6.4 REST Endpoints

| Method | Path | Body | Success | Notes |
|---|---|---|---|---|
| GET | `/api/health` | – | 200 `{status:"ok"}` | liveness |
| POST | `/api/transcriptions` | `TranscriptionCreate` | 201 `TranscriptionRead` | computes `full_text`, `languages` |
| GET | `/api/transcriptions?page=1&page_size=20&q=` | – | 200 `TranscriptionPage` | `q` = text search, newest first |
| GET | `/api/transcriptions/{id}` | – | 200 `TranscriptionRead` | 404 if missing |
| PATCH | `/api/transcriptions/{id}` | `TranscriptionUpdate` | 200 `TranscriptionRead` | bumps `updated_at` |
| DELETE | `/api/transcriptions/{id}` | – | 204 | cascades segments |

Error shape (all non-2xx): `{ "error": { "code": "string", "message": "string" } }`

### 6.5 WebSocket Contract — `GET /ws/transcribe`

**Client → Server**
- Text JSON: `{"type":"start","sample_rate":16000,"language_hint":null}`
- Binary: raw PCM16 LE mono frames
- Text JSON: `{"type":"stop"}`

**Server → Client (JSON text)**
```ts
type ServerEvent =
  | { type: "session.ready"; session_id: string }
  | { type: "transcript.partial"; utterance_id: number; text: string; language: string | null }
  | { type: "transcript.final";   utterance_id: number; text: string; language: string | null;
      start_ms: number; end_ms: number }
  | { type: "session.ended" }
  | { type: "error"; code: string; message: string };
```

### 6.6 Frontend Types (mirror of the above, `src/types/api.ts`)

```ts
export interface Segment { id: string; seq: number; text: string; language: string | null; start_ms: number; end_ms: number; }
export interface Transcription {
  id: string; title: string; full_text: string; languages: string[];
  duration_ms: number; provider: string; created_at: string; updated_at: string; segments: Segment[];
}
export interface TranscriptionPage { items: Transcription[]; total: number; page: number; page_size: number; }
export interface TranscriptionCreate { title?: string; provider: "faster-whisper" | "gemini-live"; duration_ms: number;
  segments: Omit<Segment, "id">[]; }
export interface TranscriptionUpdate { title?: string; full_text?: string; }
```

### 6.7 Key Function Signatures (stubs only)

```python
# services/stream_session.py
class StreamSession:
    def __init__(self, provider: STTProvider, sample_rate: int = 16000) -> None: ...
    async def append_audio(self, frame: bytes) -> list[dict]: ...   # returns events to emit
    async def flush(self) -> list[dict]: ...

# services/transcription_service.py
class TranscriptionService:
    async def create(self, data: TranscriptionCreate) -> TranscriptionRead: ...
    async def list(self, page: int, page_size: int, q: str | None) -> TranscriptionPage: ...
    async def get(self, id: UUID) -> TranscriptionRead: ...
    async def update(self, id: UUID, data: TranscriptionUpdate) -> TranscriptionRead: ...
    async def delete(self, id: UUID) -> None: ...
```

```ts
// hooks/useLiveTranscription.ts
export function useLiveTranscription(): {
  status: "idle" | "connecting" | "recording" | "stopping" | "error";
  partial: string;
  finals: { utterance_id: number; text: string; language: string | null; start_ms: number; end_ms: number }[];
  start: () => Promise<void>;
  stop: () => Promise<void>;
  reset: () => void;
};
```

---

## 7. MVP Implementation Roadmap

Build strictly in this order. Each step must run and be demoable before moving on.

- [ ] 1. **Scaffold:** repo layout, `docker-compose.yml` (api, db, web), `.env.example`, `/api/health` returning ok.
- [ ] 2. **DB layer:** SQLAlchemy models, Alembic initial migration, async session dependency.
- [ ] 3. **CRUD API:** repository → service → router for `/api/transcriptions` (POST, GET list, GET one, PATCH, DELETE) + pytest happy-path tests.
- [ ] 4. **Dashboard UI:** History page with table, pagination, search, edit dialog, delete confirm (wired to TanStack Query). Seed a few rows to verify.
- [ ] 5. **STT provider:** `STTProvider` ABC + `FasterWhisperProvider`; test with a pre-recorded Hinglish WAV file first (no browser).
- [ ] 6. **StreamSession:** buffer + VAD + partial/final emission, unit-tested with the WAV file split into frames.
- [ ] 7. **WebSocket endpoint** `/ws/transcribe` wired to `StreamSession`; test with a small Python client script.
- [ ] 8. **Browser audio capture:** AudioWorklet downsampling to PCM16 16 kHz, `useMicStream`.
- [ ] 9. **Live UI:** `useLiveTranscription` + `RecordPage` showing partial (grey/italic) and final (solid) text.
- [ ] 10. **Persist on stop:** build `TranscriptionCreate` from finals and POST; navigate to history.
- [ ] 11. **Hardening:** reconnect handling, mic-denied state, empty-transcript guard, error toasts, cleanup of media tracks.
- [ ] 12. **Optional extras:** `GeminiLiveProvider`, language badges per segment, export as `.txt`/`.srt`, README with demo GIF.

---

## 8. Clarifying Questions

1. **Output script for Hindi:** Devanagari (`नमस्ते how are you`), Romanized Hinglish (`namaste how are you`), or user-selectable? This changes prompting/post-processing.
2. **Hardware:** Is a GPU available for the self-hosted model? If CPU-only, I will default to `small`/`medium` for acceptable latency.
3. **Provider choice:** Self-hosted `faster-whisper` as default, with Gemini Live as an optional second provider, or Gemini Live only? (Please confirm the exact Gemini model name/availability to avoid hallucinated identifiers.)
4. **Auth:** Is a single anonymous user fine for the assessment, or should transcripts be scoped per login?
5. **Save behavior:** Auto-save on Stop (current plan) or show a review/edit step before saving?
6. **Stack constraint:** Is there a mandated stack (e.g., Node/Next.js or Django) from the assignment brief that overrides FastAPI + React?
7. **Deployment target:** Local Docker Compose only, or must it be hosted (affects model size and WebSocket proxy config)?
