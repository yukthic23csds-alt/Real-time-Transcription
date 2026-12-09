from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.segment import TranscriptionSegment
from app.models.transcription import Transcription


class TranscriptionRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(
        self,
        *,
        title: str,
        full_text: str,
        languages: list[str],
        duration_ms: int,
        provider: str,
        segments: list[dict[str, object]],
    ) -> Transcription:
        transcription = Transcription(
            title=title,
            full_text=full_text,
            languages=languages,
            duration_ms=duration_ms,
            provider=provider,
        )
        for seg in segments:
            transcription.segments.append(
                TranscriptionSegment(
                    seq=int(str(seg["seq"])),
                    text=str(seg["text"]),
                    language=str(seg["language"]) if seg["language"] is not None else None,
                    start_ms=int(str(seg["start_ms"])),
                    end_ms=int(str(seg["end_ms"])),
                )
            )
        self._session.add(transcription)
        await self._session.commit()
        await self._session.refresh(transcription)
        return transcription

    async def get_by_id(self, transcription_id: UUID) -> Transcription | None:
        stmt = select(Transcription).where(Transcription.id == transcription_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_paginated(
        self, *, page: int, page_size: int, q: str | None = None
    ) -> tuple[list[Transcription], int]:
        base_stmt = select(Transcription)
        count_stmt = select(func.count()).select_from(Transcription)

        if q and q.strip():
            pattern = f"%{q.strip()}%"
            filter_cond = or_(
                Transcription.full_text.ilike(pattern),
                Transcription.title.ilike(pattern),
            )
            base_stmt = base_stmt.where(filter_cond)
            count_stmt = count_stmt.where(filter_cond)

        total_result = await self._session.execute(count_stmt)
        total = int(total_result.scalar_one())

        offset = (page - 1) * page_size
        items_stmt = (
            base_stmt.order_by(Transcription.created_at.desc())
            .offset(offset)
            .limit(page_size)
        )
        items_result = await self._session.execute(items_stmt)
        items = list(items_result.scalars().all())
        return items, total

    async def update(
        self,
        transcription: Transcription,
        *,
        title: str | None = None,
        full_text: str | None = None,
    ) -> Transcription:
        if title is not None:
            transcription.title = title
        if full_text is not None:
            transcription.full_text = full_text
        transcription.updated_at = datetime.now(timezone.utc)
        await self._session.commit()
        await self._session.refresh(transcription)
        return transcription

    async def delete(self, transcription: Transcription) -> None:
        await self._session.delete(transcription)
        await self._session.commit()
