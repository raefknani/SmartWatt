"""Point d'extension LLM (NON activé : CHAT_LLM_ENABLED=false par défaut).

Un futur adaptateur LLM pourra :
1. `plan()`     : choisir l'outil et ses paramètres (appel de fonctions), à partir
                  de `tools.TOOL_REGISTRY` (noms, paramètres, descriptions) ;
2. `rephrase()` : reformuler la réponse en langage naturel.

Garde-fou : toute reformulation est vérifiée par `grounding.is_grounded`. Si
elle contient un chiffre absent des résultats d'outils, on la jette et on garde
la réponse du moteur d'intentions, qui reste toujours le mode de secours.
"""
from typing import Any, Protocol

from .grounding import is_grounded


class ToolCall(Protocol):
    tool: str
    arguments: dict[str, Any]


class LLMAdapter(Protocol):
    def plan(self, message: str, history: list[dict], tools: dict[str, dict]) -> ToolCall | None:
        """Renvoie l'outil à appeler, ou None pour laisser le moteur d'intentions décider."""

    def rephrase(self, message: str, draft_answer: str, data: dict) -> str:
        """Reformule `draft_answer` sans ajouter d'information."""


def get_llm_adapter(enabled: bool) -> LLMAdapter | None:
    """Renvoie l'adaptateur LLM, ou None (moteur d'intentions seul)."""
    if not enabled:
        return None
    # À brancher plus tard : return MonAdaptateurLLM(...)
    return None


def safe_rephrase(adapter: LLMAdapter | None, message: str, draft: str, data: dict) -> str:
    if adapter is None:
        return draft
    try:
        candidate = adapter.rephrase(message, draft, data)
    except Exception:  # noqa: BLE001 — le LLM ne doit jamais casser le chatbot
        return draft
    return candidate if candidate and is_grounded(candidate, data) else draft
