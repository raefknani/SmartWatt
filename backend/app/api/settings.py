"""GET/PUT /api/settings : tarifs et facteur carbone stockés côté serveur.

Ils étaient auparavant dans le localStorage du navigateur, donc invisibles pour
le backend (et donc pour le chatbot quand il calcule un coût).
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..schemas import TariffSettings
from ..services import read_tariffs, write_tariffs
from .deps import get_db

router = APIRouter()


@router.get("/settings", response_model=TariffSettings)
def get_settings(db: Session = Depends(get_db)) -> dict[str, float]:
    return read_tariffs(db)


@router.put("/settings", response_model=TariffSettings)
def update_settings(data: TariffSettings, db: Session = Depends(get_db)) -> dict[str, float]:
    return write_tariffs(db, data.model_dump())
