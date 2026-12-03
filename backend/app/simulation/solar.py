from datetime import datetime

import numpy as np

from ..config import PV_PEAK_W, PV_SYSTEM_EFFICIENCY, SEED


_WEATHER_TARGETS = {"sunny": 0.05, "variable": 0.4, "cloudy": 0.8}


def clear_sky_w(ts: datetime) -> float:
    """Estime la puissance solaire sans nuages selon la saison et l'heure."""
    day_of_year = ts.timetuple().tm_yday
    daylight_hours = 12 + 2.4 * np.sin(2 * np.pi * (day_of_year - 80) / 365)
    hour = ts.hour + ts.minute / 60 + ts.second / 3600
    solar_noon = 12.5
    sunrise = solar_noon - daylight_hours / 2
    progression = (hour - sunrise) / daylight_hours
    if not 0 < progression < 1:
        return 0.0
    season = 0.8 + 0.2 * np.sin(2 * np.pi * (day_of_year - 80) / 365)
    return float(
        PV_PEAK_W
        * PV_SYSTEM_EFFICIENCY
        * season
        * np.sin(np.pi * progression) ** 1.3
    )


class SolarTwin:
    """Génère un ciel nuageux autocorrélé et une production PV reproductible."""

    def __init__(self) -> None:
        self.rng = np.random.default_rng(SEED * 2000)
        self.cloud_cover = 0.4

    def step(self, ts: datetime, weather: str) -> tuple[float, float]:
        if weather not in _WEATHER_TARGETS:
            raise ValueError(f"Météo inconnue : {weather}")
        target = _WEATHER_TARGETS[weather]
        noise_std = 0.11 if weather == "variable" else 0.025
        self.cloud_cover = float(
            np.clip(
                0.85 * self.cloud_cover
                + 0.15 * target
                + self.rng.normal(0.0, noise_std),
                0.0,
                1.0,
            )
        )
        pv_w = clear_sky_w(ts) * (1 - 0.75 * self.cloud_cover)
        return pv_w, self.cloud_cover
