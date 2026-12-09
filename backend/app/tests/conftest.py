from collections.abc import AsyncGenerator
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.db import get_db_session
from app.main import create_app
from app.models import Base
from app.services.stt.base import STTProvider, SttResult


class FakeSTTProvider(STTProvider):
    name = "faster-whisper"

    def __init__(self, responses: list[SttResult] | None = None) -> None:
        self.responses = list(responses or [])
        self.calls: list[bytes] = []

    async def transcribe(
        self,
        pcm16: bytes,
        sample_rate: int = 16000,
        language_hint: str | None = None,
    ) -> SttResult:
        self.calls.append(pcm16)
        if self.responses:
            return self.responses.pop(0)
        return SttResult(
            text="नमस्ते team, let's start",
            language="hi",
            start_ms=0,
            end_ms=int(len(pcm16) / (sample_rate * 2) * 1000),
        )

    async def aclose(self) -> None:
        pass


@pytest.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        bind=engine, class_=AsyncSession, expire_on_commit=False
    )
    async with session_factory() as session:
        yield session

    await engine.dispose()


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    app = create_app()
    app.state.stt_provider = FakeSTTProvider()

    async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
        yield db_session

    app.dependency_overrides[get_db_session] = override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
