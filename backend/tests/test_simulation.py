from datetime import datetime

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.database import Base
from app.models import Device, DeviceMeasurement, EnergySnapshot
from app.seed import seed_database
from app.simulation.devices import DeviceTwin
from app.simulation.engine import SimulationEngine
from app.simulation.solar import SolarTwin, clear_sky_w


def test_device_twins_are_deterministic_and_relay_off_is_zero():
    ts = datetime(2026, 6, 1, 14)
    first = DeviceTwin(device_id=1, nominal_power_w=150, profile="fridge")
    second = DeviceTwin(device_id=1, nominal_power_w=150, profile="fridge")

    first_values = [first.step(ts, 5, True) for _ in range(12)]
    second_values = [second.step(ts, 5, True) for _ in range(12)]

    assert first_values == second_values
    assert first.step(ts, 5, False) == 0


def test_solar_production_is_zero_at_night_and_cloud_state_is_reproducible():
    night = datetime(2026, 6, 1, 0)
    noon = datetime(2026, 6, 1, 12, 30)
    first = SolarTwin()
    second = SolarTwin()

    assert clear_sky_w(night) == 0
    assert clear_sky_w(noon) > 0
    assert first.step(noon, "sunny") == second.step(noon, "sunny")


def test_engine_backfills_and_ticks_with_five_minute_intervals(tmp_path, monkeypatch):
    from app.simulation import engine as engine_module

    monkeypatch.setattr(engine_module, "BACKFILL_DAYS", 1)
    db_engine = create_engine(f"sqlite:///{tmp_path / 'simulation.db'}")
    Base.metadata.create_all(bind=db_engine)

    with Session(db_engine) as db:
        seed_database(db)
        simulation = SimulationEngine()
        simulation.initialize(db)

        assert db.scalar(select(func.count()).select_from(EnergySnapshot)) == 288
        assert db.scalar(select(func.count()).select_from(DeviceMeasurement)) == 288 * 11
        assert simulation.latest is not None
        assert simulation.latest.ts == simulation.sim_time

        previous_time = simulation.sim_time
        live = simulation.tick(db)

        assert previous_time is not None
        assert (live.ts - previous_time).total_seconds() == 5 * 60
        assert live.load_w == sum(device["power_w"] for device in live.devices)
        assert db.scalar(select(func.count()).select_from(EnergySnapshot)) == 289

    db_engine.dispose()
