from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import (
    DEFAULT_EXPORT_CREDIT_EUR_KWH,
    DEFAULT_GRID_CO2_KG_KWH,
    DEFAULT_TARIFF_EUR_KWH,
    SIM_MINUTES_PER_TICK,
)
from .models import Device, DeviceMeasurement, EnergySnapshot, Setting


def period_bounds(now: datetime, period: str) -> tuple[datetime, datetime]:
    """Retourne les bornes d'une période commune à toute l'application."""
    end = now
    if period in ("today", "day"):
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period in ("yesterday",):
        end = now.replace(hour=0, minute=0, second=0, microsecond=0)
        start = end - timedelta(days=1)
    elif period in ("week",):
        start = now - timedelta(days=7)
    elif period in ("month",):
        start = now - timedelta(days=30)
    else:
        raise ValueError(f"Période inconnue : {period}")
    return start, end


def power_to_kwh(power_w: float, minutes: float) -> float:
    """Convertit une puissance moyenne en énergie consommée."""
    return power_w * (minutes / 60) / 1000


def energy_by_device_measurements(rows: list[tuple[int, float]]) -> dict[int, float]:
    """Additionne les Wh mesurés puis convertit les totaux en kWh."""
    totals: dict[int, float] = {}
    for device_id, energy_wh in rows:
        totals[device_id] = totals.get(device_id, 0.0) + energy_wh / 1000
    return totals


def calculate_totals(
    consumption_kwh: float,
    production_kwh: float,
    import_kwh: float,
    export_kwh: float,
    battery_charge_kwh: float,
    battery_discharge_kwh: float,
) -> dict[str, float]:
    """Construit le bilan énergétique partagé par les réponses de l'API."""
    return {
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


def compute_energy_summary(db: Session, sim_time: datetime, period: str) -> dict:
    """Bilan énergétique d'une période (source unique pour l'API et le chatbot).

    `snapshot_count` permet de distinguer « 0 kWh mesuré » de « aucune donnée ».
    """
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
        "snapshot_count": len(snapshots),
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


# --- Paramètres tarifaires (table `settings`, clé/valeur) -------------------

TARIFF_DEFAULTS: dict[str, float] = {
    "tariff_eur_kwh": DEFAULT_TARIFF_EUR_KWH,
    "export_credit_eur_kwh": DEFAULT_EXPORT_CREDIT_EUR_KWH,
    "grid_co2_kg_kwh": DEFAULT_GRID_CO2_KG_KWH,
}


def read_tariffs(db: Session) -> dict[str, float]:
    """Lit les tarifs ; une clé absente prend la valeur par défaut."""
    rows = {
        setting.key: setting.value
        for setting in db.scalars(
            select(Setting).where(Setting.key.in_(TARIFF_DEFAULTS))
        )
    }
    values: dict[str, float] = {}
    for key, default in TARIFF_DEFAULTS.items():
        try:
            values[key] = float(rows[key]) if key in rows else default
        except ValueError:
            values[key] = default
    return values


def write_tariffs(db: Session, values: dict[str, float]) -> dict[str, float]:
    """Crée ou met à jour chaque clé tarifaire puis renvoie l'état complet."""
    for key, value in values.items():
        if key not in TARIFF_DEFAULTS:
            continue
        setting = db.get(Setting, key)
        if setting is None:
            db.add(Setting(key=key, value=str(value)))
        else:
            setting.value = str(value)
    db.commit()
    return read_tariffs(db)
