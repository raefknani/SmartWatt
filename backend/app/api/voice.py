"""Voix de l'assistant (ElevenLabs) : lecture des réponses et questions orales.

- GET  /api/voice/status : la voix est-elle configurée ? (le frontend masque
  les boutons sinon) ;
- POST /api/voice/tts    : texte -> audio MP3 (Text to Speech, eleven_v4) ;
- POST /api/voice/stt    : audio -> texte (Speech to Text, scribe_v3).

La clé ELEVENLABS_API_KEY ne quitte jamais le serveur : le navigateur parle à
ces routes, jamais directement à ElevenLabs. Routes sans état (Vercel OK).
"""
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator

from ..config import (
    ELEVENLABS_STT_MODEL,
    ELEVENLABS_TTS_MODEL,
    ELEVENLABS_VOICE_ID,
    voice_enabled,
)

router = APIRouter()

MAX_TTS_CHARS = 1500                 # une réponse du chatbot fait quelques centaines de caractères
MAX_AUDIO_BYTES = 4 * 1024 * 1024    # sous la limite de corps de requête de Vercel (4,5 Mo)


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TTS_CHARS)

    @field_validator("text")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Le texte ne peut pas être vide.")
        return value


def get_client():
    """Client ElevenLabs créé à la demande (il lit ELEVENLABS_API_KEY).

    Fonction séparée pour que les tests la remplacent par un faux client.
    """
    if not voice_enabled():
        raise HTTPException(status_code=503, detail="Voix non configurée : ELEVENLABS_API_KEY manquante.")
    from elevenlabs import ElevenLabs

    return ElevenLabs()


def _upstream_error(exc: Exception) -> HTTPException:
    status = getattr(exc, "status_code", None)
    if status in (401, 403):
        return HTTPException(status_code=502, detail="Clé ElevenLabs refusée.")
    if status == 429:
        return HTTPException(status_code=429, detail="Quota ElevenLabs atteint, réessayez plus tard.")
    return HTTPException(status_code=502, detail="Service vocal indisponible.")


@router.get("/voice/status")
def voice_status() -> dict:
    return {"enabled": voice_enabled()}


@router.post("/voice/tts", response_class=Response)
def text_to_speech(request: SpeechRequest) -> Response:
    client = get_client()
    try:
        chunks = client.text_to_speech.convert(
            ELEVENLABS_VOICE_ID,
            text=request.text,
            model_id=ELEVENLABS_TTS_MODEL,
            language_code="fr",                 # prononciation française
            apply_text_normalization="on",      # « 2,1 kWh » lu « deux virgule un kilowattheure »
            output_format="mp3_44100_64",       # léger, suffisant pour la voix
        )
        audio = b"".join(chunks)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001 — erreur réseau ou API ElevenLabs
        raise _upstream_error(exc) from exc
    return Response(content=audio, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})


@router.post("/voice/stt")
async def speech_to_text(audio: UploadFile = File(...)) -> dict:
    data = await audio.read(MAX_AUDIO_BYTES + 1)
    if not data:
        raise HTTPException(status_code=422, detail="Enregistrement vide.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Enregistrement trop long (4 Mo maximum).")
    client = get_client()
    try:
        result = client.speech_to_text.convert(
            file=(audio.filename or "question.webm", data, audio.content_type or "audio/webm"),
            model_id=ELEVENLABS_STT_MODEL,
            language_code="fr",
            tag_audio_events=False,   # pas de « (rires) » dans la question
            no_verbatim=True,         # retire « euh », faux départs
            numbers_format="digits",  # « 30 jours » plutôt que « trente jours »
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise _upstream_error(exc) from exc
    return {"text": (result.text or "").strip(), "language_code": getattr(result, "language_code", None)}
