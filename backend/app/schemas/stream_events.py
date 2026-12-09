from typing import Literal
from pydantic import BaseModel


class StartMessage(BaseModel):
    type: Literal["start"]
    sample_rate: int = 16000
    language_hint: str | None = None


class StopMessage(BaseModel):
    type: Literal["stop"]


class SessionReadyEvent(BaseModel):
    type: Literal["session.ready"] = "session.ready"
    session_id: str


class TranscriptPartialEvent(BaseModel):
    type: Literal["transcript.partial"] = "transcript.partial"
    utterance_id: int
    text: str
    language: str | None


class TranscriptFinalEvent(BaseModel):
    type: Literal["transcript.final"] = "transcript.final"
    utterance_id: int
    text: str
    language: str | None
    start_ms: int
    end_ms: int


class SessionEndedEvent(BaseModel):
    type: Literal["session.ended"] = "session.ended"


class ErrorEvent(BaseModel):
    type: Literal["error"] = "error"
    code: str
    message: str
