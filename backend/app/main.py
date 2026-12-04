import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import CORS_ORIGINS, TICK_SECONDS
from .database import Base, SessionLocal, engine
from . import models  # noqa: F401
from .seed import seed_database
from .simulation.engine import engine as simulation_engine
from .api import alerts, chat, devices, energy, settings, simulation, voice

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    await asyncio.to_thread(_initialize_simulation)
    task = asyncio.create_task(_simulation_loop())
    app.state.simulation_task = task
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


def _initialize_simulation() -> None:
    with SessionLocal() as db:
        simulation_engine.initialize(db)


def _tick_simulation() -> None:
    with SessionLocal() as db:
        simulation_engine.tick(db)


async def _simulation_loop() -> None:
    while True:
        await asyncio.sleep(TICK_SECONDS)
        try:
            await asyncio.to_thread(_tick_simulation)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Erreur pendant le tick de simulation")


app = FastAPI(
    title="SmartWatt API",
    description="API du jumeau numérique SmartWatt",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(devices.router, prefix="/api")
app.include_router(energy.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(simulation.router, prefix="/api")
app.include_router(settings.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(voice.router, prefix="/api")


@app.get("/api/health")
def health() -> dict:
    sim_time = simulation_engine.sim_time
    return {
        "status": "ok",
        "sim_time": sim_time.isoformat() if sim_time else None,
    }


