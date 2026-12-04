"""Tests du chatbot SmartWatt.

Base de test : SQLite en mémoire, graine fixe (SEED=42), horloge du backfill
figée au 04/12/2026 12:00 et 8 jours d'historique simulé (profils sur 7 jours).
La base « modèle » est construite une seule fois puis copiée pour chaque test.
"""
import importlib
import re
from datetime import datetime

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api import alerts, chat, devices, energy, settings, simulation as simulation_api
from app.api.deps import get_db
from app.chatbot.grounding import SOURCE_RE, ungrounded_numbers
from app.database import Base
from app.models import DeviceMeasurement, EnergySnapshot
from app.seed import seed_database
from app.simulation.engine import SimulationEngine

FIXED_NOW = datetime(2026, 12, 4, 12, 0)


class _FrozenDatetime(datetime):
    @classmethod
    def now(cls, tz=None):  # noqa: ARG003
        return FIXED_NOW


def _memory_engine():
    return create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )


@pytest.fixture(scope="session")
def template_engine():
    patch = pytest.MonkeyPatch()
    engine_module = importlib.import_module("app.simulation.engine")
    patch.setattr(engine_module, "BACKFILL_DAYS", 8)
    patch.setattr(engine_module, "datetime", _FrozenDatetime)
    template = _memory_engine()
    Base.metadata.create_all(bind=template)
    with Session(template) as db:
        seed_database(db)
        SimulationEngine().initialize(db)
    patch.undo()
    yield template
    template.dispose()


@pytest.fixture
def chat_client(template_engine, monkeypatch):
    test_engine = _memory_engine()
    source = template_engine.raw_connection()
    target = test_engine.raw_connection()
    source.driver_connection.backup(target.driver_connection)

    simulation_engine = SimulationEngine()
    with Session(test_engine) as db:
        simulation_engine.initialize(db)

    def override_get_db():
        with Session(test_engine) as db:
            yield db

    app = FastAPI()
    for module in (devices, energy, alerts, simulation_api, settings, chat):
        app.include_router(module.router, prefix="/api")
        if hasattr(module, "simulation_engine"):
            monkeypatch.setattr(module, "simulation_engine", simulation_engine)
    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        yield client, test_engine, simulation_engine
    test_engine.dispose()


def ask(client, message, history=None):
    response = client.post("/api/chat", json={"message": message, "history": history or []})
    assert response.status_code == 200, response.text
    return response.json()


def assert_honest(body):
    """Chaque nombre de la réponse doit provenir de `data`."""
    assert ungrounded_numbers(body["answer"], body["data"]) == [], body["answer"]


# --------------------------------------------------------------- reconnaissance
INTENT_CASES = [
    ("Quelle est ma consommation totale ?", "consommation_totale"),
    ("J'ai consommé combien hier ?", "consommation_totale"),
    ("j ai consome combien cette semaine", "consommation_totale"),
    ("Quel appareil consomme le plus aujourd'hui ?", "top_appareil"),
    ("quels sont les appareils les plus gourmands cette semaine", "top_appareil"),
    ("Combien mes panneaux ont-ils produit ?", "production_solaire"),
    ("quelle est ma production solaire hier", "production_solaire"),
    ("Qu'est-ce qui se passe maintenant ?", "etat_instantane"),
    ("quelle est la situation actuellement", "etat_instantane"),
    ("Combien consomme le frigo ?", "conso_appareil"),
    ("quelle est la puissance du refrigirateur", "conso_appareil"),
    ("Combien consomme le chauffe-eau cette semaine ?", "conso_appareil"),
    ("Est-ce le bon moment pour lancer la machine à laver ?", "bon_moment"),
    ("est ce le bon moment pour lancer la machine a laver", "bon_moment"),
    ("Quand lancer le lave-vaisselle ?", "bon_moment"),
    ("Quels appareils consomment anormalement ?", "anomalies"),
    ("y a t il une anomalie", "anomalies"),
    ("Quel est l'état de ma batterie ?", "batterie"),
    ("la baterie est chargee a combien", "batterie"),
    ("Y a-t-il des alertes ?", "alertes"),
    ("est ce que j ai des alarmes en cours", "alertes"),
    ("Pourquoi ai-je une alerte ?", "alertes"),
    ("Quels appareils ont causé la surcharge ?", "alertes"),
    ("Combien ai-je consommé cette semaine ?", "consommation_totale"),
    ("Comment réduire ma facture ?", "reduire_facture"),
    ("des conseils pour economiser", "reduire_facture"),
    ("Combien m'a coûté l'électricité ce mois-ci ?", "cout"),
    ("combien j ai paye hier", "cout"),
    ("Bonjour", "salutation"),
    ("salut !", "salutation"),
    ("Que sais-tu faire ?", "aide"),
    ("aide", "aide"),
    ("Quel temps fera-t-il demain à Paris ?", "inconnu"),
    ("Donne-moi une recette de crêpes", "inconnu"),
]


@pytest.mark.parametrize(("message", "intent"), INTENT_CASES)
def test_intent_recognition(chat_client, message, intent):
    client, _, _ = chat_client
    assert ask(client, message)["intent"] == intent


def test_entities_period_and_fuzzy_device(chat_client):
    client, _, _ = chat_client
    body = ask(client, "combien consomme le frigo hier")
    assert body["entities"]["period"] == "yesterday"
    assert body["entities"]["device_name"] == "Réfrigérateur"
    body = ask(client, "est ce le bon moment pour lancer la machine a laver")
    assert body["entities"]["device_name"] == "Lave-linge"
    assert ask(client, "Quelle est ma consommation ?")["entities"]["period"] == "today"


# ------------------------------------------------------------------- honnêteté
HONESTY_QUESTIONS = [
    "Quelle est ma consommation totale ?",
    "Combien je consomme maintenant ?",
    "J'ai consommé combien hier ?",
    "Quel appareil consomme le plus aujourd'hui ?",
    "Quel appareil consomme le plus cette semaine ?",
    "Combien mes panneaux ont-ils produit ?",
    "Qu'est-ce qui se passe maintenant ?",
    "Combien consomme le frigo ?",
    "Combien consomme le chauffe-eau ce mois-ci ?",
    "Est-ce le bon moment pour lancer la machine à laver ?",
    "Est-ce le bon moment pour lancer le four ?",
    "Est-ce le bon moment ?",
    "Quels appareils consomment anormalement ?",
    "Quel est l'état de ma batterie ?",
    "Y a-t-il des alertes ?",
    "Comment réduire ma facture ?",
    "Comment réduire ma facture cette semaine ?",
    "Combien m'a coûté l'électricité ce mois-ci ?",
    "Bonjour",
    "Que sais-tu faire ?",
]


def test_every_number_comes_from_tool_data(chat_client):
    client, _, sim = chat_client
    # Des alertes avec responsables, pour que la réponse « alertes » contienne des chiffres.
    assert client.post("/api/alerts/simulate-overload").status_code == 200
    for question in HONESTY_QUESTIONS:
        body = ask(client, question)
        assert_honest(body)
        if body["sources"]["tools"]:
            stamp = datetime.fromisoformat(body["sources"]["sim_time"])
            assert f"(Données simulées au {stamp:%d/%m} à {stamp:%H:%M})" in body["answer"]
            assert stamp == sim.sim_time


def test_alert_answer_lists_culprits(chat_client):
    client, _, _ = chat_client
    client.post("/api/alerts/simulate-overload")
    body = ask(client, "Y a-t-il des alertes ?")
    assert body["data"]["count"] >= 1
    assert "Responsables" in body["answer"]
    assert_honest(body)


def test_top_device_matches_summary(chat_client):
    client, _, _ = chat_client
    body = ask(client, "Quel appareil consomme le plus aujourd'hui ?")
    summary = client.get("/api/energy/summary?period=today").json()
    expected = max(summary["devices"], key=lambda item: item["energy_kwh"])
    assert body["data"]["ranking"][0]["device_id"] == expected["device_id"]
    assert body["data"]["ranking"][0]["energy_kwh"] == pytest.approx(expected["energy_kwh"])
    assert body["data"]["total_kwh"] == pytest.approx(summary["consumption_kwh"])


# ------------------------------------------------------------ cas de repli
def test_off_topic_question_has_no_number(chat_client):
    client, _, _ = chat_client
    body = ask(client, "Qui a gagné la coupe du monde 2018 ?")
    assert body["intent"] == "inconnu"
    assert re.search(r"\d", body["answer"]) is None
    assert len(body["suggestions"]) == 3
    assert body["sources"]["tools"] == []


def test_unknown_device_gives_clear_message(chat_client):
    client, _, _ = chat_client
    body = ask(client, "Combien consomme la piscine ?")
    assert body["intent"] == "conso_appareil"
    assert body["data"]["device_id"] is None
    assert "piscine" in body["answer"]
    assert "Appareils connus" in body["answer"]
    assert re.search(r"\d", body["answer"]) is None


def test_period_without_data_says_so(chat_client):
    client, test_engine, sim = chat_client
    today_start = sim.sim_time.replace(hour=0, minute=0)
    with Session(test_engine) as db:
        db.execute(delete(DeviceMeasurement).where(DeviceMeasurement.ts <= today_start))
        db.execute(delete(EnergySnapshot).where(EnergySnapshot.ts <= today_start))
        db.commit()
    for question in ("J'ai consommé combien hier ?", "Combien m'a coûté l'électricité hier ?",
                     "Combien consomme le frigo hier ?"):
        body = ask(client, question)
        assert body["data"]["has_data"] is False
        assert "aucune" in body["answer"].lower()
        text = SOURCE_RE.sub("", body["answer"])
        assert not re.search(r"\b0(,0+)? kWh", text), body["answer"]


def test_best_moment_at_night_says_no_and_proposes_noon(chat_client):
    client, _, _ = chat_client
    assert client.post("/api/simulation/scenario", json={"scenario": "night"}).status_code == 200
    body = ask(client, "Est-ce le bon moment pour lancer le lave-linge ?")
    data = body["data"]
    assert data["night"] is True
    assert data["verdict"] == "non"
    assert body["answer"].startswith("Non")
    assert data["best_slot"] is not None
    assert data["best_slot"]["day"] == "tomorrow"
    assert 10 <= data["best_slot"]["hour"] <= 14
    assert "Meilleur créneau" in body["answer"]
    assert_honest(body)


def test_injected_anomaly_is_detected(chat_client):
    client, test_engine, sim = chat_client
    tv = next(d for d in client.get("/api/devices").json() if d["profile"] == "tv")
    assert client.post(f"/api/devices/{tv['id']}/inject-anomaly?minutes=60").status_code == 200
    with Session(test_engine) as db:
        sim.tick(db)  # l'anomalie apparaît dans les mesures au tick suivant
    body = ask(client, "Quels appareils consomment anormalement ?")
    names = [item["name"] for item in body["data"]["anomalies"]]
    assert tv["name"] in names
    assert body["data"]["anomalies"][0]["z_score"] > 3
    assert_honest(body)


# ------------------------------------------------------------- relances
def test_follow_up_reuses_intent_and_device(chat_client):
    client, _, _ = chat_client
    first = ask(client, "Combien consomme le frigo ?")
    history = [
        {"role": "user", "content": "Combien consomme le frigo ?"},
        {"role": "assistant", "content": first["answer"]},
    ]
    body = ask(client, "et hier ?", history)
    assert body["intent"] == "conso_appareil"
    assert body["entities"]["device_name"] == "Réfrigérateur"
    assert body["entities"]["period"] == "yesterday"


def test_follow_up_pronoun_uses_previous_answer(chat_client):
    client, _, _ = chat_client
    first = ask(client, "Quel appareil consomme le plus aujourd'hui ?")
    top_name = first["data"]["ranking"][0]["name"]
    history = [
        {"role": "user", "content": "Quel appareil consomme le plus aujourd'hui ?"},
        {"role": "assistant", "content": first["answer"]},
    ]
    body = ask(client, "Et combien consomme-t-il maintenant ?", history)
    assert body["intent"] == "conso_appareil"
    assert body["entities"]["device_name"] == top_name


# ------------------------------------------------------------- validation & API
@pytest.mark.parametrize("message", ["", "   ", "x" * 501])
def test_invalid_message_returns_422(chat_client, message):
    client, _, _ = chat_client
    assert client.post("/api/chat", json={"message": message}).status_code == 422


def test_history_is_truncated_to_six_messages(chat_client):
    client, _, _ = chat_client
    history = [{"role": "user", "content": "Bonjour"}] * 20
    assert client.post("/api/chat", json={"message": "aide", "history": history}).status_code == 200


def test_suggestions_endpoint(chat_client):
    client, _, _ = chat_client
    body = client.get("/api/chat/suggestions").json()
    assert len(body["suggestions"]) >= 3
    for suggestion in body["suggestions"]:
        assert ask(client, suggestion)["intent"] != "inconnu"


def test_settings_defaults_update_and_cost(chat_client):
    client, _, _ = chat_client
    assert client.get("/api/settings").json() == {
        "tariff_eur_kwh": 0.25,
        "export_credit_eur_kwh": 0.0,
        "grid_co2_kg_kwh": 0.4,
    }
    new = {"tariff_eur_kwh": 0.3, "export_credit_eur_kwh": 0.1, "grid_co2_kg_kwh": 0.05}
    assert client.put("/api/settings", json=new).json() == new
    assert client.get("/api/settings").json() == new
    assert client.put("/api/settings", json={**new, "tariff_eur_kwh": -1}).status_code == 422

    body = ask(client, "Combien m'a coûté l'électricité aujourd'hui ?")
    data = body["data"]
    assert data["tariff_eur_kwh"] == 0.3
    assert data["net_cost_eur"] == pytest.approx(data["import_kwh"] * 0.3 - data["export_kwh"] * 0.1)
    assert "0,3 €/kWh" in body["answer"]
    assert_honest(body)
