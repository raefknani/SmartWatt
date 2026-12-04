from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


PROFILE = Literal[
    "fridge",
    "oven",
    "dishwasher",
    "washing_machine",
    "water_heater",
    "tv",
    "lighting",
    "air_conditioner",
    "computer",
    "router",
    "ev_charger",
]


class RoomOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class RoomIn(BaseModel):
    name: str = Field(min_length=1)


class DeviceIn(BaseModel):
    name: str = Field(min_length=1)
    category: str = Field(min_length=1)
    room_id: int | None = None
    plug_id: str | None = Field(default=None, min_length=1)
    nominal_power_w: float = Field(gt=0)
    profile: PROFILE
    is_on: bool = True
    shiftable: bool = False
    max_power_w: float | None = Field(default=None, gt=0)


class DeviceOut(BaseModel):
    id: int
    name: str
    category: str
    room_id: int | None
    room_name: str | None
    plug_id: str
    nominal_power_w: float
    profile: PROFILE
    is_on: bool
    shiftable: bool
    max_power_w: float | None
    power_w: float = 0
    energy_today_kwh: float = 0


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ts: datetime
    type: Literal["house_threshold", "device_threshold", "battery_low"]
    severity: Literal["warning", "critical"]
    message: str
    device_id: int | None
    value_w: float
    threshold_w: float
    culprits: str
    acknowledged: bool


class HouseThresholdIn(BaseModel):
    house_max_power_w: float = Field(gt=0)


class ScenarioIn(BaseModel):
    scenario: Literal[
        "normal",
        "sunny",
        "cloudy",
        "night",
        "battery_low",
        "battery_full",
        "surplus",
        "high_load",
    ]


class TariffSettings(BaseModel):
    tariff_eur_kwh: float = Field(ge=0, le=10)
    export_credit_eur_kwh: float = Field(ge=0, le=10)
    grid_co2_kg_kwh: float = Field(ge=0, le=5)
