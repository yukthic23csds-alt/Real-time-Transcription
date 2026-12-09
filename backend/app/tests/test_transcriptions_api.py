import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health(client: AsyncClient) -> None:
    resp = await client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_transcriptions_crud_lifecycle(client: AsyncClient) -> None:
    payload = {
        "title": "Hinglish Standup",
        "provider": "faster-whisper",
        "duration_ms": 4200,
        "segments": [
            {
                "seq": 0,
                "text": "नमस्ते team,",
                "language": "hi",
                "start_ms": 0,
                "end_ms": 1800,
            },
            {
                "seq": 1,
                "text": "let's review the sprint.",
                "language": "en",
                "start_ms": 1900,
                "end_ms": 4200,
            },
        ],
    }

    create_resp = await client.post("/api/transcriptions", json=payload)
    assert create_resp.status_code == 201
    created = create_resp.json()
    tid = created["id"]
    assert created["title"] == "Hinglish Standup"
    assert created["full_text"] == "नमस्ते team, let's review the sprint."
    assert created["languages"] == ["hi", "en"]
    assert len(created["segments"]) == 2

    list_resp = await client.get("/api/transcriptions?page=1&page_size=20&q=नमस्ते")
    assert list_resp.status_code == 200
    page = list_resp.json()
    assert page["total"] == 1
    assert page["items"][0]["id"] == tid

    get_resp = await client.get(f"/api/transcriptions/{tid}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == tid

    patch_resp = await client.patch(
        f"/api/transcriptions/{tid}",
        json={"title": "Updated Standup", "full_text": "नमस्ते team, sprint reviewed."},
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["title"] == "Updated Standup"
    assert updated["full_text"] == "नमस्ते team, sprint reviewed."

    del_resp = await client.delete(f"/api/transcriptions/{tid}")
    assert del_resp.status_code == 204

    missing_resp = await client.get(f"/api/transcriptions/{tid}")
    assert missing_resp.status_code == 404
    assert missing_resp.json()["error"]["code"] == "not_found"


@pytest.mark.asyncio
async def test_create_empty_segments_rejected(client: AsyncClient) -> None:
    resp = await client.post(
        "/api/transcriptions",
        json={
            "title": "Empty",
            "provider": "faster-whisper",
            "duration_ms": 0,
            "segments": [],
        },
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "validation_error"
