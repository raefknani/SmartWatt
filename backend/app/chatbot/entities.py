"""Extraction des entités : période, appareil, pièce.

Les fonctions reçoivent un texte DÉJÀ normalisé (voir normalizer.normalize).
"""
from dataclasses import dataclass
from difflib import SequenceMatcher

from .normalizer import contains_phrase, normalize, tokens

# Clés de période alignées sur app.services.period_bounds (+ "now").
PERIOD_PATTERNS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("now", ("maintenant", "actuellement", "instantane*", "tout de suite", "direct")),
    ("yesterday", ("hier",)),
    ("today", ("aujourd hui", "ce jour", "journee", "ce matin", "ce soir", "cet apres midi")),
    ("week", ("semaine*", "7 jours", "sept jours", "hebdo*")),
    ("month", ("mois", "mensuel*", "30 jours", "trente jours")),
)
DEFAULT_PERIOD = "today"

# Alias par PROFIL d'appareil (et non par nom) : un appareil renommé par
# l'utilisateur reste reconnu grâce à son profil.
PROFILE_ALIASES: dict[str, tuple[str, ...]] = {
    "fridge": ("frigo", "refrigerateur", "frigidaire", "refrigerateurs"),
    "washing_machine": ("lave linge", "machine", "linge", "lessive"),
    "dishwasher": ("lave vaisselle", "vaisselle"),
    "oven": ("four", "cuisson"),
    "water_heater": ("chauffe eau", "ballon", "cumulus", "eau chaude"),
    "tv": ("tele", "tv", "televiseur", "television"),
    "lighting": ("eclairage", "lumiere", "lumieres", "lampe", "lampes"),
    "air_conditioner": ("clim", "climatiseur", "climatisation"),
    "computer": ("ordinateur", "ordi", "pc"),
    "router": ("box", "routeur", "wifi", "box internet"),
    "ev_charger": ("borne", "voiture", "vehicule", "recharge ve", "borne de recharge"),
}

# Mots qui ne doivent jamais servir à une correspondance floue.
_FUZZY_STOPWORDS = {
    "combien", "consomme", "consommation", "consommer", "appareil", "appareils",
    "maintenant", "aujourd", "production", "produit", "batterie", "facture",
    "alertes", "anomalies", "lancer", "moment", "quelle", "quelles", "quels",
    "est", "elle", "elles", "mes", "mon", "les", "des", "une", "pour",
    # Mots présents dans des noms d'appareils mais trop génériques
    # (« consommation électrique » ne doit pas désigner le « Four électrique »).
    "electrique", "electriques", "electricite", "solaire", "total", "totale",
    "recharge", "charge", "decharge", "internet", "reseau",
    # « surcharge » ressemble à « recharge » (ratio 0,82) : sans cela, une
    # question sur la surcharge désignait la borne de recharge.
    "surcharge", "surcharges", "alertes", "alerte", "cause", "causee",
}
FUZZY_THRESHOLD = 0.82


@dataclass(frozen=True)
class DeviceRef:
    id: int
    name: str
    profile: str
    room_name: str | None
    nominal_power_w: float
    shiftable: bool


@dataclass(frozen=True)
class DeviceMatch:
    device: DeviceRef
    score: float


def extract_period(text: str) -> str | None:
    """Renvoie now/today/yesterday/week/month, ou None si rien n'est indiqué."""
    for period, patterns in PERIOD_PATTERNS:
        if any(contains_phrase(text, pattern) for pattern in patterns):
            return period
    return None


def _fuzzy_score(text_tokens: list[str], candidate: str) -> float:
    """Meilleur ratio difflib entre un mot du texte et un mot du candidat."""
    best = 0.0
    for word in tokens(candidate):
        if len(word) < 4:
            continue
        for token in text_tokens:
            if len(token) < 4 or token in _FUZZY_STOPWORDS:
                continue
            best = max(best, SequenceMatcher(None, token, word).ratio())
    return best


def extract_device(text: str, devices: list[DeviceRef]) -> DeviceMatch | None:
    """Trouve l'appareil cité : nom exact > alias de profil > correspondance floue.

    La correspondance floue (difflib) tolère les fautes légères :
    « refrigirateur », « frigos », « climatiseurr »…
    """
    text_tokens = tokens(text)
    best: DeviceMatch | None = None
    for device in devices:
        name = normalize(device.name)
        aliases = PROFILE_ALIASES.get(device.profile, ())
        if contains_phrase(text, name):
            score = 1.0
        elif any(contains_phrase(text, alias) for alias in aliases):
            score = 0.95
        else:
            ratio = max(
                [_fuzzy_score(text_tokens, name)]
                + [_fuzzy_score(text_tokens, alias) for alias in aliases]
            )
            score = ratio * 0.9 if ratio >= FUZZY_THRESHOLD else 0.0
        # À score égal, le nom le plus long l'emporte (plus spécifique).
        if score > 0 and (
            best is None
            or score > best.score
            or (score == best.score and len(name) > len(normalize(best.device.name)))
        ):
            best = DeviceMatch(device, score)
    return best


def first_device_mentioned(text: str, devices: list[DeviceRef]) -> DeviceRef | None:
    """Appareil cité EN PREMIER (nom exact ou alias, sans flou).

    Sert aux réponses de l'assistant qui citent plusieurs appareils : dans
    « l'appareil qui consomme le plus est le chauffe-eau. Suivent… », « il »
    désigne le premier.
    """
    padded = f" {text} "
    best: tuple[int, DeviceRef] | None = None
    for device in devices:
        for phrase in (normalize(device.name), *PROFILE_ALIASES.get(device.profile, ())):
            position = padded.find(f" {phrase} ")
            if position >= 0 and (best is None or position < best[0]):
                best = (position, device)
    return best[1] if best else None


def extract_room(text: str, rooms: list[str]) -> str | None:
    """Renvoie le nom (original) de la pièce citée, ou None."""
    for room in rooms:
        if contains_phrase(text, normalize(room)):
            return room
    return None
