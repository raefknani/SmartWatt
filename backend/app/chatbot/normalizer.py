"""Normalisation du texte : la même transformation est appliquée aux questions
de l'utilisateur, aux mots-clés des intentions et aux noms d'appareils.

« Qu'est-ce que le Réfrigérateur consomme ?! » -> « qu est ce que le refrigerateur consomme »
"""
import re
import unicodedata

# Expressions remplacées AVANT la tokenisation (texte déjà sans accents).
# Elles corrigent des fautes fréquentes et unifient quelques tournures.
_PHRASE_SYNONYMS: tuple[tuple[str, str], ...] = (
    (r"\bmachine a laver\b", "lave linge"),
    (r"\bmachine a linge\b", "lave linge"),
    (r"\blave ?linge\b", "lave linge"),
    (r"\blave ?vaisselle\b", "lave vaisselle"),
    (r"\bchauffe ?eau\b", "chauffe eau"),
    (r"\bballon d eau chaude\b", "chauffe eau"),
    (r"\bpanneaux? solaires?\b", "panneaux solaire"),
    (r"\ben ce moment\b", "maintenant"),
    (r"\ba l instant\b", "maintenant"),
    (r"\bce mois ci\b", "ce mois"),
    (r"\bcette semaine ci\b", "cette semaine"),
)

# Fautes de frappe courantes, mot à mot.
_WORD_SYNONYMS: dict[str, str] = {
    "consome": "consomme",
    "consomation": "consommation",
    "conso": "consommation",
    "baterie": "batterie",
    "batery": "batterie",
    "battery": "batterie",
    "aujourdhui": "aujourd hui",
    "auj": "aujourd hui",
    "alerte": "alertes",
    "anomalie": "anomalies",
    "euro": "euros",
}


def strip_accents(text: str) -> str:
    """Supprime les accents : « électricité » -> « electricite »."""
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(char for char in decomposed if not unicodedata.combining(char))


def normalize(text: str) -> str:
    """Minuscules, sans accents, ponctuation remplacée par des espaces, synonymes."""
    text = strip_accents(text.lower())
    text = text.replace("€", " euros ").replace("œ", "oe")
    # Tout ce qui n'est ni lettre ni chiffre devient un espace (apostrophes, tirets…).
    text = re.sub(r"[^a-z0-9]+", " ", text)
    text = " ".join(_WORD_SYNONYMS.get(word, word) for word in text.split())
    for pattern, replacement in _PHRASE_SYNONYMS:
        text = re.sub(pattern, replacement, text)
    return " ".join(text.split())


def tokens(text: str) -> list[str]:
    """Mots d'un texte DÉJÀ normalisé."""
    return text.split()


def contains_phrase(normalized_text: str, phrase: str) -> bool:
    """Recherche d'une expression sur des frontières de mots.

    Un mot terminé par « * » est un préfixe : « consomm* » reconnaît
    « consomme », « consommation », « consommer »…
    """
    parts = []
    for word in phrase.split():
        if word.endswith("*"):
            parts.append(re.escape(word[:-1]) + r"[a-z0-9]*")
        else:
            parts.append(re.escape(word))
    pattern = r"(?:^| )" + " ".join(parts) + r"(?: |$)"
    return re.search(pattern, normalized_text) is not None
