import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from faster_whisper import WhisperModel

from app.core.errors import ProviderError
from app.services.stt.base import STTProvider, SttResult

logger = logging.getLogger(__name__)


class FasterWhisperProvider(STTProvider):
    name = "faster-whisper"

    def __init__(
        self,
        model_size: str = "small",
        device: str = "cpu",
        compute_type: str = "int8",
    ) -> None:
        self._model_size = model_size
        self._device = device
        self._compute_type = compute_type
        self._model: WhisperModel | None = None
        self._executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="whisper")

    def _get_model(self) -> WhisperModel:
        if self._model is None:
            logger.info(
                "Loading faster-whisper model '%s' (%s/%s)...",
                self._model_size,
                self._device,
                self._compute_type,
            )
            self._model = WhisperModel(
                self._model_size,
                device=self._device,
                compute_type=self._compute_type,
            )
            logger.info("faster-whisper model '%s' ready.", self._model_size)
        return self._model

    async def warmup(self) -> None:
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(self._executor, self._get_model)

    def _transcribe_sync(
        self,
        pcm16: bytes,
        sample_rate: int,
        language_hint: str | None,
    ) -> SttResult:
        if not pcm16:
            return SttResult(text="", language=None, start_ms=0, end_ms=0)

        samples = np.frombuffer(pcm16, dtype=np.int16).astype(np.float32) / 32768.0
        duration_ms = int(len(samples) / sample_rate * 1000)

        model = self._get_model()
        segments, info = model.transcribe(
            samples,
            language=language_hint,
            vad_filter=False,
            beam_size=1,
            condition_on_previous_text=False,
        )
        text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
        detected_lang: str | None = getattr(info, "language", None)
        return SttResult(
            text=text,
            language=detected_lang if text else None,
            start_ms=0,
            end_ms=duration_ms,
        )

    async def transcribe(
        self,
        pcm16: bytes,
        sample_rate: int = 16000,
        language_hint: str | None = None,
    ) -> SttResult:
        loop = asyncio.get_running_loop()
        try:
            return await loop.run_in_executor(
                self._executor,
                self._transcribe_sync,
                pcm16,
                sample_rate,
                language_hint,
            )
        except Exception as exc:
            raise ProviderError(f"faster-whisper transcription failed: {exc}") from exc

    async def aclose(self) -> None:
        self._executor.shutdown(wait=False)
