from dataclasses import dataclass
import math

from ..config import (
    BATTERY_CAPACITY_WH,
    BATTERY_EFFICIENCY,
    BATTERY_MAX_CHARGE_W,
    BATTERY_MAX_DISCHARGE_W,
    BATTERY_SOC_MAX,
    BATTERY_SOC_MIN,
)


@dataclass(frozen=True)
class Balance:
    pv_w: float
    load_w: float
    battery_w: float
    grid_import_w: float
    grid_export_w: float
    soc: float


def compute_balance(pv_w: float, load_w: float, soc: float, dt_h: float) -> Balance:
    """Calcule les flux PV, batterie et réseau pour un pas de simulation."""
    values = (pv_w, load_w, soc, dt_h)
    if not all(math.isfinite(value) for value in values):
        raise ValueError("Les entrées du bilan doivent être des valeurs finies.")
    if pv_w < 0 or load_w < 0:
        raise ValueError("La production PV et la charge ne peuvent pas être négatives.")
    if dt_h <= 0:
        raise ValueError("La durée du pas doit être strictement positive.")
    if not BATTERY_SOC_MIN <= soc <= BATTERY_SOC_MAX:
        raise ValueError("Le SOC initial doit respecter les limites de la batterie.")

    battery_w = 0.0
    grid_import_w = 0.0
    grid_export_w = 0.0
    next_soc = soc

    if pv_w >= load_w:
        surplus_w = pv_w - load_w
        remaining_capacity_wh = (BATTERY_SOC_MAX - soc) * BATTERY_CAPACITY_WH
        charge_limit_by_capacity_w = remaining_capacity_wh / (
            BATTERY_EFFICIENCY * dt_h
        )
        battery_w = min(
            surplus_w,
            BATTERY_MAX_CHARGE_W,
            charge_limit_by_capacity_w,
        )
        grid_export_w = surplus_w - battery_w
        next_soc += battery_w * BATTERY_EFFICIENCY * dt_h / BATTERY_CAPACITY_WH
    else:
        deficit_w = load_w - pv_w
        available_energy_wh = (soc - BATTERY_SOC_MIN) * BATTERY_CAPACITY_WH
        discharge_limit_by_soc_w = (
            available_energy_wh * BATTERY_EFFICIENCY / dt_h
        )
        discharge_w = min(
            deficit_w,
            BATTERY_MAX_DISCHARGE_W,
            discharge_limit_by_soc_w,
        )
        battery_w = -discharge_w
        grid_import_w = deficit_w - discharge_w
        next_soc -= discharge_w * dt_h / (
            BATTERY_EFFICIENCY * BATTERY_CAPACITY_WH
        )

    next_soc = min(BATTERY_SOC_MAX, max(BATTERY_SOC_MIN, next_soc))
    balance = Balance(
        pv_w=pv_w,
        load_w=load_w,
        battery_w=battery_w,
        grid_import_w=grid_import_w,
        grid_export_w=grid_export_w,
        soc=next_soc,
    )

    charge_w = max(balance.battery_w, 0.0)
    discharge_w = max(-balance.battery_w, 0.0)
    difference_w = (
        balance.pv_w
        + balance.grid_import_w
        + discharge_w
        - balance.load_w
        - balance.grid_export_w
        - charge_w
    )
    assert abs(difference_w) < 1e-6, "Le bilan instantané d'énergie est déséquilibré."
    return balance
