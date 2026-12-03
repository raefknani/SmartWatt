from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..config import SIM_MINUTES_PER_TICK, TICK_SECONDS
from ..schemas import ScenarioIn
from ..simulation.engine import engine as simulation_engine
from .deps import get_db

router = APIRouter()


def _simulation_state() -> dict:
    sim_time: datetime | None = simulation_engine.sim_time
    if sim_time is None or simulation_engine.latest is None:
        raise HTTPException(status_code=503, detail="Simulation non initialisée.")
    return {
        "sim_time": sim_time,
        "scenario": simulation_engine.scenario,
        "weather": simulation_engine.weather,
        "tick_seconds": TICK_SECONDS,
        "sim_minutes_per_tick": SIM_MINUTES_PER_TICK,
        "soc_pct": simulation_engine.soc * 100,
    }


@router.get("/simulation/state")
def simulation_state() -> dict:
    return _simulation_state()


@router.post("/simulation/scenario")
def set_scenario(data: ScenarioIn, db: Session = Depends(get_db)) -> dict:
    try:
        simulation_engine.set_scenario(db, data.scenario)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _simulation_state()
