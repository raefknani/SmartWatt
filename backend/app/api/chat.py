"""POST /api/chat et GET /api/chat/suggestions.

Route sans état : aucune conversation n'est gardée en mémoire côté serveur
(compatible Vercel serverless). Le client renvoie ses derniers messages.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..chatbot import engine as chat_engine
from ..chatbot.intents import DEFAULT_SUGGESTIONS
from ..chatbot.llm import get_llm_adapter
from ..chatbot.schemas import ChatRequest, ChatResponse, SuggestionsResponse
from ..chatbot.tools import build_context
from ..config import CHAT_LLM_ENABLED
from ..simulation.engine import engine as simulation_engine
from .deps import get_db

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest, db: Session = Depends(get_db)) -> dict:
    if simulation_engine.sim_time is None or simulation_engine.latest is None:
        raise HTTPException(status_code=503, detail="Simulation non initialisée.")
    ctx = build_context(db, simulation_engine)
    history = [turn.model_dump() for turn in request.history]
    return chat_engine.answer(
        request.message,
        history,
        ctx,
        llm=get_llm_adapter(CHAT_LLM_ENABLED),
    )


@router.get("/chat/suggestions", response_model=SuggestionsResponse)
def suggestions() -> dict:
    return {"suggestions": list(DEFAULT_SUGGESTIONS)}
