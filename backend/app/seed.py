from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import DEFAULT_HOUSE_MAX_POWER_W
from .models import Device, Room, Setting


ROOMS = ["Cuisine", "Salon", "Buanderie", "Chambre", "Bureau", "Garage"]

DEVICES = [
    ("Réfrigérateur", "Froid", "Cuisine", 150, "fridge", False, None),
    ("Four électrique", "Cuisson", "Cuisine", 2200, "oven", False, None),
    ("Lave-vaisselle", "Lavage", "Cuisine", 1800, "dishwasher", True, None),
    ("Lave-linge", "Lavage", "Buanderie", 2000, "washing_machine", True, None),
    ("Chauffe-eau", "Eau chaude", "Buanderie", 2000, "water_heater", True, None),
    ("Téléviseur", "Multimédia", "Salon", 120, "tv", False, None),
    ("Éclairage", "Éclairage", "Salon", 250, "lighting", False, None),
    ("Climatiseur", "Confort", "Chambre", 1500, "air_conditioner", False, None),
    ("Ordinateur", "Multimédia", "Bureau", 180, "computer", False, None),
    ("Box internet", "Multimédia", "Bureau", 15, "router", False, None),
    ("Borne de recharge VE", "Mobilité", "Garage", 3700, "ev_charger", True, 4000),
]


def seed_database(db: Session) -> None:
    """Initialise les pièces, appareils et seuil par défaut uniquement sur base vide."""
    if db.scalar(select(Room.id).limit(1)) is not None:
        return

    rooms = {name: Room(name=name) for name in ROOMS}
    db.add_all(rooms.values())
    db.flush()

    for index, (name, category, room_name, nominal, profile, shiftable, max_power) in enumerate(
        DEVICES,
        start=1,
    ):
        db.add(
            Device(
                name=name,
                category=category,
                room_id=rooms[room_name].id,
                plug_id=f"PLUG-{index:03d}",
                nominal_power_w=nominal,
                profile=profile,
                is_on=True,
                shiftable=shiftable,
                max_power_w=max_power,
            )
        )

    existing = db.get(Setting, "house_max_power_w")
    if existing is None:
        db.add(
            Setting(
                key="house_max_power_w",
                value=str(DEFAULT_HOUSE_MAX_POWER_W),
            )
        )
    db.commit()
