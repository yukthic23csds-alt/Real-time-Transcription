import logging

import numpy as np

from app.services.stt.base import STTProvider

logger = logging.getLogger("uvicorn.error")


class StreamSession:
    """Manages rolling PCM16 buffer, energy VAD, and partial/final event emission."""

    def __init__(
        self,
        provider: STTProvider,
        sample_rate: int = 16000,
        language_hint: str | None = None,
        silence_threshold_ms: int = 700,
        partial_interval_ms: int = 1000,
        max_utterance_ms: int = 20000,
        rms_threshold: float = 0.003,
    ) -> None:
        self._provider = provider
        self._sample_rate = sample_rate
        self._language_hint = language_hint
        self._silence_threshold_ms = silence_threshold_ms
        self._partial_interval_ms = partial_interval_ms
        self._max_utterance_ms = max_utterance_ms
        self._rms_threshold = rms_threshold

        self._buffer = bytearray()
        self._total_ms = 0
        self._utterance_id = 1
        self._in_speech = False
        self._utterance_start_ms: int | None = None
        self._silence_ms = 0
        self._ms_since_last_partial = 0
        self._min_partial_bytes = int(sample_rate * 2 * 0.3)  # 300ms minimum audio

    def _frame_duration_ms(self, frame: bytes) -> int:
        num_samples = len(frame) // 2
        return int(num_samples * 1000 / self._sample_rate)

    def _is_speech(self, frame: bytes) -> bool:
        if len(frame) < 2:
            return False
        usable_len = len(frame) - (len(frame) % 2)
        samples = np.frombuffer(frame[:usable_len], dtype=np.int16).astype(np.float32)
        rms = float(np.sqrt(np.mean((samples / 32768.0) ** 2)))
        return rms >= self._rms_threshold

    async def append_audio(self, frame: bytes) -> list[dict[str, object]]:
        if not frame:
            return []

        frame_ms = self._frame_duration_ms(frame)
        prev_total_ms = self._total_ms
        self._total_ms += frame_ms
        events: list[dict[str, object]] = []

        is_speech = self._is_speech(frame)

        if is_speech:
            if not self._in_speech:
                self._in_speech = True
                self._utterance_start_ms = prev_total_ms
                self._silence_ms = 0
                self._ms_since_last_partial = 0
            self._buffer.extend(frame)
            self._silence_ms = 0
            self._ms_since_last_partial += frame_ms
        elif self._in_speech:
            self._buffer.extend(frame)
            self._silence_ms += frame_ms
            self._ms_since_last_partial += frame_ms

        if not self._in_speech:
            return events

        utterance_start = self._utterance_start_ms or 0
        utterance_duration_ms = self._total_ms - utterance_start

        if (
            self._silence_ms >= self._silence_threshold_ms
            or utterance_duration_ms >= self._max_utterance_ms
        ):
            final_event = await self._emit_final()
            if final_event is not None:
                events.append(final_event)
        elif (
            self._ms_since_last_partial >= self._partial_interval_ms
            and len(self._buffer) >= self._min_partial_bytes
        ):
            result = await self._provider.transcribe(
                bytes(self._buffer),
                sample_rate=self._sample_rate,
                language_hint=self._language_hint,
            )
            self._ms_since_last_partial = 0
            logger.info(
                "Partial utterance=%d lang=%s text=%r",
                self._utterance_id,
                result.language,
                result.text,
            )
            if result.text.strip():
                events.append(
                    {
                        "type": "transcript.partial",
                        "utterance_id": self._utterance_id,
                        "text": result.text.strip(),
                        "language": result.language,
                    }
                )

        return events

    async def flush(self) -> list[dict[str, object]]:
        events: list[dict[str, object]] = []
        if self._in_speech and len(self._buffer) > 0:
            final_event = await self._emit_final()
            if final_event is not None:
                events.append(final_event)
        return events

    async def _emit_final(self) -> dict[str, object] | None:
        pcm_data = bytes(self._buffer)
        start_ms = self._utterance_start_ms if self._utterance_start_ms is not None else 0
        end_ms = self._total_ms

        self._buffer.clear()
        self._in_speech = False
        self._utterance_start_ms = None
        self._silence_ms = 0
        self._ms_since_last_partial = 0

        result = await self._provider.transcribe(
            pcm_data,
            sample_rate=self._sample_rate,
            language_hint=self._language_hint,
        )
        text = result.text.strip()
        logger.info(
            "Final utterance=%d lang=%s bytes=%d text=%r",
            self._utterance_id,
            result.language,
            len(pcm_data),
            text,
        )
        if not text:
            return None

        event: dict[str, object] = {
            "type": "transcript.final",
            "utterance_id": self._utterance_id,
            "text": text,
            "language": result.language,
            "start_ms": start_ms,
            "end_ms": end_ms,
        }
        self._utterance_id += 1
        return event
