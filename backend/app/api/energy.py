import asyncio
import json
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import SIM_MINUTES_PER_TICK
from ..models import Device, DeviceMeasurement, EnergySnapshot, Setting
from ..schemas import HouseThresholdIn
from ..services import (
    calculate_totals,
    energy_by_device_measurements,
    period_bounds,
)
from ..simulation.engine import engine as simulation_engine
from .deps import get_db

router = APIRouter()


def _sim_time() -> datetime:
    if simulation_engine.sim_time is None:
        raise HTTPException(status_code=503, detail="Simulation non initialisée.")
    return simulation_engine.sim_time


@router.get("/energy/live")
def energy_live() -> dict:
    if simulation_engine.latest is None:
        raise HTTPException(status_code=503, detail="Simulation non initialisée.")
    return jsonable_encoder(simulation_engine.latest)


@router.get("/thresholds")
def get_thresholds(db: Session = Depends(get_db)) -> dict[str, float]:
    from ..config import DEFAULT_HOUSE_MAX_POWER_W

    setting = db.get(Setting, "house_max_power_w")
    return {
        "house_max_power_w": (
            float(setting.value) if setting else DEFAULT_HOUSE_MAX_POWER_W
        )
    }


@router.put("/thresholds")
def update_thresholds(
    data: HouseThresholdIn,
    db: Session = Depends(get_db),
) -> dict[str, float]:
    setting = db.get(Setting, "house_max_power_w")
    if setting is None:
        setting = Setting(key="house_max_power_w", value=str(data.house_max_power_w))
        db.add(setting)
    else:
        setting.value = str(data.house_max_power_w)
    db.commit()
    return {"house_max_power_w": data.house_max_power_w}


@router.get("/stream")
async def stream_live(request: Request) -> StreamingResponse:
    async def events():
        last_version = -1
        while not await request.is_disconnected():
            state = simulation_engine.latest
            version = simulation_engine.version
            if state is not None and version != last_version:
                body = json.dumps(jsonable_encoder(state), ensure_ascii=False)
                yield f"data: {body}\n\n"
                last_version = version
            await asyncio.sleep(0.2)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/energy/history")
def energy_history(
    period: Literal["day", "week", "month"],
    db: Session = Depends(get_db),
) -> dict:
    sim_time = _sim_time()
    duration = {
        "day": timedelta(days=1),
        "week": timedelta(days=7),
        "month": timedelta(days=30),
    }[period]
    start = sim_time - duration
    rows = list(
        db.execute(
            select(
                EnergySnapshot.ts,
                EnergySnapshot.pv_w,
                EnergySnapshot.load_w,
                EnergySnapshot.battery_w,
                EnergySnapshot.grid_import_w,
                EnergySnapshot.grid_export_w,
                EnergySnapshot.soc_pct,
            )
            .where(EnergySnapshot.ts > start, EnergySnapshot.ts <= sim_time)
            .order_by(EnergySnapshot.ts)
        )
    )
    if period == "day":
        points = [
            {
                "ts": row.ts,
                "pv_w": row.pv_w,
                "load_w": row.load_w,
                "battery_w": row.battery_w,
                "grid_import_w": row.grid_import_w,
                "grid_export_w": row.grid_export_w,
                "soc_pct": row.soc_pct,
            }
            for row in rows
        ]
    else:
        grouped: dict[datetime, list[tuple[float, ...]]] = defaultdict(list)
        for row in rows:
            if period == "week":
                key = row.ts.replace(minute=0, second=0, microsecond=0)
            else:
                key = row.ts.replace(hour=0, minute=0, second=0, microsecond=0)
            grouped[key].append(
                (
                    row.pv_w,
                    row.load_w,
                    row.battery_w,
                    row.grid_import_w,
                    row.grid_export_w,
                    row.soc_pct,
                )
            )
        points = []
        for ts, values in sorted(grouped.items()):
            averages = [
                sum(sample[index] for sample in values) / len(values)
                for index in range(6)
            ]
            points.append(
                {
                    "ts": ts,
                    "pv_w": averages[0],
                    "load_w": averages[1],
                    "battery_w": averages[2],
                    "grid_import_w": averages[3],
                    "grid_export_w": averages[4],
                    "soc_pct": averages[5],
                }
            )
    return {"period": period, "points": points}


@router.get("/energy/summary")
def energy_summary(
    period: Literal["today", "yesterday", "week", "month"],
    db: Session = Depends(get_db),
) -> dict:
    sim_time = _sim_time()
    start, end = period_bounds(sim_time, period)
    snapshots = list(
        db.scalars(
            select(EnergySnapshot).where(
                EnergySnapshot.ts > start,
                EnergySnapshot.ts <= end,
            )
        )
    )
    measurements = list(
        db.execute(
            select(DeviceMeasurement.device_id, DeviceMeasurement.energy_wh).where(
                DeviceMeasurement.ts > start,
                DeviceMeasurement.ts <= end,
            )
        )
    )
    consumption_kwh = sum(energy_wh for _, energy_wh in measurements) / 1000
    step_hours = SIM_MINUTES_PER_TICK / 60
    production_kwh = sum(snapshot.pv_w for snapshot in snapshots) * step_hours / 1000
    import_kwh = sum(snapshot.grid_import_w for snapshot in snapshots) * step_hours / 1000
    export_kwh = sum(snapshot.grid_export_w for snapshot in snapshots) * step_hours / 1000
    battery_charge_kwh = (
        sum(max(snapshot.battery_w, 0) for snapshot in snapshots) * step_hours / 1000
    )
    battery_discharge_kwh = (
        sum(max(-snapshot.battery_w, 0) for snapshot in snapshots)
        * step_hours
        / 1000
    )
    totals = calculate_totals(
        consumption_kwh,
        production_kwh,
        import_kwh,
        export_kwh,
        battery_charge_kwh,
        battery_discharge_kwh,
    )
    device_energy = energy_by_device_measurements(measurements)
    devices = list(
        db.execute(
            select(Device.id, Device.name).where(Device.id.in_(device_energy))
        )
    ) if device_energy else []
    return {
        "period": period,
        "start": start,
        "end": end,
        **totals,
        "devices": [
            {
                "device_id": device_id,
                "name": name,
                "energy_kwh": device_energy[device_id],
            }
            for device_id, name in devices
        ],
    }
