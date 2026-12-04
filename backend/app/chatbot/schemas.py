"""Contrat Pydantic de POST /api/chat (voir docs/api-contract.md)."""
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

MAX_HISTORY = 6


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    history: list[ChatTurn] = Field(default_factory=list)

    @field_validator("message")
    @classmethod
    def message_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Le message ne peut pas être vide.")
        return value

    @field_validator("history")
    @classmethod
    def keep_recent_history(cls, value: list[ChatTurn]) -> list[ChatTurn]:
        # Le serveur est sans état : seul le contexte récent envoyé par le client compte.
        return value[-MAX_HISTORY:]


class ChatEntities(BaseModel):
    period: str | None = None
    device_id: int | None = None
    device_name: str | None = None
    room: str | None = None


class ChatSources(BaseModel):
    tools: list[str]
    sim_time: str | None


class ChatResponse(BaseModel):
    answer: str
    intent: str
    confidence: float
    entities: ChatEntities
    data: dict[str, Any]
    suggestions: list[str]
    sources: ChatSources


class SuggestionsResponse(BaseModel):
    suggestions: list[str]
