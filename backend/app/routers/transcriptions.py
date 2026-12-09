from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db_session
from app.repositories.transcription_repo import TranscriptionRepository
from app.schemas.transcription import (
    TranscriptionCreate,
    TranscriptionPage,
    TranscriptionRead,
    TranscriptionUpdate,
)
from app.services.transcription_service import TranscriptionService

router = APIRouter(prefix="/api/transcriptions", tags=["transcriptions"])


def get_transcription_service(
    session: AsyncSession = Depends(get_db_session),
) -> TranscriptionService:
    return TranscriptionService(TranscriptionRepository(session))


@router.post(
    "",
    response_model=TranscriptionRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_transcription(
    payload: TranscriptionCreate,
    service: TranscriptionService = Depends(get_transcription_service),
) -> TranscriptionRead:
    return await service.create(payload)


@router.get("", response_model=TranscriptionPage)
async def list_transcriptions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    q: str | None = Query(default=None),
    service: TranscriptionService = Depends(get_transcription_service),
) -> TranscriptionPage:
    return await service.list(page=page, page_size=page_size, q=q)


@router.get("/{transcription_id}", response_model=TranscriptionRead)
async def get_transcription(
    transcription_id: UUID,
    service: TranscriptionService = Depends(get_transcription_service),
) -> TranscriptionRead:
    return await service.get(transcription_id)


@router.patch("/{transcription_id}", response_model=TranscriptionRead)
async def update_transcription(
    transcription_id: UUID,
    payload: TranscriptionUpdate,
    service: TranscriptionService = Depends(get_transcription_service),
) -> TranscriptionRead:
    return await service.update(transcription_id, payload)


@router.delete(
    "/{transcription_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
async def delete_transcription(
    transcription_id: UUID,
    service: TranscriptionService = Depends(get_transcription_service),
) -> Response:
    await service.delete(transcription_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
