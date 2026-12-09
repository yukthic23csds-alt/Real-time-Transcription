from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class SttResult:
    text: str
    language: str | None
    start_ms: int
    end_ms: int


class STTProvider(ABC):
    name: str

    @abstractmethod
    async def transcribe(
        self,
        pcm16: bytes,
        sample_rate: int = 16000,
        language_hint: str | None = None,
    ) -> SttResult: ...

    @abstractmethod
    async def aclose(self) -> None: ...
