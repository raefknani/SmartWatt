"""Mise en forme française des réponses.

Règle d'or : ce module ne CALCULE rien. Il ne fait qu'arrondir et afficher des
valeurs déjà présentes dans `data` (seule conversion permise : W -> kW).
C'est ce qui rend le test d'honnêteté possible.
"""
from datetime import datetime

# ------------------------------------------------------------------ nombres FR

def fr_num(value: float, decimals: int) -> str:
    text = f"{value:.{decimals}f}"
    if text.startswith("-") and float(text) == 0:
        text = text[1:]                       # évite « -0,0 »
    return text.replace(".", ",")


def fmt_power(watts: float) -> str:
    """850 W / 1,2 kW (toujours en valeur absolue : le sens est dit en toutes lettres)."""
    watts = abs(watts)
    return f"{fr_num(watts, 0)} W" if watts < 1000 else f"{fr_num(watts / 1000, 1)} kW"


def fmt_kwh(value: float) -> str:
    return f"{fr_num(value, 2 if abs(value) < 10 else 1)} kWh"


def fmt_eur(value: float) -> str:
    return f"{fr_num(value, 2)} €"


def fmt_rate(value: float) -> str:
    """0.25 -> « 0,25 » ; 0 -> « 0 » (jusqu'à 3 décimales, sans zéros inutiles)."""
    text = f"{value:.3f}".rstrip("0").rstrip(".")
    return text.replace(".", ",")


def fmt_pct(value: float) -> str:
    return f"{fr_num(value, 0)} %"


def fmt_source(sim_time: datetime) -> str:
    return f"(Données simulées au {sim_time:%d/%m} à {sim_time:%H:%M})"


def cap(text: str) -> str:
    return text[:1].upper() + text[1:]


def _join(items: list[str]) -> str:
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " et " + items[-1]


WEATHER_FR = {"sunny": "ensoleillé", "variable": "variable", "cloudy": "nuageux"}


def _no_data(period: dict, what: str = "données") -> str:
    return (
        f"Je n'ai aucune {what} enregistrée pour cette période ({period['label']}). "
        "Je préfère ne pas donner de chiffre plutôt que d'en inventer un."
    )


# ----------------------------------------------------------------- par intention

def render_consommation_totale(data: dict) -> str:
    period = data["period"]
    if period["key"] == "now":
        text = f"En ce moment, la maison consomme {fmt_power(data['current_load_w'])}."
        if data["has_data"]:
            text += f" Depuis minuit (journée simulée) : {fmt_kwh(data['consumption_kwh'])} consommés."
        return text
    if not data["has_data"]:
        return _no_data(period)
    return (
        f"{cap(period['label'])}, vous avez consommé {fmt_kwh(data['consumption_kwh'])}, "
        f"dont {fmt_kwh(data['import_kwh'])} importés du réseau "
        f"(autonomie : {fmt_pct(data['autonomy_pct'])}). "
        f"Puissance actuelle : {fmt_power(data['current_load_w'])}."
    )


def render_top_appareil(data: dict) -> str:
    period = data["period"]
    if not data["has_data"]:
        return _no_data(period)
    first, *others = data["ranking"]
    where = f" dans la pièce « {data['room']} »" if data["room"] else ""
    text = (
        f"{cap(period['label'])}{where}, l'appareil qui consomme le plus est « {first['name']} » : "
        f"{fmt_kwh(first['energy_kwh'])} ({fmt_pct(first['share_pct'])} du total)."
    )
    if others:
        text += " Suivent " + _join(
            [f"« {item['name']} » ({fmt_kwh(item['energy_kwh'])}, {fmt_pct(item['share_pct'])})" for item in others]
        ) + "."
    return text


def render_conso_appareil(data: dict) -> str:
    if data.get("device_id") is None:
        known = _join([f"« {name} »" for name in data["known_devices"]])
        if data.get("device_query"):
            return (
                f"Je ne trouve aucun appareil correspondant à « {data['device_query']} ». "
                f"Appareils connus : {known}."
            )
        return f"De quel appareil parlez-vous ? Appareils connus : {known}."
    if not data["is_on"]:
        state = "est éteint (0 W)" if data["power_w"] == 0 else f"est éteint ({fmt_power(data['power_w'])})"
    else:
        running = " (programme en cours)" if data["running"] else ""
        state = f"consomme actuellement {fmt_power(data['power_w'])}{running}"
    text = f"« {data['name']} » {state}."
    period = data["period"]
    if period["key"] != "now":
        if not data["has_data"]:
            text += f" Je n'ai aucune mesure enregistrée pour lui {period['label']}."
        else:
            text += (
                f" {cap(period['label'])}, il a consommé {fmt_kwh(data['energy_kwh'])} "
                f"({fmt_pct(data['share_pct'])} de la consommation totale)."
            )
    return text


def render_production_solaire(data: dict) -> str:
    period = data["period"]
    now = f"Production actuelle : {fmt_power(data['pv_w'])} (météo : {WEATHER_FR.get(data['weather'], data['weather'])})."
    if not data["has_data"]:
        return _no_data(period, "mesure de production") + " " + now
    label = "Depuis minuit" if period["key"] == "now" else cap(period["label"])
    return (
        f"{label}, vos panneaux ont produit {fmt_kwh(data['production_kwh'])}, "
        f"dont {fmt_pct(data['self_consumption_pct'])} autoconsommés "
        f"({fmt_kwh(data['export_kwh'])} injectés sur le réseau). {now}"
    )


def _battery_flow(battery_w: float, state: str) -> str:
    if state == "charge":
        return f"en charge à {fmt_power(battery_w)}"
    if state == "decharge":
        return f"en décharge à {fmt_power(battery_w)}"
    return "au repos"


def render_etat_instantane(data: dict) -> str:
    state = "charge" if data["battery_w"] > 1 else "decharge" if data["battery_w"] < -1 else "repos"
    if data["grid_import_w"] > 1:
        grid = f"import de {fmt_power(data['grid_import_w'])} depuis le réseau"
    elif data["grid_export_w"] > 1:
        grid = f"export de {fmt_power(data['grid_export_w'])} vers le réseau"
    else:
        grid = "aucun échange avec le réseau"
    text = (
        f"En ce moment : consommation {fmt_power(data['load_w'])}, "
        f"production solaire {fmt_power(data['pv_w'])} "
        f"(météo : {WEATHER_FR.get(data['weather'], data['weather'])}). "
        f"Batterie à {fmt_pct(data['soc_pct'])}, {_battery_flow(data['battery_w'], state)} ; {grid}."
    )
    if data["top_devices"]:
        text += " Appareils les plus actifs : " + _join(
            [f"« {item['name']} » ({fmt_power(item['power_w'])})" for item in data["top_devices"]]
        ) + "."
    if data["overload"]:
        text += f" Attention : le seuil de {fmt_power(data['house_max_power_w'])} est dépassé."
    if data["has_active_alerts"]:
        text += " Des alertes sont en attente dans la page Alertes."
    return text


def render_batterie(data: dict) -> str:
    return (
        f"Votre batterie est chargée à {fmt_pct(data['soc_pct'])} "
        f"(capacité {fmt_kwh(data['capacity_kwh'])}) et elle est "
        f"{_battery_flow(data['battery_w'], data['state'])}. "
        f"Énergie encore utilisable avant le seuil minimal de {fmt_pct(data['soc_min_pct'])} : "
        f"{fmt_kwh(data['available_kwh'])}."
    )


_ALERT_LABELS = {
    "house_threshold": "surcharge de la maison",
    "device_threshold": "appareil au-dessus de son seuil",
    "battery_low": "batterie faible",
}


def render_alertes(data: dict) -> str:
    if data["count"] == 0:
        return "Aucune alerte active : tout est normal."
    plural = "s" if data["count"] > 1 else ""
    by_type = _join(
        [f"{count} {_ALERT_LABELS.get(kind, kind)}" for kind, count in data["count_by_type"].items()]
    )
    lines = [f"Vous avez {data['count']} alerte{plural} active{plural} ({by_type}). Les plus récentes :"]
    for alert in data["alerts"][:3]:
        if alert["type"] == "battery_low":
            detail = f"{fmt_pct(alert['value_w'])} pour un seuil de {fmt_pct(alert['threshold_w'])}"
        else:
            detail = f"{fmt_power(alert['value_w'])} pour un seuil de {fmt_power(alert['threshold_w'])}"
        label = _ALERT_LABELS.get(alert["type"], alert["type"])
        who = f" ({alert['device_name']})" if alert["device_name"] else ""
        line = f"• {cap(label)}{who} : {detail}"
        if alert["culprits"]:
            line += ". Responsables : " + _join(
                [f"{c['name']} ({fmt_power(c['power_w'])})" for c in alert["culprits"]]
            )
        lines.append(line + ".")
    return "\n".join(lines)


def render_cout(data: dict) -> str:
    period = data["period"]
    if not data["has_data"]:
        return _no_data(period)
    label = "Depuis minuit" if period["key"] == "now" else cap(period["label"])
    return (
        f"{label}, l'électricité vous a coûté {fmt_eur(data['net_cost_eur'])} : "
        f"{fmt_kwh(data['import_kwh'])} importés × {fmt_rate(data['tariff_eur_kwh'])} €/kWh "
        f"= {fmt_eur(data['import_cost_eur'])}, moins {fmt_kwh(data['export_kwh'])} exportés × "
        f"{fmt_rate(data['export_credit_eur_kwh'])} €/kWh = {fmt_eur(data['export_credit_eur'])}. "
        f"Émissions liées à l'import : {fr_num(data['co2_kg'], 2)} kg CO₂ "
        f"({fmt_rate(data['grid_co2_kg_kwh'])} kg CO₂/kWh)."
    )


def _render_recommendation(rec: dict, period: dict) -> str:
    if rec["kind"] == "top_device":
        text = (
            f"« {rec['name']} » représente {fmt_pct(rec['share_pct'])} de votre consommation "
            f"{period['label']}, dont {fmt_pct(rec['off_solar_pct'])} hors heures solaires."
        )
        if rec["off_solar_pct"] >= 50:
            text += (
                " Programmez cet appareil en milieu de journée pour utiliser votre production solaire."
                if rec["shiftable"]
                else " Si possible, décalez son fonctionnement vers les heures ensoleillées (programmateur)."
            )
        else:
            text += " Il fonctionne déjà surtout pendant les heures solaires."
        return text
    if rec["kind"] == "export":
        devices = _join([f"« {name} »" for name in rec["shiftable_devices"]]) or "vos appareils programmables"
        return (
            f"Vous avez injecté {fmt_kwh(rec['export_kwh'])} sur le réseau : les consommer vous-même "
            f"aurait évité environ {fmt_eur(rec['potential_saving_eur'])} d'achat. "
            f"Lancez {devices} quand le solaire produit."
        )
    if rec["kind"] == "night_base_load":
        return (
            f"Votre consommation de fond la nuit ({rec['start_hour']}h-{rec['end_hour']}h) est de "
            f"{fmt_power(rec['base_load_w'])} en moyenne : coupez les veilles inutiles."
        )
    return ""


def render_reduire_facture(data: dict) -> str:
    if not data["has_data"]:
        return _no_data(data["period"])
    text = render_cout(data["cost"]).split(" Émissions")[0]
    if not data["recommendations"]:
        return text + " Je n'ai pas assez de données pour formuler des recommandations chiffrées."
    lines = [text, "Pistes d'économie tirées de vos données :"]
    lines += [f"• {_render_recommendation(rec, data['period'])}" for rec in data["recommendations"]]
    return "\n".join(lines)


def render_bon_moment(data: dict) -> str:
    weather = WEATHER_FR.get(data["weather"], data["weather"])
    if data["device_id"] is None:
        if data["surplus_w"] > 0:
            return (
                f"Pour quel appareil ? En ce moment, le surplus solaire est de {fmt_power(data['surplus_w'])} "
                f"(production {fmt_power(data['pv_w'])}, consommation {fmt_power(data['load_w'])})."
            )
        return (
            "Pour quel appareil ? En ce moment, il n'y a pas de surplus solaire "
            f"(production {fmt_power(data['pv_w'])}, consommation {fmt_power(data['load_w'])})."
        )
    name, power = data["name"], fmt_power(data["device_power_w"])
    verdict = data["verdict"]
    if verdict == "oui":
        text = (
            f"Oui : le surplus solaire actuel ({fmt_power(data['surplus_w'])}) couvre la puissance "
            f"de « {name} » ({power}). Batterie à {fmt_pct(data['soc_pct'])}, météo {weather}."
        )
    elif verdict == "plutot_non":
        text = (
            f"Plutôt non : le surplus solaire actuel ({fmt_power(data['surplus_w'])}) ne couvre que "
            f"{fmt_pct(data['coverage_pct'])} de la puissance de « {name} » ({power}) ; le reste "
            f"viendrait de la batterie ({fmt_pct(data['soc_pct'])}) ou du réseau."
        )
    elif data["night"]:
        text = (
            f"Non : il fait nuit, les panneaux ne produisent rien ({fmt_power(data['pv_w'])}). "
            f"« {name} » ({power}) tirerait sur la batterie ({fmt_pct(data['soc_pct'])}) puis sur le réseau."
        )
    else:
        text = (
            f"Non : pas assez de surplus solaire pour « {name} » ({power}) — production "
            f"{fmt_power(data['pv_w'])}, consommation {fmt_power(data['load_w'])}, météo {weather}."
        )
    slot = data["best_slot"]
    if verdict != "oui":
        if slot is None:
            text += " Je n'ai pas assez d'historique de production pour proposer un créneau."
        else:
            day = "aujourd'hui" if slot["day"] == "today" else "demain"
            surplus = (
                f"surplus moyen {fmt_power(slot['avg_surplus_w'])}"
                if slot["avg_surplus_w"] > 0
                else "mais la consommation y dépasse souvent la production"
            )
            text += (
                f" Meilleur créneau : {day} entre {slot['hour']}h et {slot['hour_end']}h, avec en moyenne "
                f"{fmt_power(slot['avg_pv_w'])} de production ({surplus}, "
                f"moyenne des {data['history_days']} derniers jours)."
            )
    return text


def render_anomalies(data: dict) -> str:
    if data["count"] == 0:
        return (
            f"Aucune consommation anormale détectée à {data['hour']}h : les {data['checked']} appareils "
            f"analysés restent dans leur plage habituelle (comparaison avec les {data['history_days']} "
            f"derniers jours à la même heure, seuil z > {fr_num(data['z_threshold'], 0)})."
        )
    plural = "s" if data["count"] > 1 else ""
    lines = [
        f"{data['count']} appareil{plural} consomme{'nt' if plural else ''} anormalement "
        f"(comparaison avec les {data['history_days']} derniers jours à {data['hour']}h, seuil z > "
        f"{fr_num(data['z_threshold'], 0)}) :"
    ]
    for item in data["anomalies"]:
        lines.append(
            f"• « {item['name']} » : {fmt_power(item['power_w'])} contre {fmt_power(item['mean_w'])} "
            f"en moyenne, écart de {fr_num(item['z_score'], 1)} σ (niveau {item['level']})."
        )
    return "\n".join(lines)


HELP_TEXT = (
    "Je suis l'assistant SmartWatt. Je réponds uniquement à partir des données de votre "
    "maison simulée. Vous pouvez me demander par exemple :\n"
    "• Qu'est-ce qui se passe maintenant ?\n"
    "• Quel appareil consomme le plus aujourd'hui ?\n"
    "• Combien consomme le frigo ?\n"
    "• Est-ce le bon moment pour lancer le lave-linge ?\n"
    "• Quels appareils consomment anormalement ?\n"
    "• Combien m'a coûté l'électricité ce mois-ci ?"
)


def render_salutation(_: dict) -> str:
    return "Bonjour ! " + HELP_TEXT


def render_aide(_: dict) -> str:
    return HELP_TEXT


def render_inconnu(_: dict) -> str:
    return (
        "Je n'ai pas compris votre question, et je préfère ne rien inventer. "
        "Je peux vous renseigner sur votre consommation, la production solaire, la batterie, "
        "les alertes, les anomalies ou votre facture. Essayez une des suggestions ci-dessous."
    )


RENDERERS = {
    "consommation_totale": render_consommation_totale,
    "top_appareil": render_top_appareil,
    "conso_appareil": render_conso_appareil,
    "production_solaire": render_production_solaire,
    "etat_instantane": render_etat_instantane,
    "batterie": render_batterie,
    "alertes": render_alertes,
    "cout": render_cout,
    "reduire_facture": render_reduire_facture,
    "bon_moment": render_bon_moment,
    "anomalies": render_anomalies,
    "salutation": render_salutation,
    "aide": render_aide,
    "inconnu": render_inconnu,
}
