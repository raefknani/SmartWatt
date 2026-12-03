from collections import defaultdict
from datetime import datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import Device, DeviceMeasurement, Room
from ..schemas import DeviceIn, DeviceOut, RoomIn, RoomOut
from ..services import period_bounds
from ..simulation.engine import engine as simulation_engine
from .deps import get_db

router = APIRouter()


def _sim_time() -> datetime:
    if simulation_engine.sim_time is None:
        raise HTTPException(status_code=503, detail="Simulation non initialisée.")
    return simulation_engine.sim_time


def _device_out(db: Session, device: Device) -> dict:
    sim_time = _sim_time()
    start, end = period_bounds(sim_time, "today")
    energy_wh = db.scalar(
        select(func.sum(DeviceMeasurement.energy_wh)).where(
            DeviceMeasurement.device_id == device.id,
            DeviceMeasurement.ts > start,
            DeviceMeasurement.ts <= end,
        )
    )
    live_devices = simulation_engine.latest.devices if simulation_engine.latest else []
    live_device = next(
        (item for item in live_devices if item["id"] == device.id),
        None,
    )
    return {
        "id": device.id,
        "name": device.name,
        "category": device.category,
        "room_id": device.room_id,
        "room_name": device.room.name if device.room else None,
        "plug_id": device.plug_id,
        "nominal_power_w": device.nominal_power_w,
        "profile": device.profile,
        "is_on": device.is_on,
        "shiftable": device.shiftable,
        "max_power_w": device.max_power_w,
        "power_w": live_device["power_w"] if live_device else 0.0,
        "energy_today_kwh": float(energy_wh or 0) / 1000,
    }


def _validate_room(db: Session, room_id: int | None) -> None:
    if room_id is not None and db.get(Room, room_id) is None:
        raise HTTPException(status_code=400, detail="La pièce indiquée n'existe pas.")


def _generate_plug_id(db: Session) -> str:
    occupied = set(db.scalars(select(Device.plug_id)))
    index = 1
    while f"PLUG-{index:03d}" in occupied:
        index += 1
    return f"PLUG-{index:03d}"


@router.get("/rooms", response_model=list[RoomOut])
def list_rooms(db: Session = Depends(get_db)) -> list[Room]:
    return list(db.scalars(select(Room).order_by(Room.id)))


@router.post("/rooms", response_model=RoomOut, status_code=status.HTTP_201_CREATED)
def create_room(data: RoomIn, db: Session = Depends(get_db)) -> Room:
    if db.scalar(select(Room.id).where(Room.name == data.name)) is not None:
        raise HTTPException(status_code=409, detail="Une pièce porte déjà ce nom.")
    room = Room(name=data.name)
    db.add(room)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Une pièce porte déjà ce nom.")
    db.refresh(room)
    return room


@router.get("/devices", response_model=list[DeviceOut])
def list_devices(
    room_id: int | None = None,
    category: str | None = None,
    db: Session = Depends(get_db),
) -> list[dict]:
    query = select(Device).order_by(Device.id)
    if room_id is not None:
        query = query.where(Device.room_id == room_id)
    if category is not None:
        query = query.where(Device.category == category)
    return [_device_out(db, device) for device in db.scalars(query)]


@router.get("/devices/{device_id}", response_model=DeviceOut)
def get_device(device_id: int, db: Session = Depends(get_db)) -> dict:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Appareil introuvable.")
    return _device_out(db, device)


@router.post("/devices", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
def create_device(data: DeviceIn, db: Session = Depends(get_db)) -> dict:
    _validate_room(db, data.room_id)
    values = data.model_dump()
    plug_id = values["plug_id"] or _generate_plug_id(db)
    if db.scalar(select(Device.id).where(Device.plug_id == plug_id)) is not None:
        raise HTTPException(status_code=409, detail="Cette prise est déjà utilisée.")
    values["plug_id"] = plug_id
    device = Device(**values)
    db.add(device)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Cette prise est déjà utilisée.")
    db.refresh(device)
    return _device_out(db, device)


@router.put("/devices/{device_id}", response_model=DeviceOut)
def update_device(
    device_id: int,
    data: DeviceIn,
    db: Session = Depends(get_db),
) -> dict:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Appareil introuvable.")
    _validate_room(db, data.room_id)
    values = data.model_dump()
    plug_id = values["plug_id"] or device.plug_id
    duplicate = db.scalar(
        select(Device.id).where(Device.plug_id == plug_id, Device.id != device_id)
    )
    if duplicate is not None:
        raise HTTPException(status_code=409, detail="Cette prise est déjà utilisée.")
    values["plug_id"] = plug_id
    for field, value in values.items():
        setattr(device, field, value)
    db.commit()
    db.refresh(device)
    return _device_out(db, device)


@router.delete("/devices/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_device(device_id: int, db: Session = Depends(get_db)) -> Response:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Appareil introuvable.")
    db.delete(device)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/devices/{device_id}/toggle", response_model=DeviceOut)
def toggle_device(device_id: int, db: Session = Depends(get_db)) -> dict:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Appareil introuvable.")
    device.is_on = not device.is_on
    db.commit()
    db.refresh(device)
    return _device_out(db, device)


@router.post("/devices/{device_id}/inject-anomaly")
def inject_device_anomaly(
    device_id: int,
    minutes: float = Query(default=120, gt=0),
    db: Session = Depends(get_db),
) -> dict[str, int | float]:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Appareil introuvable.")
    simulation_engine.inject_anomaly(device, minutes)
    return {"device_id": device_id, "minutes": minutes}


@router.get("/devices/{device_id}/history")
def device_history(
    device_id: int,
    period: str = Query(pattern="^(day|week)$"),
    db: Session = Depends(get_db),
) -> dict:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Appareil introuvable.")
    sim_time = _sim_time()
    point_start = sim_time - (timedelta(days=1) if period == "day" else timedelta(days=7))
    rows = list(
        db.execute(
            select(DeviceMeasurement.ts, DeviceMeasurement.power_w)
            .where(
                DeviceMeasurement.device_id == device_id,
                DeviceMeasurement.ts > point_start,
                DeviceMeasurement.ts <= sim_time,
            )
            .order_by(DeviceMeasurement.ts)
        )
    )
    if period == "week":
        hourly: dict[datetime, list[float]] = defaultdict(list)
        for ts, power_w in rows:
            hourly[ts.replace(minute=0, second=0, microsecond=0)].append(power_w)
        points = [
            {"ts": ts, "power_w": sum(values) / len(values)}
            for ts, values in sorted(hourly.items())
        ]
    else:
        points = [{"ts": ts, "power_w": power_w} for ts, power_w in rows]

    daily_start = sim_time.date() - timedelta(days=6)
    daily_rows = db.execute(
        select(DeviceMeasurement.ts, DeviceMeasurement.energy_wh).where(
            DeviceMeasurement.device_id == device_id,
            DeviceMeasurement.ts >= datetime.combine(daily_start, time.min),
            DeviceMeasurement.ts <= sim_time,
        )
    )
    daily_energy: dict[str, float] = defaultdict(float)
    for ts, energy_wh in daily_rows:
        daily_energy[ts.date().isoformat()] += energy_wh / 1000
    daily = [
        {
            "date": (daily_start + timedelta(days=offset)).isoformat(),
            "energy_kwh": daily_energy.get(
                (daily_start + timedelta(days=offset)).isoformat(),
                0.0,
            ),
        }
        for offset in range(7)
    ]
    return {
        "device_id": device.id,
        "name": device.name,
        "period": period,
        "points": points,
        "daily": daily,
    }
