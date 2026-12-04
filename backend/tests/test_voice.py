"""Tests des routes vocales avec un faux client ElevenLabs (aucun appel réel,
aucun caractère facturé)."""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import voice


class FakeTTS:
    def __init__(self):
        self.calls = []

    def convert(self, voice_id, **kwargs):
        self.calls.append((voice_id, kwargs))
        return iter([b"ID3", b"fake-mp3"])


class FakeSTT:
    def __init__(self):
        self.calls = []

    def convert(self, **kwargs):
        self.calls.append(kwargs)
        return type("Result", (), {"text": "  Quel est l'état de ma batterie ?  ", "language_code": "fra"})()


class FakeClient:
    def __init__(self):
        self.text_to_speech = FakeTTS()
        self.speech_to_text = FakeSTT()


class UpstreamError(Exception):
    def __init__(self, status_code):
        super().__init__("upstream")
        self.status_code = status_code


@pytest.fixture
def client(monkeypatch):
    fake = FakeClient()
    monkeypatch.setattr(voice, "voice_enabled", lambda: True)
    monkeypatch.setattr(voice, "get_client", lambda: fake)
    app = FastAPI()
    app.include_router(voice.router, prefix="/api")
    return TestClient(app), fake


def test_status_reflects_configuration(monkeypatch):
    app = FastAPI()
    app.include_router(voice.router, prefix="/api")
    monkeypatch.setattr(voice, "voice_enabled", lambda: False)
    http = TestClient(app)
    assert http.get("/api/voice/status").json() == {"enabled": False}
    # Sans clé : 503 explicite, jamais d'appel à ElevenLabs.
    assert http.post("/api/voice/tts", json={"text": "Bonjour"}).status_code == 503


def test_tts_returns_mp3_with_french_settings(client):
    http, fake = client
    response = http.post("/api/voice/tts", json={"text": "  Votre batterie est chargée à 80 %.  "})
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/mpeg"
    assert response.content == b"ID3fake-mp3"
    voice_id, kwargs = fake.text_to_speech.calls[0]
    assert voice_id == voice.ELEVENLABS_VOICE_ID
    assert kwargs["text"] == "Votre batterie est chargée à 80 %."
    assert kwargs["language_code"] == "fr"
    assert kwargs["model_id"] == "eleven_v4"


@pytest.mark.parametrize("text", ["", "   ", "x" * (voice.MAX_TTS_CHARS + 1)])
def test_tts_rejects_invalid_text(client, text):
    http, fake = client
    assert http.post("/api/voice/tts", json={"text": text}).status_code == 422
    assert fake.text_to_speech.calls == []


def test_stt_transcribes_upload(client):
    http, fake = client
    response = http.post("/api/voice/stt", files={"audio": ("q.webm", b"webm-bytes", "audio/webm")})
    assert response.status_code == 200
    assert response.json()["text"] == "Quel est l'état de ma batterie ?"
    kwargs = fake.speech_to_text.calls[0]
    assert kwargs["model_id"] == "scribe_v3"
    assert kwargs["language_code"] == "fr"
    assert kwargs["file"] == ("q.webm", b"webm-bytes", "audio/webm")


def test_stt_rejects_empty_and_oversized_audio(client):
    http, fake = client
    assert http.post("/api/voice/stt", files={"audio": ("q.webm", b"", "audio/webm")}).status_code == 422
    big = b"0" * (voice.MAX_AUDIO_BYTES + 1)
    assert http.post("/api/voice/stt", files={"audio": ("q.webm", big, "audio/webm")}).status_code == 413
    assert fake.speech_to_text.calls == []


@pytest.mark.parametrize(("upstream", "expected"), [(401, 502), (429, 429), (500, 502)])
def test_upstream_errors_are_mapped(client, upstream, expected):
    http, fake = client

    def fail(*args, **kwargs):
        raise UpstreamError(upstream)

    fake.text_to_speech.convert = fail
    assert http.post("/api/voice/tts", json={"text": "Bonjour"}).status_code == expected
