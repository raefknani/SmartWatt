from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from ..models import Alert
from ..schemas import AlertOut
from ..simulation.engine import engine as simulation_engine
from .deps import get_db

router = APIRouter()


def _alert_out(alert: Alert) -> dict:
    return AlertOut.model_validate(alert).model_dump(mode="json")


def _refresh_active_alert_flag(db: Session) -> None:
    if simulation_engine.latest is not None:
        simulation_engine.latest.has_active_alerts = (
            db.scalar(
                select(Alert.id)
                .where(Alert.acknowledged.is_(False))
                .limit(1)
            )
            is not None
        )


@router.get("/alerts", response_model=list[AlertOut])
def list_alerts(
    active_only: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> list[Alert]:
    query = select(Alert).order_by(Alert.ts.desc(), Alert.id.desc()).limit(limit)
    if active_only:
        query = query.where(Alert.acknowledged.is_(False))
    return list(db.scalars(query))


@router.post("/alerts/{alert_id}/ack", response_model=AlertOut)
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)) -> dict:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Alerte introuvable.")
    alert.acknowledged = True
    db.commit()
    db.refresh(alert)
    _refresh_active_alert_flag(db)
    return _alert_out(alert)


@router.post("/alerts/ack-all")
def acknowledge_all_alerts(db: Session = Depends(get_db)) -> dict[str, int]:
    result = db.execute(
        update(Alert)
        .where(Alert.acknowledged.is_(False))
        .values(acknowledged=True)
    )
    db.commit()
    _refresh_active_alert_flag(db)
    return {"acknowledged": result.rowcount or 0}


@router.post("/alerts/simulate-overload")
def simulate_overload(db: Session = Depends(get_db)) -> dict:
    live, alert = simulation_engine.simulate_overload(db)
    return {
        "live": jsonable_encoder(live),
        "alert": _alert_out(alert),
    }
