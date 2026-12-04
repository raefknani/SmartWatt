"""Outils du chatbot : SEULS endroits où l'on lit des données.

Règles :
- chaque outil renvoie un dict `data` composé de valeurs lues ou calculées à
  partir de la base / de l'état live ; le formateur ne fait QUE les mettre en
  forme (aucun calcul, aucune constante numérique ajoutée) ;
- les bilans réutilisent `app.services.compute_energy_summary` (même calcul
  que GET /api/energy/summary) : aucun calcul d'énergie n'est dupliqué ;
- « aujourd'hui » = journée de l'horloge simulée (sim_time), jamais l'heure réelle.
"""
import re
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import BATTERY_CAPACITY_WH, BATTERY_EFFICIENCY, BATTERY_SOC_MIN
from ..models import Alert, Device, DeviceMeasurement, EnergySnapshot
from ..services import compute_energy_summary, period_bounds, read_tariffs
from .anomaly import Z_THRESHOLD, detect_power_anomalies
from .entities import DeviceRef

HISTORY_DAYS = 7          # profondeur des profils horaires (bon moment, anomalies)
SOLAR_MIN_W = 100.0       # en dessous : « hors heures solaires »
NIGHT_HOURS = (0, 5)      # fenêtre de la consommation de fond nocturne [0h ; 5h[

PERIOD_LABELS = {
    "now": "en ce moment",
    "today": "aujourd'hui",
    "yesterday": "hier",
    "week": "sur les 7 derniers jours",
    "month": "sur les 30 derniers jours",
}
PERIOD_DAYS = {"now": 0, "today": 1, "yesterday": 1, "week": 7, "month": 30}


@dataclass
class ChatContext:
    """Tout ce dont les outils ont besoin pour une requête (aucun état global)."""

    db: Session
    live: Any                      # LiveState de SimulationEngine.latest
    sim_time: datetime
    scenario: str
    weather: str
    devices: list[DeviceRef] = field(default_factory=list)
    rooms: list[str] = field(default_factory=list)

    def device_by_id(self, device_id: int) -> DeviceRef | None:
        return next((device for device in self.devices if device.id == device_id), None)

    def live_device(self, device_id: int) -> dict | None:
        return next((item for item in self.live.devices if item["id"] == device_id), None)


def build_context(db: Session, simulation_engine: Any) -> ChatContext:
    devices = list(db.scalars(select(Device).order_by(Device.id)))
    return ChatContext(
        db=db,
        live=simulation_engine.latest,
        sim_time=simulation_engine.sim_time,
        scenario=simulation_engine.scenario,
        weather=simulation_engine.weather,
        devices=[
            DeviceRef(
                id=device.id,
                name=device.name,
                profile=device.profile,
                room_name=device.room.name if device.room else None,
                nominal_power_w=device.nominal_power_w,
                shiftable=device.shiftable,
            )
            for device in devices
        ],
        rooms=sorted({device.room.name for device in devices if device.room}),
    )


def _period(period: str) -> dict:
    return {"key": period, "label": PERIOD_LABELS[period], "days": PERIOD_DAYS[period]}


def _summary(ctx: ChatContext, period: str) -> dict:
    """Bilan de la période (« now » -> journée simulée en cours)."""
    return compute_energy_summary(ctx.db, ctx.sim_time, "today" if period == "now" else period)


# --------------------------------------------------------------------------- live
def get_live_state(ctx: ChatContext) -> dict:
    live = ctx.live
    running = [
        {"device_id": item["id"], "name": item["name"], "power_w": item["power_w"]}
        for item in sorted(live.devices, key=lambda item: item["power_w"], reverse=True)
        if item["power_w"] >= 50
    ][:3]
    return {
        "pv_w": live.pv_w,
        "load_w": live.load_w,
        "battery_w": live.battery_w,
        "grid_import_w": live.grid_import_w,
        "grid_export_w": live.grid_export_w,
        "soc_pct": live.soc_pct,
        "self_consumption_pct": live.self_consumption_pct,
        "autonomy_pct": live.autonomy_pct,
        "overload": live.overload,
        "house_max_power_w": live.house_max_power_w,
        "has_active_alerts": live.has_active_alerts,
        "weather": ctx.weather,
        "scenario": ctx.scenario,
        "top_devices": running,
    }


# ----------------------------------------------------------------- consommation
def get_energy_summary(ctx: ChatContext, period: str) -> dict:
    summary = _summary(ctx, period)
    return {
        "period": _period(period),
        "has_data": summary["snapshot_count"] > 0,
        "consumption_kwh": summary["consumption_kwh"],
        "production_kwh": summary["production_kwh"],
        "import_kwh": summary["import_kwh"],
        "export_kwh": summary["export_kwh"],
        "autonomy_pct": summary["autonomy_pct"],
        "current_load_w": ctx.live.load_w,
    }


def get_device_ranking(ctx: ChatContext, period: str, room: str | None = None) -> dict:
    summary = _summary(ctx, period)
    total = summary["consumption_kwh"]
    rooms = {device.id: device.room_name for device in ctx.devices}
    ranking = [
        {
            "device_id": item["device_id"],
            "name": item["name"],
            "energy_kwh": item["energy_kwh"],
            "share_pct": item["energy_kwh"] / total * 100 if total else 0.0,
        }
        for item in summary["devices"]
        if room is None or rooms.get(item["device_id"]) == room
    ]
    ranking.sort(key=lambda item: item["energy_kwh"], reverse=True)
    return {
        "period": _period(period),
        "room": room,
        "has_data": summary["snapshot_count"] > 0 and total > 0 and bool(ranking),
        "total_kwh": total,
        "ranking": ranking[:3],
    }


def get_device_consumption(ctx: ChatContext, device: DeviceRef, period: str) -> dict:
    live_device = ctx.live_device(device.id) or {}
    data: dict[str, Any] = {
        "device_id": device.id,
        "name": device.name,
        "period": _period(period),
        "is_on": live_device.get("is_on", False),
        "running": live_device.get("running", False),
        "power_w": live_device.get("power_w", 0.0),
        "nominal_power_w": device.nominal_power_w,
        "has_data": True,
        "energy_kwh": None,
        "share_pct": None,
    }
    if period != "now":
        summary = _summary(ctx, period)
        item = next((row for row in summary["devices"] if row["device_id"] == device.id), None)
        if summary["snapshot_count"] == 0 or item is None:
            data["has_data"] = False
        else:
            data["energy_kwh"] = item["energy_kwh"]
            total = summary["consumption_kwh"]
            data["share_pct"] = item["energy_kwh"] / total * 100 if total else 0.0
    return data


# ---------------------------------------------------------------------- solaire
def get_solar_production(ctx: ChatContext, period: str) -> dict:
    summary = _summary(ctx, period)
    return {
        "period": _period(period),
        "has_data": summary["snapshot_count"] > 0,
        "production_kwh": summary["production_kwh"],
        "export_kwh": summary["export_kwh"],
        "self_consumption_pct": summary["self_consumption_pct"],
        "pv_w": ctx.live.pv_w,
        "weather": ctx.weather,
    }


# --------------------------------------------------------------------- batterie
def get_battery(ctx: ChatContext) -> dict:
    soc = ctx.live.soc_pct / 100
    battery_w = ctx.live.battery_w
    if battery_w > 1:
        state = "charge"
    elif battery_w < -1:
        state = "decharge"
    else:
        state = "repos"
    return {
        "soc_pct": ctx.live.soc_pct,
        "battery_w": battery_w,
        "state": state,
        "capacity_kwh": BATTERY_CAPACITY_WH / 1000,
        "soc_min_pct": BATTERY_SOC_MIN * 100,
        # Même formule que simulation/energy_balance (énergie restituable).
        "available_kwh": max(0.0, soc - BATTERY_SOC_MIN) * BATTERY_CAPACITY_WH
        * BATTERY_EFFICIENCY / 1000,
    }


# ---------------------------------------------------------------------- alertes
_CULPRIT_RE = re.compile(r"\s*(.+?) \(([\d.]+) kW\)")


def _parse_culprits(text: str) -> list[dict]:
    """« Four (2.2 kW), Chauffe-eau (2.0 kW) » -> [{name, power_w}, …]."""
    culprits = []
    for part in text.split(","):
        match = _CULPRIT_RE.match(part)
        if match:
            culprits.append({"name": match.group(1), "power_w": float(match.group(2)) * 1000})
    return culprits


def get_active_alerts(ctx: ChatContext, limit: int = 5) -> dict:
    alerts = list(
        ctx.db.scalars(
            select(Alert)
            .where(Alert.acknowledged.is_(False))
            .order_by(Alert.ts.desc(), Alert.id.desc())
        )
    )
    names = {device.id: device.name for device in ctx.devices}
    count_by_type: dict[str, int] = {}
    for alert in alerts:
        count_by_type[alert.type] = count_by_type.get(alert.type, 0) + 1
    return {
        "count": len(alerts),
        "count_by_type": count_by_type,
        "alerts": [
            {
                "id": alert.id,
                "ts": alert.ts.isoformat(),
                "type": alert.type,
                "severity": alert.severity,
                "value_w": alert.value_w,
                "threshold_w": alert.threshold_w,
                "device_name": names.get(alert.device_id),
                "culprits": _parse_culprits(alert.culprits or ""),
            }
            for alert in alerts[:limit]
        ],
    }


# ------------------------------------------------------------------------- coût
def get_cost(ctx: ChatContext, period: str) -> dict:
    summary = _summary(ctx, period)
    tariffs = read_tariffs(ctx.db)
    import_cost = summary["import_kwh"] * tariffs["tariff_eur_kwh"]
    export_credit = summary["export_kwh"] * tariffs["export_credit_eur_kwh"]
    return {
        "period": _period(period),
        "has_data": summary["snapshot_count"] > 0,
        "import_kwh": summary["import_kwh"],
        "export_kwh": summary["export_kwh"],
        "consumption_kwh": summary["consumption_kwh"],
        **tariffs,
        "import_cost_eur": import_cost,
        "export_credit_eur": export_credit,
        "net_cost_eur": import_cost - export_credit,
        "co2_kg": summary["import_kwh"] * tariffs["grid_co2_kg_kwh"],
    }


def _device_off_solar_energy(ctx: ChatContext, device_id: int, period: str) -> tuple[float, float]:
    """(kWh total, kWh consommés quand pv_w < SOLAR_MIN_W) pour un appareil."""
    start, end = period_bounds(ctx.sim_time, "today" if period == "now" else period)
    rows = ctx.db.execute(
        select(DeviceMeasurement.energy_wh, EnergySnapshot.pv_w)
        .join(EnergySnapshot, EnergySnapshot.ts == DeviceMeasurement.ts)
        .where(
            DeviceMeasurement.device_id == device_id,
            DeviceMeasurement.ts > start,
            DeviceMeasurement.ts <= end,
        )
    )
    total = off_solar = 0.0
    for energy_wh, pv_w in rows:
        total += energy_wh / 1000
        if pv_w < SOLAR_MIN_W:
            off_solar += energy_wh / 1000
    return total, off_solar


def _night_base_load(ctx: ChatContext, period: str) -> float | None:
    start, end = period_bounds(ctx.sim_time, "today" if period == "now" else period)
    loads = [
        load_w
        for ts, load_w in ctx.db.execute(
            select(EnergySnapshot.ts, EnergySnapshot.load_w).where(
                EnergySnapshot.ts > start, EnergySnapshot.ts <= end
            )
        )
        if NIGHT_HOURS[0] <= ts.hour < NIGHT_HOURS[1]
    ]
    return sum(loads) / len(loads) if loads else None


def get_bill_advice(ctx: ChatContext, period: str) -> dict:
    """Coût + 2 ou 3 recommandations chiffrées tirées des données de la période."""
    cost = get_cost(ctx, period)
    ranking = get_device_ranking(ctx, period)
    recommendations: list[dict] = []
    if cost["has_data"] and ranking["has_data"]:
        top = ranking["ranking"][0]
        device = ctx.device_by_id(top["device_id"])
        total, off_solar = _device_off_solar_energy(ctx, top["device_id"], period)
        recommendations.append(
            {
                "kind": "top_device",
                "name": top["name"],
                "share_pct": top["share_pct"],
                "energy_kwh": top["energy_kwh"],
                "off_solar_pct": off_solar / total * 100 if total else 0.0,
                "shiftable": bool(device and device.shiftable),
            }
        )
        gap = cost["tariff_eur_kwh"] - cost["export_credit_eur_kwh"]
        if cost["export_kwh"] >= 0.1 and gap > 0:
            recommendations.append(
                {
                    "kind": "export",
                    "export_kwh": cost["export_kwh"],
                    "potential_saving_eur": cost["export_kwh"] * gap,
                    "shiftable_devices": [d.name for d in ctx.devices if d.shiftable],
                }
            )
        base_load = _night_base_load(ctx, period)
        if base_load is not None:
            recommendations.append(
                {
                    "kind": "night_base_load",
                    "base_load_w": base_load,
                    "start_hour": NIGHT_HOURS[0],
                    "end_hour": NIGHT_HOURS[1],
                }
            )
    return {
        "period": cost["period"],
        "has_data": cost["has_data"],
        "cost": cost,
        "ranking": ranking["ranking"],
        "recommendations": recommendations[:3],
    }


# ------------------------------------------------------------------- bon moment
def get_hourly_profile(ctx: ChatContext, days: int = HISTORY_DAYS) -> dict[int, dict]:
    """Production et consommation moyennes par heure sur les `days` derniers jours."""
    sums: dict[int, list[float]] = defaultdict(lambda: [0.0, 0.0, 0])
    for ts, pv_w, load_w in ctx.db.execute(
        select(EnergySnapshot.ts, EnergySnapshot.pv_w, EnergySnapshot.load_w).where(
            EnergySnapshot.ts > ctx.sim_time - timedelta(days=days),
            EnergySnapshot.ts <= ctx.sim_time,
        )
    ):
        bucket = sums[ts.hour]
        bucket[0] += pv_w
        bucket[1] += load_w
        bucket[2] += 1
    return {
        hour: {"pv_w": pv / count, "load_w": load / count}
        for hour, (pv, load, count) in sums.items()
    }


def _best_slot(ctx: ChatContext, profile: dict[int, dict]) -> dict | None:
    """Heure la plus productive restante aujourd'hui, sinon demain."""
    productive = {hour: values for hour, values in profile.items() if values["pv_w"] > 0}
    if not productive:
        return None
    remaining = {h: v for h, v in productive.items() if h > ctx.sim_time.hour}
    day, pool = ("today", remaining) if remaining else ("tomorrow", productive)
    hour = max(pool, key=lambda h: pool[h]["pv_w"])
    return {
        "day": day,
        "hour": hour,
        "hour_end": hour + 1,
        "avg_pv_w": pool[hour]["pv_w"],
        "avg_surplus_w": pool[hour]["pv_w"] - pool[hour]["load_w"],
    }


def get_best_moment(ctx: ChatContext, device: DeviceRef | None) -> dict:
    live = ctx.live
    surplus_w = live.pv_w - live.load_w
    data: dict[str, Any] = {
        "device_id": device.id if device else None,
        "name": device.name if device else None,
        "device_power_w": device.nominal_power_w if device else None,
        "pv_w": live.pv_w,
        "load_w": live.load_w,
        "surplus_w": surplus_w,
        "soc_pct": live.soc_pct,
        "weather": ctx.weather,
        "night": live.pv_w <= 1,
        "history_days": HISTORY_DAYS,
        "verdict": None,
        "coverage_pct": None,
        "best_slot": None,
    }
    if device is None:
        return data
    coverage = max(surplus_w, 0.0) / device.nominal_power_w
    data["coverage_pct"] = coverage * 100
    if data["night"]:
        verdict = "non"
    elif coverage >= 1:
        verdict = "oui"
    elif coverage >= 0.3 or (surplus_w > 0 and live.soc_pct >= 60):
        verdict = "plutot_non"
    else:
        verdict = "non"
    data["verdict"] = verdict
    if verdict != "oui":
        data["best_slot"] = _best_slot(ctx, get_hourly_profile(ctx))
    return data


# -------------------------------------------------------------------- anomalies
def get_anomalies(ctx: ChatContext) -> dict:
    """Prépare les données puis délègue à anomaly.detect_power_anomalies."""
    hour = ctx.sim_time.hour
    today_start = ctx.sim_time.replace(hour=0, minute=0, second=0, microsecond=0)
    history: dict[int, list[float]] = defaultdict(list)
    for device_id, ts, power_w in ctx.db.execute(
        select(DeviceMeasurement.device_id, DeviceMeasurement.ts, DeviceMeasurement.power_w).where(
            DeviceMeasurement.ts >= today_start - timedelta(days=HISTORY_DAYS),
            DeviceMeasurement.ts < today_start,
        )
    ):
        if ts.hour == hour:
            history[device_id].append(power_w)
    current = {item["id"]: item["power_w"] for item in ctx.live.devices}
    nominal = {device.id: device.nominal_power_w for device in ctx.devices}
    result = detect_power_anomalies(current, history, nominal)
    names = {device.id: device.name for device in ctx.devices}
    for item in result["anomalies"]:
        item["name"] = names.get(item["device_id"], f"#{item['device_id']}")
    return {
        **result,
        "count": len(result["anomalies"]),
        "hour": hour,
        "history_days": HISTORY_DAYS,
        "z_threshold": Z_THRESHOLD,
    }


# Registre des outils : sert au moteur ET décrira les fonctions à un futur LLM.
TOOL_REGISTRY: dict[str, dict] = {
    "get_live_state": {"fn": get_live_state, "params": [], "description": "État instantané de la maison."},
    "get_energy_summary": {"fn": get_energy_summary, "params": ["period"], "description": "Consommation, production, import et export sur une période."},
    "get_device_ranking": {"fn": get_device_ranking, "params": ["period", "room"], "description": "Top 3 des appareils par kWh sur une période."},
    "get_device_consumption": {"fn": get_device_consumption, "params": ["device", "period"], "description": "Puissance actuelle et kWh d'un appareil."},
    "get_solar_production": {"fn": get_solar_production, "params": ["period"], "description": "Production solaire et autoconsommation."},
    "get_battery": {"fn": get_battery, "params": [], "description": "État de charge et flux de la batterie."},
    "get_active_alerts": {"fn": get_active_alerts, "params": [], "description": "Alertes non acquittées."},
    "get_cost": {"fn": get_cost, "params": ["period"], "description": "Coût = import × tarif − export × crédit."},
    "get_bill_advice": {"fn": get_bill_advice, "params": ["period"], "description": "Coût et recommandations chiffrées."},
    "get_best_moment": {"fn": get_best_moment, "params": ["device"], "description": "Faut-il lancer un appareil maintenant ?"},
    "get_anomalies": {"fn": get_anomalies, "params": [], "description": "Appareils dont la puissance s'écarte de leur historique (z-score)."},
}
