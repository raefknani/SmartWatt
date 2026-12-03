import pytest

from app.config import (
    BATTERY_MAX_CHARGE_W,
    BATTERY_MAX_DISCHARGE_W,
    BATTERY_SOC_MIN,
)
from app.simulation.energy_balance import compute_balance


def test_nearly_full_battery_exports_pv_surplus():
    balance = compute_balance(pv_w=4000, load_w=2500, soc=0.99, dt_h=1)

    assert balance.battery_w > 0
    assert balance.grid_export_w > 0
    assert balance.grid_import_w == 0
    assert balance.soc <= 1.0


def test_empty_battery_at_night_supplies_everything_from_grid():
    balance = compute_balance(
        pv_w=0,
        load_w=1800,
        soc=BATTERY_SOC_MIN,
        dt_h=1,
    )

    assert balance.battery_w == 0
    assert balance.grid_import_w == 1800
    assert balance.grid_export_w == 0


def test_surplus_charges_battery_before_exporting():
    balance = compute_balance(pv_w=5000, load_w=1000, soc=0.5, dt_h=1)

    assert balance.battery_w == BATTERY_MAX_CHARGE_W
    assert balance.grid_export_w == 1000
    assert balance.grid_import_w == 0


def test_full_battery_exports_all_pv_surplus():
    balance = compute_balance(pv_w=4000, load_w=2500, soc=1.0, dt_h=1)

    assert balance.battery_w == 0
    assert balance.grid_export_w == 1500


def test_high_load_limits_battery_discharge_to_maximum_power():
    balance = compute_balance(pv_w=0, load_w=5000, soc=1.0, dt_h=1)

    assert balance.battery_w == -BATTERY_MAX_DISCHARGE_W
    assert balance.grid_import_w == 2000


@pytest.mark.parametrize(
    ("pv_w", "load_w", "soc", "dt_h"),
    [
        (0, 0, 0.5, 1 / 12),
        (0, 2500, 0.1, 1 / 12),
        (4000, 2500, 0.99, 1 / 12),
        (7000, 1000, 0.5, 0.5),
        (0, 5000, 1.0, 1),
        (2500, 2500, 0.5, 2),
    ],
)
def test_energy_balance_invariant(pv_w, load_w, soc, dt_h):
    balance = compute_balance(pv_w, load_w, soc, dt_h)
    discharge_w = max(-balance.battery_w, 0)
    charge_w = max(balance.battery_w, 0)

    assert abs(
        pv_w + balance.grid_import_w + discharge_w
        - load_w - balance.grid_export_w - charge_w
    ) < 1e-6


@pytest.mark.parametrize(
    ("pv_w", "load_w", "soc", "dt_h"),
    [
        (-1, 100, 0.5, 1),
        (100, -1, 0.5, 1),
        (100, 100, 0.5, 0),
        (100, 100, 0.05, 1),
        (float("nan"), 100, 0.5, 1),
    ],
)
def test_invalid_inputs_are_rejected(pv_w, load_w, soc, dt_h):
    with pytest.raises(ValueError):
        compute_balance(pv_w, load_w, soc, dt_h)
