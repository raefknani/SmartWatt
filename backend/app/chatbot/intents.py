"""Définition des intentions et score par mots-clés pondérés.

Chaque intention a une liste (expression, poids). Le score d'une intention est
la somme des poids des expressions trouvées dans la question normalisée.
Les expressions sont normalisées (sans accents) ; « mot* » = préfixe.
"""
from dataclasses import dataclass, field

from .normalizer import contains_phrase

UNKNOWN = "inconnu"
MIN_SCORE = 1.5          # en dessous : intention « inconnu »
DEVICE_BONUS = 2.5       # bonus quand un appareil est cité (intentions qui en ont besoin)


@dataclass(frozen=True)
class Intent:
    name: str
    keywords: tuple[tuple[str, float], ...]
    examples: tuple[str, ...]
    uses_device: bool = False      # l'intention exploite l'entité appareil
    uses_period: bool = False      # l'intention exploite l'entité période
    suggestions: tuple[str, ...] = field(default=())


INTENTS: tuple[Intent, ...] = (
    Intent(
        "consommation_totale",
        (("consomm*", 1.5), ("total*", 1.5), ("combien", 0.5), ("kwh", 1.0),
         ("energie", 1.0), ("ai consomme", 1.0), ("depense d energie", 2.0)),
        ("Quelle est ma consommation totale ?", "J'ai consommé combien hier ?"),
        uses_period=True,
        suggestions=("Quel appareil consomme le plus aujourd'hui ?", "Combien m'a coûté l'électricité ce mois-ci ?"),
    ),
    Intent(
        "top_appareil",
        (("consomm* le plus", 3.0), ("le plus", 1.5), ("plus gourmand*", 3.0),
         ("gourmand*", 2.0), ("energivore*", 3.0), ("classement", 3.0), ("top", 2.0),
         ("quel appareil", 1.5), ("quels appareils", 1.5), ("qui consomm*", 1.5)),
        ("Quel appareil consomme le plus aujourd'hui ?", "Quels sont les appareils les plus gourmands cette semaine ?"),
        uses_period=True,
        suggestions=("Comment réduire ma facture ?", "Quels appareils consomment anormalement ?"),
    ),
    Intent(
        "production_solaire",
        (("solaire*", 3.0), ("panneau*", 3.0), ("produi*", 2.0), ("production", 2.0),
         ("photovoltai*", 3.0), ("pv", 3.0), ("soleil", 2.0), ("autoconsomm*", 2.0)),
        ("Combien mes panneaux ont-ils produit ?", "Quelle est ma production solaire cette semaine ?"),
        uses_period=True,
        suggestions=("Est-ce le bon moment pour lancer le lave-linge ?", "Quel est l'état de ma batterie ?"),
    ),
    Intent(
        "etat_instantane",
        (("se passe", 3.0), ("situation", 2.5), ("etat", 1.0), ("instantane*", 2.5),
         ("maintenant", 1.0), ("actuellement", 1.0), ("resume", 2.0), ("en direct", 2.0),
         ("tableau de bord", 2.5), ("bilan", 1.0)),
        ("Qu'est-ce qui se passe maintenant ?", "Quelle est la situation actuellement ?"),
        suggestions=("Quel appareil consomme le plus aujourd'hui ?", "Y a-t-il des alertes ?"),
    ),
    Intent(
        "conso_appareil",
        (("consomm*", 1.0), ("combien", 0.5), ("puissance", 1.0), ("tire", 1.0)),
        ("Combien consomme le frigo ?", "Quelle est la puissance du chauffe-eau ?"),
        uses_device=True,
        uses_period=True,
        suggestions=("Quels appareils consomment anormalement ?", "Quel appareil consomme le plus aujourd'hui ?"),
    ),
    Intent(
        "bon_moment",
        (("bon moment", 4.0), ("meilleur moment", 4.0), ("lancer", 3.0), ("demarrer", 3.0),
         ("quand", 2.0), ("faire tourner", 3.0), ("brancher", 2.0), ("creneau*", 3.0),
         ("programmer", 2.0), ("allumer", 1.5), ("mettre en route", 3.0), ("quelle heure", 2.5)),
        ("Est-ce le bon moment pour lancer la machine à laver ?", "Quand lancer le lave-vaisselle ?"),
        uses_device=True,
        suggestions=("Combien mes panneaux ont-ils produit aujourd'hui ?", "Quel est l'état de ma batterie ?"),
    ),
    Intent(
        "anomalies",
        (("anomalies", 4.0), ("anormal*", 4.0), ("bizarre*", 3.0), ("suspect*", 3.0),
         ("inhabituel*", 3.0), ("probleme*", 2.0), ("panne*", 2.0), ("defaut*", 2.0),
         ("surconsomm*", 3.0), ("dysfonctionn*", 3.0)),
        ("Quels appareils consomment anormalement ?", "Y a-t-il une anomalie ?"),
        suggestions=("Y a-t-il des alertes ?", "Qu'est-ce qui se passe maintenant ?"),
    ),
    Intent(
        "batterie",
        (("batterie*", 4.0), ("soc", 3.0), ("stockage", 2.0), ("autonomie", 1.0)),
        ("Quel est l'état de ma batterie ?", "La baterie est chargée à combien ?"),
        suggestions=("Qu'est-ce qui se passe maintenant ?", "Combien mes panneaux ont-ils produit ?"),
    ),
    Intent(
        "alertes",
        (("alertes", 4.0), ("alarme*", 3.0), ("avertissement*", 3.0), ("surcharge*", 2.5),
         ("depassement*", 2.5)),
        ("Y a-t-il des alertes ?", "Est-ce que j'ai des alarmes en cours ?"),
        suggestions=("Quels appareils consomment anormalement ?", "Qu'est-ce qui se passe maintenant ?"),
    ),
    Intent(
        "reduire_facture",
        (("reduire", 3.0), ("economiser", 3.0), ("economie*", 3.0), ("baisser", 2.5),
         ("diminuer", 2.5), ("conseil*", 2.5), ("astuce*", 2.5), ("optimiser", 2.5),
         ("facture", 1.5), ("moins cher", 2.5), ("recommand*", 2.5)),
        ("Comment réduire ma facture ?", "Des conseils pour économiser ?"),
        uses_period=True,
        suggestions=("Combien m'a coûté l'électricité ce mois-ci ?", "Est-ce le bon moment pour lancer le lave-linge ?"),
    ),
    Intent(
        "cout",
        (("cout*", 3.0), ("prix", 2.0), ("euros", 2.0), ("facture", 1.5), ("payer", 2.0),
         ("paye", 2.0), ("depense", 1.5), ("argent", 2.0), ("tarif*", 2.0), ("co2", 1.5),
         ("carbone", 1.5)),
        ("Combien m'a coûté l'électricité ce mois-ci ?", "Combien j'ai payé hier ?"),
        uses_period=True,
        suggestions=("Comment réduire ma facture ?", "Quelle est ma consommation totale ?"),
    ),
    Intent(
        "salutation",
        (("bonjour", 2.0), ("salut", 2.0), ("bonsoir", 2.0), ("hello", 2.0), ("coucou", 2.0),
         ("merci", 2.0)),
        ("Bonjour", "Salut !"),
    ),
    Intent(
        "aide",
        (("aide", 3.0), ("que sais tu faire", 4.0), ("que peux tu", 4.0), ("help", 3.0),
         ("quelles questions", 3.0), ("comment ca marche", 3.0), ("tu sais faire", 3.0),
         ("qui es tu", 3.0)),
        ("Que sais-tu faire ?", "Aide"),
    ),
)
INTENTS_BY_NAME = {intent.name: intent for intent in INTENTS}

DEFAULT_SUGGESTIONS = (
    "Qu'est-ce qui se passe maintenant ?",
    "Quel appareil consomme le plus aujourd'hui ?",
    "Est-ce le bon moment pour lancer le lave-linge ?",
    "Combien mes panneaux ont-ils produit aujourd'hui ?",
    "Quels appareils consomment anormalement ?",
    "Comment réduire ma facture ?",
)


@dataclass(frozen=True)
class IntentScore:
    name: str
    score: float
    confidence: float


def score_intents(text: str, has_device: bool) -> list[tuple[str, float]]:
    """Scores bruts de toutes les intentions, du plus fort au plus faible."""
    scores = []
    for intent in INTENTS:
        score = sum(weight for phrase, weight in intent.keywords if contains_phrase(text, phrase))
        if has_device and intent.uses_device:
            score += DEVICE_BONUS if intent.name == "conso_appareil" else 1.0
        scores.append((intent.name, score))
    return sorted(scores, key=lambda item: item[1], reverse=True)


def detect_intent(text: str, has_device: bool) -> IntentScore:
    """Choisit l'intention gagnante et calcule une confiance entre 0 et 1.

    confiance = moitié « force du score » + moitié « marge sur le 2e ».
    """
    ranked = score_intents(text, has_device)
    (best_name, best), (_, second) = ranked[0], ranked[1]
    # La salutation seule ne gagne que si aucune vraie question n'est posée.
    if best_name == "salutation" and second >= MIN_SCORE:
        best_name, best, second = ranked[1][0], ranked[1][1], ranked[2][1]
    if best < MIN_SCORE:
        return IntentScore(UNKNOWN, best, 0.0)
    strength = min(1.0, best / 5.0)
    margin = (best - second) / best
    return IntentScore(best_name, best, round(0.5 * strength + 0.5 * margin, 2))
