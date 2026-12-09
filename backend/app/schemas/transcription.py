from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class SegmentIn(BaseModel):
    seq: int = Field(ge=0)
    text: str
    language: str | None = None
    start_ms: int = Field(ge=0)
    end_ms: int = Field(ge=0)


class SegmentRead(SegmentIn):
    model_config = ConfigDict(from_attributes=True)
    id: UUID


class TranscriptionCreate(BaseModel):
    title: str = Field(default="Untitled", max_length=200)
    provider: Literal["faster-whisper", "gemini-live"]
    duration_ms: int = Field(ge=0)
    segments: list[SegmentIn]


class TranscriptionUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    full_text: str | None = None


class TranscriptionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    full_text: str
    languages: list[str]
    duration_ms: int
    provider: str
    created_at: datetime
    updated_at: datetime
    segments: list[SegmentRead] = Field(default_factory=list)


class TranscriptionPage(BaseModel):
    items: list[TranscriptionRead]
    total: int
    page: int
    page_size: int
