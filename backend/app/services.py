from datetime import datetime, timedelta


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
