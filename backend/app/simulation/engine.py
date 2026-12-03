import logging
import threading
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

import numpy as np
from sqlalchemy import case, func, insert, select
from sqlalchemy.orm import Session

from ..config import (
    BACKFILL_DAYS,
    DEFAULT_HOUSE_MAX_POWER_W,
    SEED,
    SIM_MINUTES_PER_TICK,
)
from ..models import (
    Alert,
    Device,
    DeviceMeasurement,
    EnergySnapshot,
    Setting,
)
from ..services import period_bounds
from .devices import DeviceTwin
from .energy_balance import Balance, compute_balance
from .solar import SolarTwin

logger = logging.getLogger(__name__)

_BATCH_SIZE = 500
_PROGRAM_DURATIONS = {
    "washing_machine": 70,
    "dishwasher": 90,
    "oven": 45,
    "water_heater": 60,
    "ev_charger": 150,
    "air_conditioner": 120,
}
_WEATHER_TRANSITIONS = {
    "sunny": (("sunny", 0.72), ("variable", 0.23), ("cloudy", 0.05)),
    "variable": (("sunny", 0.25), ("variable", 0.5), ("cloudy", 0.25)),
    "cloudy": (("sunny", 0.08), ("variable", 0.32), ("cloudy", 0.6)),
}


@dataclass
class LiveState:
    ts: datetime
    weather: str
    scenario: str
    pv_w: float
    load_w: float
    battery_w: float
    grid_import_w: float
    grid_export_w: float
    soc_pct: float
    cloud_cover: float
    self_consumption_pct: float
    autonomy_pct: float
    house_max_power_w: float
    overload: bool
    has_active_alerts: bool
    devices: list[dict[str, Any]]
    today: dict[str, float]


class SimulationEngine:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.sim_time: datetime | None = None
        self.soc = 0.5
        self.weather = "variable"
        self.scenario = "normal"
        self.solar = SolarTwin()
        self.device_twins: dict[int, DeviceTwin] = {}
        self.latest: LiveState | None = None
        self.version = 0
        self.forced_runs: list[tuple[int, datetime, datetime]] = []
        self._last_alert_at: dict[tuple[str, int | None], datetime] = {}
        self._weather_rng = np.random.default_rng(SEED)
        self._scheduled_anomalies: set[tuple[int, datetime]] = set()
        self._demo_anomaly_schedule: list[tuple[int, datetime, float]] = []

    def initialize(self, db: Session) -> None:
        with self.lock:
            devices = list(db.scalars(select(Device).order_by(Device.id)))
            self._sync_twins(devices)
            last_snapshot = db.scalar(
                select(EnergySnapshot).order_by(EnergySnapshot.ts.desc()).limit(1)
            )
            if last_snapshot is None:
                self._backfill(db, devices)
                return

            self.sim_time = last_snapshot.ts
            self.soc = last_snapshot.soc_pct / 100
            self.weather = last_snapshot.weather
            self.solar.cloud_cover = last_snapshot.cloud_cover
            for alert_type, device_id, ts in db.execute(
                select(Alert.type, Alert.device_id, func.max(Alert.ts))
                .group_by(Alert.type, Alert.device_id)
            ):
                if ts is not None:
                    self._last_alert_at[(alert_type, device_id)] = ts
            self._build_latest_from_snapshot(db, devices, last_snapshot)

    def tick(self, db: Session) -> LiveState:
        if self.sim_time is None:
            self.initialize(db)
        with self.lock:
            return self._tick_locked(db)

    def _tick_locked(self, db: Session) -> LiveState:
        assert self.sim_time is not None
        ts = self.sim_time + timedelta(minutes=SIM_MINUTES_PER_TICK)
        devices = list(db.scalars(select(Device).order_by(Device.id)))
        self._sync_twins(devices)
        if ts.date() != self.sim_time.date():
            self.weather = self._next_weather()

        powers = self._device_powers(devices, ts, SIM_MINUTES_PER_TICK)
        pv_w, cloud_cover = self.solar.step(ts, self.weather)
        load_w = sum(powers.values())
        balance = compute_balance(
            pv_w=pv_w,
            load_w=load_w,
            soc=self.soc,
            dt_h=SIM_MINUTES_PER_TICK / 60,
        )
        self._create_alerts(db, devices, powers, balance, ts)
        db.add(
            EnergySnapshot(
                ts=ts,
                pv_w=balance.pv_w,
                load_w=balance.load_w,
                battery_w=balance.battery_w,
                grid_import_w=balance.grid_import_w,
                grid_export_w=balance.grid_export_w,
                soc_pct=balance.soc * 100,
                cloud_cover=cloud_cover,
                weather=self.weather,
            )
        )
        db.add_all(
            DeviceMeasurement(
                device_id=device.id,
                ts=ts,
                power_w=powers[device.id],
                energy_wh=powers[device.id] * SIM_MINUTES_PER_TICK / 60,
            )
            for device in devices
        )
        db.commit()
        self.sim_time = ts
        self.soc = balance.soc
        self.version += 1
        self.latest = self._make_live_state(db, devices, ts, balance, cloud_cover, powers)
        self.latest.has_active_alerts = db.scalar(
            select(func.count(Alert.id)).where(Alert.acknowledged.is_(False))
        ) > 0
        return self.latest

    def set_scenario(self, db: Session, name: str) -> LiveState:
        if name not in {
            "normal",
            "sunny",
            "cloudy",
            "night",
            "battery_low",
            "battery_full",
            "surplus",
            "high_load",
        }:
            raise ValueError(f"Scénario inconnu : {name}")
        if self.sim_time is None:
            self.initialize(db)
        with self.lock:
            assert self.sim_time is not None
            self.scenario = name
            if name == "normal":
                self.weather = "variable"
            elif name == "sunny":
                self.weather = "sunny"
                self.solar.cloud_cover = 0.05
            elif name == "cloudy":
                self.weather = "cloudy"
                self.solar.cloud_cover = 0.8
            elif name == "night":
                target = self.sim_time.date() + timedelta(days=1)
                self.sim_time = datetime.combine(target, time(hour=21, minute=55))
            elif name == "battery_low":
                self.soc = 0.12
            elif name == "battery_full":
                self.soc = 0.98
            elif name == "surplus":
                self.weather = "sunny"
                self.solar.cloud_cover = 0.05
                target = self.sim_time.date() + timedelta(days=1)
                self.sim_time = datetime.combine(target, time(hour=9, minute=55))
                for twin in self.device_twins.values():
                    twin.stop_program()
            elif name == "high_load":
                self._start_high_load(db)
            return self._tick_locked(db)

    def simulate_overload(self, db: Session) -> tuple[LiveState, Alert]:
        if self.sim_time is None:
            self.initialize(db)
        with self.lock:
            self._start_high_load(db)
            live = self._tick_locked(db)
            alert = db.scalar(
                select(Alert)
                .where(Alert.type == "house_threshold", Alert.severity == "critical")
                .order_by(Alert.ts.desc())
                .limit(1)
            )
            if alert is None:
                raise RuntimeError("Le tick de surcharge n'a créé aucune alerte critique.")
            return live, alert

    def inject_anomaly(self, device: Device, minutes: float) -> None:
        with self.lock:
            twin = self.device_twins.get(device.id)
            if (
                twin is None
                or twin.profile != device.profile
                or twin.nominal_power_w != device.nominal_power_w
            ):
                twin = DeviceTwin(
                    device_id=device.id,
                    nominal_power_w=device.nominal_power_w,
                    profile=device.profile,
                )
                self.device_twins[device.id] = twin
            twin.inject_anomaly(minutes)

    def _start_high_load(self, db: Session) -> None:
        if self.sim_time is None:
            raise RuntimeError("La simulation doit être initialisée avant un démarrage forcé.")
        all_devices = list(db.scalars(select(Device).order_by(Device.id)))
        self._sync_twins(all_devices)
        devices = [
            device
            for device in all_devices
            if device.profile in {"oven", "water_heater", "ev_charger", "washing_machine"}
        ]
        start = self.sim_time + timedelta(minutes=SIM_MINUTES_PER_TICK)
        for device in devices:
            device.is_on = True
            twin = self.device_twins[device.id]
            if not twin.running:
                twin.start_program()
            duration = _PROGRAM_DURATIONS.get(device.profile, SIM_MINUTES_PER_TICK)
            self.forced_runs.append(
                (device.id, start, start + timedelta(minutes=duration))
            )
        db.commit()

    def _create_alerts(
        self,
        db: Session,
        devices: list[Device],
        powers: dict[int, float],
        balance: Balance,
        ts: datetime,
    ) -> None:
        house_setting = db.get(Setting, "house_max_power_w")
        house_threshold = (
            float(house_setting.value)
            if house_setting is not None
            else DEFAULT_HOUSE_MAX_POWER_W
        )
        if balance.load_w > house_threshold and self._alert_allowed(
            "house_threshold", None, ts, 30
        ):
            top_devices = sorted(
                devices,
                key=lambda device: powers[device.id],
                reverse=True,
            )[:3]
            culprits = ", ".join(
                f"{device.name} ({powers[device.id] / 1000:.1f} kW)"
                for device in top_devices
                if powers[device.id] > 0
            )
            db.add(
                Alert(
                    ts=ts,
                    type="house_threshold",
                    severity="critical",
                    message=(
                        f"Puissance maison {balance.load_w:.0f} W supérieure "
                        f"au seuil de {house_threshold:.0f} W."
                    ),
                    value_w=balance.load_w,
                    threshold_w=house_threshold,
                    culprits=culprits,
                )
            )
            self._last_alert_at[("house_threshold", None)] = ts

        for device in devices:
            threshold = device.max_power_w
            if (
                threshold is not None
                and powers[device.id] > threshold
                and self._alert_allowed("device_threshold", device.id, ts, 60)
            ):
                db.add(
                    Alert(
                        ts=ts,
                        type="device_threshold",
                        severity="warning",
                        message=(
                            f"{device.name} consomme {powers[device.id]:.0f} W, "
                            f"au-dessus de son seuil de {threshold:.0f} W."
                        ),
                        device_id=device.id,
                        value_w=powers[device.id],
                        threshold_w=threshold,
                    )
                )
                self._last_alert_at[("device_threshold", device.id)] = ts

        if (
            balance.soc <= 0.12
            and balance.grid_import_w > 0
            and self._alert_allowed("battery_low", None, ts, 120)
        ):
            db.add(
                Alert(
                    ts=ts,
                    type="battery_low",
                    severity="warning",
                    message=f"Batterie faible ({balance.soc * 100:.1f} %) avec import réseau.",
                    value_w=balance.soc * 100,
                    threshold_w=12,
                )
            )
            self._last_alert_at[("battery_low", None)] = ts

    def _alert_allowed(
        self,
        alert_type: str,
        device_id: int | None,
        ts: datetime,
        cooldown_minutes: int,
    ) -> bool:
        previous = self._last_alert_at.get((alert_type, device_id))
        return previous is None or ts - previous >= timedelta(minutes=cooldown_minutes)

    def _backfill(self, db: Session, devices: list[Device]) -> None:
        now = datetime.now().replace(second=0, microsecond=0)
        now = now.replace(minute=(now.minute // SIM_MINUTES_PER_TICK) * SIM_MINUTES_PER_TICK)
        interval = timedelta(minutes=SIM_MINUTES_PER_TICK)
        start = now - timedelta(days=BACKFILL_DAYS)
        total_ticks = BACKFILL_DAYS * 24 * 60 // SIM_MINUTES_PER_TICK
        self.sim_time = start
        self.soc = 0.5
        self.weather = "sunny"
        self.solar = SolarTwin()
        self._weather_rng = np.random.default_rng(SEED)
        self._scheduled_anomalies.clear()
        yesterday = now.date() - timedelta(days=1)
        self._demo_anomaly_schedule = []
        for device in devices:
            if device.profile == "fridge":
                self._demo_anomaly_schedule.append(
                    (device.id, datetime.combine(yesterday, time(hour=14)), 180)
                )
            elif device.profile == "water_heater":
                self._demo_anomaly_schedule.append(
                    (device.id, datetime.combine(yesterday, time(hour=3)), 120)
                )
        daily_weather: dict[date, str] = {}
        snapshots: list[dict[str, Any]] = []
        measurements: list[dict[str, Any]] = []

        for index in range(1, total_ticks + 1):
            ts = start + interval * index
            if ts.date() not in daily_weather:
                self.weather = self._next_weather() if daily_weather else "sunny"
                daily_weather[ts.date()] = self.weather
            self.weather = daily_weather[ts.date()]
            self._inject_demo_anomalies(ts)
            powers = self._device_powers(devices, ts, SIM_MINUTES_PER_TICK)
            pv_w, cloud_cover = self.solar.step(ts, self.weather)
            balance = compute_balance(
                pv_w=pv_w,
                load_w=sum(powers.values()),
                soc=self.soc,
                dt_h=SIM_MINUTES_PER_TICK / 60,
            )
            snapshots.append(
                {
                    "ts": ts,
                    "pv_w": balance.pv_w,
                    "load_w": balance.load_w,
                    "battery_w": balance.battery_w,
                    "grid_import_w": balance.grid_import_w,
                    "grid_export_w": balance.grid_export_w,
                    "soc_pct": balance.soc * 100,
                    "cloud_cover": cloud_cover,
                    "weather": self.weather,
                }
            )
            measurements.extend(
                {
                    "device_id": device.id,
                    "ts": ts,
                    "power_w": powers[device.id],
                    "energy_wh": powers[device.id] * SIM_MINUTES_PER_TICK / 60,
                }
                for device in devices
            )
            self.sim_time = ts
            self.soc = balance.soc
            if len(snapshots) >= _BATCH_SIZE:
                self._insert_backfill_batch(db, snapshots, measurements)
                snapshots.clear()
                measurements.clear()

        if snapshots:
            self._insert_backfill_batch(db, snapshots, measurements)

        last_snapshot = db.scalar(
            select(EnergySnapshot).order_by(EnergySnapshot.ts.desc()).limit(1)
        )
        if last_snapshot is not None:
            self._build_latest_from_snapshot(db, devices, last_snapshot)

    @staticmethod
    def _insert_backfill_batch(
        db: Session,
        snapshots: list[dict[str, Any]],
        measurements: list[dict[str, Any]],
    ) -> None:
        db.execute(insert(EnergySnapshot), snapshots)
        db.execute(insert(DeviceMeasurement), measurements)
        db.commit()

    def _sync_twins(self, devices: list[Device]) -> None:
        active_ids = {device.id for device in devices}
        self.device_twins = {
            device_id: twin
            for device_id, twin in self.device_twins.items()
            if device_id in active_ids
        }
        for device in devices:
            twin = self.device_twins.get(device.id)
            if (
                twin is None
                or twin.profile != device.profile
                or twin.nominal_power_w != device.nominal_power_w
            ):
                self.device_twins[device.id] = DeviceTwin(
                    device_id=device.id,
                    nominal_power_w=device.nominal_power_w,
                    profile=device.profile,
                )

    def _device_powers(
        self,
        devices: list[Device],
        ts: datetime,
        minutes: float,
    ) -> dict[int, float]:
        return {
            device.id: self.device_twins[device.id].step(ts, minutes, device.is_on)
            for device in devices
        }

    def _next_weather(self) -> str:
        options = _WEATHER_TRANSITIONS[self.weather]
        return str(self._weather_rng.choice(
            [weather for weather, _ in options],
            p=[probability for _, probability in options],
        ))

    def _inject_demo_anomalies(self, ts: datetime) -> None:
        for device_id, start, duration in self._demo_anomaly_schedule:
            key = (device_id, start)
            if ts == start and key not in self._scheduled_anomalies:
                self.device_twins[device_id].inject_anomaly(duration)
                self._scheduled_anomalies.add(key)

    def _build_latest_from_snapshot(
        self,
        db: Session,
        devices: list[Device],
        snapshot: EnergySnapshot,
    ) -> None:
        powers: dict[int, float] = {}
        for device in devices:
            power = db.scalar(
                select(DeviceMeasurement.power_w)
                .where(
                    DeviceMeasurement.device_id == device.id,
                    DeviceMeasurement.ts == snapshot.ts,
                )
            )
            powers[device.id] = float(power or 0)
        self.latest = self._make_live_state(
            db,
            devices,
            snapshot.ts,
            snapshot,
            snapshot.cloud_cover,
            powers,
        )

    def _make_live_state(
        self,
        db: Session,
        devices: list[Device],
        ts: datetime,
        balance: Balance | EnergySnapshot,
        cloud_cover: float,
        powers: dict[int, float],
    ) -> LiveState:
        start, end = period_bounds(ts, "today")
        energy_rows = db.execute(
            select(
                func.sum(DeviceMeasurement.energy_wh),
            )
            .where(DeviceMeasurement.ts > start, DeviceMeasurement.ts <= end)
        ).one()
        consumption_kwh = float(energy_rows[0] or 0) / 1000
        totals_query = db.execute(
            select(
                func.sum(EnergySnapshot.pv_w),
                func.sum(EnergySnapshot.grid_import_w),
                func.sum(EnergySnapshot.grid_export_w),
                func.sum(
                    case(
                        (EnergySnapshot.battery_w > 0, EnergySnapshot.battery_w),
                        else_=0,
                    )
                ),
                func.sum(
                    case(
                        (EnergySnapshot.battery_w < 0, -EnergySnapshot.battery_w),
                        else_=0,
                    )
                ),
            ).where(EnergySnapshot.ts > start, EnergySnapshot.ts <= end)
        ).one()
        step_hours = SIM_MINUTES_PER_TICK / 60
        production_kwh = float(totals_query[0] or 0) * step_hours / 1000
        import_kwh = float(totals_query[1] or 0) * step_hours / 1000
        export_kwh = float(totals_query[2] or 0) * step_hours / 1000
        battery_charge_kwh = float(totals_query[3] or 0) * step_hours / 1000
        battery_discharge_kwh = float(totals_query[4] or 0) * step_hours / 1000
        house_max_setting = db.get(Setting, "house_max_power_w")
        house_max_power_w = (
            float(house_max_setting.value)
            if house_max_setting is not None
            else DEFAULT_HOUSE_MAX_POWER_W
        )
        load_w = balance.load_w
        pv_w = balance.pv_w
        grid_import_w = balance.grid_import_w
        grid_export_w = balance.grid_export_w
        soc_pct = (
            balance.soc * 100
            if isinstance(balance, Balance)
            else balance.soc_pct
        )
        today = {
            "consumption_kwh": consumption_kwh,
            "production_kwh": production_kwh,
            "import_kwh": import_kwh,
            "export_kwh": export_kwh,
            "battery_charge_kwh": battery_charge_kwh,
            "battery_discharge_kwh": battery_discharge_kwh,
            "self_consumption_pct": (
                (production_kwh - export_kwh) / production_kwh * 100
                if production_kwh
                else 0.0
            ),
            "autonomy_pct": (
                (consumption_kwh - import_kwh) / consumption_kwh * 100
                if consumption_kwh
                else 0.0
            ),
        }
        return LiveState(
            ts=ts,
            weather=self.weather,
            scenario=self.scenario,
            pv_w=pv_w,
            load_w=load_w,
            battery_w=balance.battery_w,
            grid_import_w=grid_import_w,
            grid_export_w=grid_export_w,
            soc_pct=soc_pct,
            cloud_cover=cloud_cover,
            self_consumption_pct=(
                (pv_w - grid_export_w) / pv_w * 100 if pv_w else 0.0
            ),
            autonomy_pct=(
                (load_w - grid_import_w) / load_w * 100 if load_w else 0.0
            ),
            house_max_power_w=house_max_power_w,
            overload=load_w > house_max_power_w,
            has_active_alerts=False,
            devices=[
                {
                    "id": device.id,
                    "name": device.name,
                    "category": device.category,
                    "is_on": device.is_on,
                    "power_w": powers[device.id],
                    "running": self.device_twins[device.id].running,
                }
                for device in devices
            ],
            today=today,
        )


engine = SimulationEngine()
