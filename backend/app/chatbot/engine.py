"""Pipeline du chatbot : normaliser -> intention + entités -> outil -> formatage.

Le moteur est SANS ÉTAT : le contexte de conversation (« et hier ? »,
« et lui ? ») est reconstruit à chaque requête à partir de `history`, envoyé
par le client.
"""
import re
from dataclasses import dataclass
from typing import Any

from . import formatter, tools
from .entities import (
    DEFAULT_PERIOD,
    DeviceRef,
    extract_device,
    extract_period,
    extract_room,
    first_device_mentioned,
)
from .intents import DEFAULT_SUGGESTIONS, INTENTS_BY_NAME, UNKNOWN, detect_intent
from .llm import LLMAdapter, safe_rephrase
from .normalizer import normalize, tokens
from .tools import ChatContext

# Mots qui renvoient à l'appareil du tour précédent.
_PRONOUNS = {"lui", "il", "elle", "celui", "celle", "ca", "cela", "le meme"}
# « consomme le X », « consommation de la X »… : capture un appareil cité mais inconnu.
_DEVICE_MENTION_RE = re.compile(
    r"\b(?:consomm[a-z]*|lancer|demarrer|allumer|puissance)"
    r" (?:du|des|de la|de l|le|la|les|l|mon|ma|mes) ([a-z]+)"
)
_NOT_A_DEVICE = {
    "plus", "moins", "maison", "foyer", "logement", "mois", "semaine", "jour", "journee",
    "reseau", "appareils", "appareil", "batterie", "panneaux", "total", "totale", "bon",
    "electricite", "energie", "maintenant", "aujourd", "hier", "matin", "soir",
}


@dataclass
class Understanding:
    intent: str
    confidence: float
    period: str | None
    device: DeviceRef | None
    room: str | None
    device_query: str | None = None


def _understand(text: str, ctx: ChatContext) -> Understanding:
    match = extract_device(text, ctx.devices)
    device = match.device if match else None
    detected = detect_intent(text, has_device=device is not None)
    device_query = None
    if device is None:
        mention = _DEVICE_MENTION_RE.search(text)
        if mention and mention.group(1) not in _NOT_A_DEVICE:
            device_query = mention.group(1)
    return Understanding(
        intent=detected.name,
        confidence=detected.confidence,
        period=extract_period(text),
        device=device,
        room=extract_room(text, ctx.rooms),
        device_query=device_query,
    )


def _previous_context(history: list[dict], ctx: ChatContext) -> tuple[Understanding | None, DeviceRef | None]:
    """Intention du dernier message utilisateur + dernier appareil cité (tous rôles)."""
    previous_user = None
    last_device = None
    for turn in reversed(history):
        text = normalize(turn["content"])
        if last_device is None:
            last_device = first_device_mentioned(text, ctx.devices)
        if previous_user is None and turn["role"] == "user":
            understood = _understand(text, ctx)
            if understood.intent != UNKNOWN:
                previous_user = understood
        if previous_user and last_device:
            break
    return previous_user, last_device


def resolve(message: str, history: list[dict], ctx: ChatContext) -> Understanding:
    """Comprend le message, en s'aidant de l'historique pour les relances."""
    text = normalize(message)
    current = _understand(text, ctx)
    if not history:
        return current
    previous, last_device = _previous_context(history, ctx)
    words = set(tokens(text))
    has_pronoun = bool(words & _PRONOUNS)

    # « et hier ? », « et le lave-linge ? » : pas d'intention propre mais des entités.
    if current.intent == UNKNOWN and previous is not None and (
        current.period or current.device or current.room or has_pronoun or text.startswith("et ")
    ):
        intent = previous.intent
        if current.device and not INTENTS_BY_NAME[intent].uses_device:
            intent = "conso_appareil"
        current.intent = intent
        current.confidence = 0.6
        current.period = current.period or previous.period
        current.room = current.room or previous.room
        if current.device is None and INTENTS_BY_NAME[intent].uses_device:
            current.device = previous.device or last_device

    # « Combien consomme-t-il ? » : le pronom désigne l'appareil du tour précédent.
    context_device = (previous.device if previous else None) or last_device
    if (
        current.intent == "consommation_totale"
        and current.device is None
        and has_pronoun
        and context_device is not None
    ):
        current.intent = "conso_appareil"
    # Intention connue, appareil à reprendre du contexte.
    if (
        current.device is None
        and current.device_query is None
        and current.intent in ("conso_appareil", "bon_moment")
        and (has_pronoun or current.intent == "bon_moment")
    ):
        current.device = (previous.device if previous else None) or last_device
    return current


def _run_tool(u: Understanding, ctx: ChatContext) -> tuple[dict, list[str], str]:
    """Appelle l'outil associé à l'intention. Renvoie (data, outils, période utilisée)."""
    period = u.period or DEFAULT_PERIOD
    intent = u.intent
    if intent == "consommation_totale":
        return tools.get_energy_summary(ctx, period), ["get_energy_summary"], period
    if intent == "top_appareil":
        period = "today" if period == "now" else period
        return tools.get_device_ranking(ctx, period, u.room), ["get_device_ranking"], period
    if intent == "conso_appareil":
        if u.device is None:
            data = {
                "device_id": None,
                "device_query": u.device_query,
                "known_devices": [device.name for device in ctx.devices],
            }
            return data, [], period
        return tools.get_device_consumption(ctx, u.device, period), ["get_device_consumption"], period
    if intent == "production_solaire":
        return tools.get_solar_production(ctx, period), ["get_solar_production"], period
    if intent == "etat_instantane":
        return tools.get_live_state(ctx), ["get_live_state"], "now"
    if intent == "batterie":
        return tools.get_battery(ctx), ["get_battery"], "now"
    if intent == "alertes":
        return tools.get_active_alerts(ctx), ["get_active_alerts"], "now"
    if intent == "cout":
        return tools.get_cost(ctx, period), ["get_cost"], period
    if intent == "reduire_facture":
        return tools.get_bill_advice(ctx, period), ["get_bill_advice"], period
    if intent == "bon_moment":
        return tools.get_best_moment(ctx, u.device), ["get_best_moment"], "now"
    if intent == "anomalies":
        return tools.get_anomalies(ctx), ["get_anomalies"], "now"
    return {}, [], period


def _suggestions(u: Understanding, data: dict) -> list[str]:
    if u.intent in (UNKNOWN, "aide", "salutation"):
        return list(DEFAULT_SUGGESTIONS[:3])
    suggestions = list(INTENTS_BY_NAME[u.intent].suggestions)
    ranking = data.get("ranking") or []
    if ranking:
        suggestions.insert(0, f"Combien consomme « {ranking[0]['name']} » maintenant ?")
    elif u.device is not None and u.intent != "bon_moment":
        suggestions.insert(0, f"Est-ce le bon moment pour lancer « {u.device.name} » ?")
    return suggestions[:3]


def answer(
    message: str,
    history: list[dict],
    ctx: ChatContext,
    llm: LLMAdapter | None = None,
) -> dict[str, Any]:
    """Point d'entrée : renvoie un dict conforme à ChatResponse."""
    understood = resolve(message, history, ctx)
    # Appareil cité mais introuvable : on le dit plutôt que de répondre à côté.
    if understood.device is None and understood.device_query and understood.intent in (
        "consommation_totale", "conso_appareil", "bon_moment",
    ):
        understood.intent = "conso_appareil"
    data, used_tools, period = _run_tool(understood, ctx)
    text = formatter.RENDERERS[understood.intent](data)
    text = safe_rephrase(llm, message, text, data)
    if used_tools:
        text += f"\n{formatter.fmt_source(ctx.sim_time)}"
    return {
        "answer": text,
        "intent": understood.intent,
        "confidence": understood.confidence,
        "entities": {
            # Période réellement utilisée par l'outil (None si aucun outil appelé).
            "period": period if used_tools else None,
            "device_id": understood.device.id if understood.device else None,
            "device_name": understood.device.name if understood.device else None,
            "room": understood.room,
        },
        "data": data,
        "suggestions": _suggestions(understood, data),
        "sources": {
            "tools": used_tools,
            "sim_time": ctx.sim_time.isoformat(),
        },
    }
