import numpy as np
import pytest
from starlette.testclient import TestClient

from app.main import create_app
from app.services.stream_session import StreamSession
from app.services.stt.base import SttResult
from app.tests.conftest import FakeSTTProvider


def _make_pcm16(duration_ms: int, amplitude: int, sample_rate: int = 16000) -> bytes:
    num_samples = int(sample_rate * duration_ms / 1000)
    if amplitude == 0:
        samples = np.zeros(num_samples, dtype=np.int16)
    else:
        t = np.arange(num_samples, dtype=np.float32) / sample_rate
        wave = np.sin(2 * np.pi * 440.0 * t) * amplitude
        samples = wave.astype(np.int16)
    return samples.tobytes()


@pytest.mark.asyncio
async def test_stream_session_partial_final_and_flush() -> None:
    provider = FakeSTTProvider(
        responses=[
            SttResult(text="आज मौसम", language="hi", start_ms=0, end_ms=1000),
            SttResult(
                text="आज मौसम very nice है", language="hi", start_ms=0, end_ms=1900
            ),
            SttResult(text="चलो चलते हैं", language="hi", start_ms=0, end_ms=500),
        ]
    )
    session = StreamSession(
        provider=provider,
        sample_rate=16000,
        silence_threshold_ms=700,
        partial_interval_ms=1000,
    )

    # Pure silence before speech emits nothing
    events = await session.append_audio(_make_pcm16(500, amplitude=0))
    assert events == []

    # 1.2s of speech triggers a partial event
    speech_events = await session.append_audio(_make_pcm16(1200, amplitude=8000))
    assert len(speech_events) == 1
    assert speech_events[0]["type"] == "transcript.partial"
    assert speech_events[0]["utterance_id"] == 1
    assert speech_events[0]["text"] == "आज मौसम"

    # 700ms of silence triggers final event
    final_events = await session.append_audio(_make_pcm16(700, amplitude=0))
    assert len(final_events) == 1
    assert final_events[0]["type"] == "transcript.final"
    assert final_events[0]["utterance_id"] == 1
    assert final_events[0]["text"] == "आज मौसम very nice है"
    assert final_events[0]["start_ms"] == 500
    assert final_events[0]["end_ms"] == 2400

    # New speech followed by flush() emits utterance_id 2
    await session.append_audio(_make_pcm16(500, amplitude=8000))
    flushed = await session.flush()
    assert len(flushed) == 1
    assert flushed[0]["type"] == "transcript.final"
    assert flushed[0]["utterance_id"] == 2
    assert flushed[0]["text"] == "चलो चलते हैं"


def test_websocket_transcribe_flow() -> None:
    app = create_app()
    with TestClient(app) as client:
        app.state.stt_provider = FakeSTTProvider(
            responses=[
                SttResult(
                    text="Hello दुनिया", language="hi", start_ms=0, end_ms=600
                )
            ]
        )
        with client.websocket_connect("/ws/transcribe") as ws:
            ready = ws.receive_json()
            assert ready["type"] == "session.ready"
            assert "session_id" in ready

            ws.send_json({"type": "start", "sample_rate": 16000, "language_hint": None})
            ws.send_bytes(_make_pcm16(600, amplitude=8000))
            ws.send_json({"type": "stop"})

            final_msg = ws.receive_json()
            assert final_msg["type"] == "transcript.final"
            assert final_msg["text"] == "Hello दुनिया"

            ended_msg = ws.receive_json()
            assert ended_msg["type"] == "session.ended"
