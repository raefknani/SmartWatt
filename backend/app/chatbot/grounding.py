"""Vérification « zéro chiffre inventé ».

`ungrounded_numbers(answer, data)` liste les nombres de la réponse qui ne
correspondent (après arrondi) à AUCUNE valeur numérique de `data`.
Utilisé par :
- les tests (test d'honnêteté) ;
- la future couche LLM : une reformulation contenant un chiffre non ancré est
  rejetée et on revient à la réponse du moteur d'intentions.
"""
import re
from collections.abc import Iterable
from typing import Any

# Mention de source ajoutée par le moteur : vérifiée séparément.
SOURCE_RE = re.compile(r"\(Données simulées au \d{2}/\d{2} à \d{2}:\d{2}\)")
# Nombres au format français : 12 ou 12,5 (re.ASCII : « CO₂ » n'est pas un chiffre).
NUMBER_RE = re.compile(r"\d+(?:,\d+)?", re.ASCII)


def numeric_values(data: Any) -> list[float]:
    """Aplatis récursivement toutes les valeurs numériques (bool exclus)."""
    values: list[float] = []
    if isinstance(data, bool) or data is None:
        return values
    if isinstance(data, (int, float)):
        values.append(float(data))
    elif isinstance(data, dict):
        for value in data.values():
            values.extend(numeric_values(value))
    elif isinstance(data, Iterable) and not isinstance(data, (str, bytes)):
        for value in data:
            values.extend(numeric_values(value))
    return values


def _matches(number: float, decimals: int, candidates: list[float]) -> bool:
    tolerance = 0.5 * 10 ** -decimals + 1e-9
    for value in candidates:
        value = abs(value)
        # Valeur affichée telle quelle, ou convertie W -> kW (division par 1000).
        if abs(value - number) <= tolerance or abs(value / 1000 - number) <= tolerance:
            return True
    return False


def ungrounded_numbers(answer: str, data: Any) -> list[str]:
    candidates = numeric_values(data)
    text = SOURCE_RE.sub("", answer)
    missing = []
    for token in NUMBER_RE.findall(text):
        decimals = len(token.split(",")[1]) if "," in token else 0
        if not _matches(float(token.replace(",", ".")), decimals, candidates):
            missing.append(token)
    return missing


def is_grounded(answer: str, data: Any) -> bool:
    return not ungrounded_numbers(answer, data)
