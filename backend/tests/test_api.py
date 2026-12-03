import importlib

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api import alerts, devices, energy, simulation as simulation_api
from app.api.deps import get_db
from app.database import Base
from app.seed import seed_database
from app.simulation.engine import SimulationEngine


@pytest.fixture
def api_client(monkeypatch):
    engine_module = importlib.import_module("app.simulation.engine")
    monkeypatch.setattr(engine_module, "BACKFILL_DAYS", 1)

    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(test_engine, "connect")
    def enable_foreign_keys(connection, _record):
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=test_engine)
    with Session(test_engine) as db:
        seed_database(db)
        simulation_engine = SimulationEngine()
        simulation_engine.initialize(db)

    def override_get_db():
        with Session(test_engine) as db:
            yield db

    app = FastAPI()
    app.include_router(devices.router, prefix="/api")
    app.include_router(energy.router, prefix="/api")
    app.include_router(alerts.router, prefix="/api")
    app.include_router(simulation_api.router, prefix="/api")
    app.dependency_overrides[get_db] = override_get_db

    monkeypatch.setattr(devices, "simulation_engine", simulation_engine)
    monkeypatch.setattr(energy, "simulation_engine", simulation_engine)
    monkeypatch.setattr(alerts, "simulation_engine", simulation_engine)
    monkeypatch.setattr(simulation_api, "simulation_engine", simulation_engine)

    with TestClient(app) as client:
        yield client, test_engine
    test_engine.dispose()


def test_room_and_device_crud_and_history(api_client):
    client, test_engine = api_client
    rooms = client.get("/api/rooms")
    assert rooms.status_code == 200
    assert len(rooms.json()) == 6

    room = client.post("/api/rooms", json={"name": "Atelier"})
    assert room.status_code == 201
    assert client.post("/api/rooms", json={"name": "Atelier"}).status_code == 409

    payload = {
        "name": "Prise de test",
        "category": "Test",
        "room_id": room.json()["id"],
        "nominal_power_w": 100,
        "profile": "router",
        "is_on": True,
        "shiftable": False,
    }
    created = client.post("/api/devices", json=payload)
    assert created.status_code == 201
    device = created.json()
    assert device["plug_id"] == "PLUG-012"
    assert device["room_name"] == "Atelier"

    duplicate = {**payload, "name": "Autre prise", "plug_id": device["plug_id"]}
    assert client.post("/api/devices", json=duplicate).status_code == 409
    unknown_room = {**payload, "room_id": 999}
    assert client.post("/api/devices", json=unknown_room).status_code == 400

    history = client.get(f"/api/devices/{device['id']}/history?period=day")
    assert history.status_code == 200
    assert len(history.json()["daily"]) == 7

    toggled = client.post(f"/api/devices/{device['id']}/toggle")
    assert toggled.json()["is_on"] is False
    assert client.post(
        f"/api/devices/{device['id']}/inject-anomaly?minutes=30"
    ).status_code == 200

    updated = client.put(
        f"/api/devices/{device['id']}",
        json={**payload, "name": "Prise modifiée"},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Prise modifiée"
    assert client.delete(f"/api/devices/{device['id']}").status_code == 204
    assert client.get(f"/api/devices/{device['id']}").status_code == 404

    with Session(test_engine) as db:
        from app.models import DeviceMeasurement
        from sqlalchemy import func, select

        assert db.scalar(
            select(func.count()).select_from(DeviceMeasurement).where(
                DeviceMeasurement.device_id == device["id"]
            )
        ) == 0


def test_energy_history_summary_scenarios_and_overload(api_client):
    client, _ = api_client
    live = client.get("/api/energy/live")
    assert live.status_code == 200
    assert live.json()["ts"]
    assert len(live.json()["devices"]) == 11

    history = client.get("/api/energy/history?period=day")
    assert history.status_code == 200
    assert history.json()["points"]

    summary = client.get("/api/energy/summary?period=today")
    assert summary.status_code == 200
    assert "consumption_kwh" in summary.json()
    assert len(summary.json()["devices"]) == 11

    assert client.put(
        "/api/thresholds",
        json={"house_max_power_w": 6000},
    ).json()["house_max_power_w"] == 6000
    assert client.get("/api/thresholds").json()["house_max_power_w"] == 6000

    overload = client.post("/api/alerts/simulate-overload")
    assert overload.status_code == 200
    assert overload.json()["live"]["overload"] is True
    assert overload.json()["alert"]["severity"] == "critical"
    assert overload.json()["alert"]["culprits"]
    assert client.get("/api/alerts?active_only=true").json()

    assert client.post("/api/alerts/ack-all").status_code == 200
    assert client.get("/api/alerts?active_only=true").json() == []

    for scenario in (
        "normal",
        "sunny",
        "cloudy",
        "night",
        "battery_low",
        "battery_full",
        "surplus",
        "high_load",
    ):
        response = client.post("/api/simulation/scenario", json={"scenario": scenario})
        assert response.status_code == 200
        assert response.json()["scenario"] == scenario
