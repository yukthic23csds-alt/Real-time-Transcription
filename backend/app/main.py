import asyncio
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.db import engine
from app.core.errors import register_exception_handlers
from app.models import Base
from app.routers import health, stream, transcriptions
from app.services.stt import FasterWhisperProvider, create_stt_provider


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    if settings.DATABASE_URL.startswith("sqlite"):
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    provider = create_stt_provider()
    app.state.stt_provider = provider
    if isinstance(provider, FasterWhisperProvider):
        asyncio.create_task(provider.warmup())
    try:
        yield
    finally:
        await provider.aclose()


def create_app() -> FastAPI:
    app = FastAPI(
        title="Real-time Multilingual Speech-to-Text (Hinglish)",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

    app.include_router(health.router)
    app.include_router(transcriptions.router)
    app.include_router(stream.router)

    return app


app = create_app()
