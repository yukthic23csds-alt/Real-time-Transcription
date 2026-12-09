import json
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.config import settings
from app.core.errors import DomainError
from app.schemas.stream_events import (
    ErrorEvent,
    SessionEndedEvent,
    SessionReadyEvent,
    StartMessage,
)
from app.services.stream_session import StreamSession
from app.services.stt.base import STTProvider

router = APIRouter(tags=["stream"])


@router.websocket("/ws/transcribe")
async def websocket_transcribe(websocket: WebSocket) -> None:
    await websocket.accept()
    session_id = str(uuid.uuid4())
    provider: STTProvider = websocket.app.state.stt_provider

    await websocket.send_text(
        SessionReadyEvent(session_id=session_id).model_dump_json()
    )

    stream_session = StreamSession(
        provider=provider,
        sample_rate=16000,
        silence_threshold_ms=settings.VAD_SILENCE_MS,
        partial_interval_ms=settings.PARTIAL_INTERVAL_MS,
        max_utterance_ms=settings.MAX_UTTERANCE_MS,
    )

    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                break

            if message.get("bytes") is not None:
                events = await stream_session.append_audio(message["bytes"])
                for event in events:
                    await websocket.send_text(json.dumps(event))

            elif message.get("text") is not None:
                try:
                    payload = json.loads(message["text"])
                except json.JSONDecodeError:
                    await websocket.send_text(
                        ErrorEvent(
                            code="invalid_json",
                            message="Expected valid JSON control message.",
                        ).model_dump_json()
                    )
                    continue

                msg_type = payload.get("type")
                if msg_type == "start":
                    start_msg = StartMessage.model_validate(payload)
                    stream_session = StreamSession(
                        provider=provider,
                        sample_rate=start_msg.sample_rate,
                        language_hint=start_msg.language_hint,
                        silence_threshold_ms=settings.VAD_SILENCE_MS,
                        partial_interval_ms=settings.PARTIAL_INTERVAL_MS,
                        max_utterance_ms=settings.MAX_UTTERANCE_MS,
                    )
                elif msg_type == "stop":
                    events = await stream_session.flush()
                    for event in events:
                        await websocket.send_text(json.dumps(event))
                    await websocket.send_text(SessionEndedEvent().model_dump_json())
                    break
                else:
                    await websocket.send_text(
                        ErrorEvent(
                            code="unknown_message_type",
                            message=f"Unsupported message type: {msg_type}",
                        ).model_dump_json()
                    )

    except WebSocketDisconnect:
        pass
    except DomainError as exc:
        await websocket.send_text(
            ErrorEvent(code=exc.code, message=exc.message).model_dump_json()
        )
    except Exception as exc:
        try:
            await websocket.send_text(
                ErrorEvent(code="internal_error", message=str(exc)).model_dump_json()
            )
        except Exception:
            pass
