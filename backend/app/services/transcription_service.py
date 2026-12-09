from uuid import UUID

from app.core.errors import NotFoundError, ValidationDomainError
from app.repositories.transcription_repo import TranscriptionRepository
from app.schemas.transcription import (
    TranscriptionCreate,
    TranscriptionPage,
    TranscriptionRead,
    TranscriptionUpdate,
)


class TranscriptionService:
    def __init__(self, repo: TranscriptionRepository) -> None:
        self._repo = repo

    async def create(self, data: TranscriptionCreate) -> TranscriptionRead:
        if not data.segments:
            raise ValidationDomainError(
                "Cannot save a transcription without any segments."
            )

        ordered_segments = sorted(data.segments, key=lambda s: s.seq)
        full_text = " ".join(
            seg.text.strip() for seg in ordered_segments if seg.text.strip()
        ).strip()

        seen_langs: list[str] = []
        for seg in ordered_segments:
            if seg.language and seg.language not in seen_langs:
                seen_langs.append(seg.language)

        seg_dicts: list[dict[str, object]] = [
            {
                "seq": seg.seq,
                "text": seg.text,
                "language": seg.language,
                "start_ms": seg.start_ms,
                "end_ms": seg.end_ms,
            }
            for seg in ordered_segments
        ]

        title = data.title.strip() if data.title.strip() else "Untitled"
        record = await self._repo.create(
            title=title,
            full_text=full_text,
            languages=seen_langs,
            duration_ms=data.duration_ms,
            provider=data.provider,
            segments=seg_dicts,
        )
        return TranscriptionRead.model_validate(record)

    async def list(
        self, page: int = 1, page_size: int = 20, q: str | None = None
    ) -> TranscriptionPage:
        items, total = await self._repo.list_paginated(
            page=page, page_size=page_size, q=q
        )
        return TranscriptionPage(
            items=[TranscriptionRead.model_validate(item) for item in items],
            total=total,
            page=page,
            page_size=page_size,
        )

    async def get(self, id: UUID) -> TranscriptionRead:
        record = await self._repo.get_by_id(id)
        if record is None:
            raise NotFoundError("Transcription", str(id))
        return TranscriptionRead.model_validate(record)

    async def update(
        self, id: UUID, data: TranscriptionUpdate
    ) -> TranscriptionRead:
        record = await self._repo.get_by_id(id)
        if record is None:
            raise NotFoundError("Transcription", str(id))
        updated = await self._repo.update(
            record,
            title=data.title.strip() if data.title is not None else None,
            full_text=data.full_text,
        )
        return TranscriptionRead.model_validate(updated)

    async def delete(self, id: UUID) -> None:
        record = await self._repo.get_by_id(id)
        if record is None:
            raise NotFoundError("Transcription", str(id))
        await self._repo.delete(record)
