from app.core.config import settings
from app.core.errors import ProviderError
from app.services.stt.base import STTProvider, SttResult
from app.services.stt.faster_whisper_provider import FasterWhisperProvider


def create_stt_provider() -> STTProvider:
    if settings.STT_PROVIDER == "faster-whisper":
        return FasterWhisperProvider(
            model_size=settings.WHISPER_MODEL,
            device=settings.WHISPER_DEVICE,
            compute_type=settings.WHISPER_COMPUTE_TYPE,
        )
    raise ProviderError(
        f"Unsupported or unconfigured STT provider: {settings.STT_PROVIDER}"
    )


__all__ = ["STTProvider", "SttResult", "FasterWhisperProvider", "create_stt_provider"]
