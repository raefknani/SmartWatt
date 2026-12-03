from dataclasses import dataclass
from datetime import date, datetime

import numpy as np

from ..config import SEED


_PROGRAMS = {
    "washing_machine": {
        "windows": ((9, 12), (17, 20)),
        "max_starts": 1,
        "phases": ((15, 1.0), (40, 0.12), (15, 0.25)),
    },
    "dishwasher": {
        "windows": ((13, 15), (20, 22)),
        "max_starts": 1,
        "phases": ((20, 1.0), (50, 0.08), (20, 0.85)),
    },
    "oven": {
        "windows": ((11.5, 13), (18.5, 20)),
        "max_starts": 2,
        "phases": ((15, 1.0), (30, 0.55)),
    },
    "water_heater": {
        "windows": ((6, 8), (19, 22)),
        "max_starts": 2,
        "phases": ((60, 1.0),),
    },
    "ev_charger": {
        "windows": ((18, 21),),
        "max_starts": 1,
        "phases": ((150, 1.0),),
    },
    "air_conditioner": {
        "windows": ((13, 17),),
        "max_starts": 1,
        "phases": ((120, 0.8),),
    },
}

_PRESENCE = {
    "tv": (((7, 8.5), (18.5, 23.5)), 0.08, 0.9),
    "lighting": (((6, 8), (18, 23.5)), 0.0, 1.0),
    "computer": (((9, 12.5), (14, 18)), 0.05, 0.85),
}


@dataclass(frozen=True)
class _Phase:
    minutes: float
    fraction: float


class DeviceTwin:
    """Jumeau déterministe d'un appareil raccordé à une prise intelligente."""

    def __init__(
        self,
        device_id: int,
        nominal_power_w: float,
        profile: str,
    ) -> None:
        self.device_id = device_id
        self.nominal_power_w = nominal_power_w
        self.profile = profile
        self.rng = np.random.default_rng(SEED * 1000 + device_id)
        self.program: list[_Phase] = []
        self.phase_index = 0
        self.phase_remaining = 0.0
        self.start_count_today = 0
        self._start_day: date | None = None
        self.cycle_position = 0.0
        self._cycle_was_on = False
        self.noise = 0.0
        self.anomaly_minutes_remaining = 0.0

    @property
    def running(self) -> bool:
        return self.phase_index < len(self.program)

    def start_program(self) -> bool:
        config = _PROGRAMS.get(self.profile)
        if config is None or self.running:
            return False
        self.program = [_Phase(minutes, fraction) for minutes, fraction in config["phases"]]
        self.phase_index = 0
        self.phase_remaining = self.program[0].minutes
        return True

    def stop_program(self) -> None:
        self.program = []
        self.phase_index = 0
        self.phase_remaining = 0.0

    def inject_anomaly(self, minutes: float) -> None:
        if minutes <= 0:
            raise ValueError("La durée de l'anomalie doit être positive.")
        self.anomaly_minutes_remaining = max(self.anomaly_minutes_remaining, minutes)

    def _scheduled_start(self, ts: datetime) -> bool:
        config = _PROGRAMS[self.profile]
        today = ts.date()
        if today != self._start_day:
            self._start_day = today
            self.start_count_today = 0

        if self.start_count_today >= config["max_starts"]:
            return False
        hour = ts.hour + ts.minute / 60
        if not any(start <= hour < end for start, end in config["windows"]):
            return False
        if self.rng.random() >= 0.025:
            return False
        self.start_count_today += 1
        return self.start_program()

    def _program_fraction(self, minutes: float) -> float:
        remaining = minutes
        weighted_fraction = 0.0
        while remaining > 0 and self.running:
            elapsed = min(remaining, self.phase_remaining)
            weighted_fraction += elapsed * self.program[self.phase_index].fraction
            remaining -= elapsed
            self.phase_remaining -= elapsed
            if self.phase_remaining <= 1e-9:
                self.phase_index += 1
                if self.running:
                    self.phase_remaining = self.program[self.phase_index].minutes
        return weighted_fraction / minutes

    def _base_fraction(self, ts: datetime, minutes: float) -> tuple[float, bool]:
        if self.profile == "router":
            return 1.0, False

        if self.profile == "fridge":
            afternoon = 13 <= ts.hour < 19
            cycle_length = 45.0 if afternoon else 40.0
            previous_on = self._cycle_was_on
            self.cycle_position = (self.cycle_position + minutes) % cycle_length
            compressor_on = self.cycle_position < 15.0
            started = compressor_on and not previous_on
            self._cycle_was_on = compressor_on
            return (1.0 if compressor_on else 0.04), started

        if self.profile in _PROGRAMS:
            self._scheduled_start(ts)
            if self.running:
                return self._program_fraction(minutes), False
            return 0.02, False

        if self.profile in _PRESENCE:
            windows, standby, active_fraction = _PRESENCE[self.profile]
            hour = ts.hour + ts.minute / 60
            present = any(start <= hour < end for start, end in windows)
            return (active_fraction if present else standby), False

        return 0.0, False

    def step(self, ts: datetime, minutes: float, relay_on: bool) -> float:
        if minutes <= 0:
            raise ValueError("La durée du pas doit être positive.")
        if not relay_on:
            return 0.0

        fraction, compressor_started = self._base_fraction(ts, minutes)
        self.noise = 0.85 * self.noise + float(self.rng.normal(0.0, 0.03))
        power_w = self.nominal_power_w * fraction * max(0.0, 1.0 + self.noise)
        if compressor_started:
            power_w *= 1.6
        if self.rng.random() < 0.003:
            power_w *= 1.35
        if self.anomaly_minutes_remaining > 0:
            power_w = self.nominal_power_w * max(fraction, 1.0) * 2.2
            self.anomaly_minutes_remaining = max(
                0.0,
                self.anomaly_minutes_remaining - minutes,
            )
        return power_w
