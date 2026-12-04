"""Détection d'anomalies : règle statistique PROVISOIRE (z-score).

Ce module est volontairement isolé : quand le modèle Isolation Forest sera prêt,
il suffira de remplacer `detect_power_anomalies` en gardant la même signature
et le même format de sortie. Aucun autre fichier n'aura à changer.

Principe : pour chaque appareil, on compare la puissance actuelle à la moyenne
et à l'écart-type des mesures du MÊME appareil, à la MÊME heure, sur les
7 jours précédents. z = (actuel - moyenne) / écart-type. Au-delà de 3 : anomalie.
"""
import statistics

Z_THRESHOLD = 3.0
MIN_SAMPLES = 12          # en dessous, historique jugé insuffisant
MIN_STD_W = 5.0           # plancher absolu de l'écart-type
MIN_STD_FRACTION = 0.05   # plancher relatif : 5 % de la puissance nominale


def anomaly_level(z_score: float) -> str:
    if z_score >= 10:
        return "très fort"
    if z_score >= 5:
        return "fort"
    return "modéré"


def detect_power_anomalies(
    current_power_w: dict[int, float],
    history_power_w: dict[int, list[float]],
    nominal_power_w: dict[int, float],
) -> dict:
    """Renvoie {"anomalies": [...], "checked": n, "insufficient_history": [ids]}.

    Le plancher sur l'écart-type évite qu'un appareil très stable (box internet)
    soit déclaré anormal pour un écart de quelques watts.
    Seules les SURconsommations (z > seuil) sont signalées.
    """
    anomalies = []
    insufficient = []
    for device_id, power_w in current_power_w.items():
        samples = history_power_w.get(device_id, [])
        if len(samples) < MIN_SAMPLES:
            insufficient.append(device_id)
            continue
        mean_w = statistics.fmean(samples)
        std_w = statistics.pstdev(samples)
        floor = max(MIN_STD_W, MIN_STD_FRACTION * nominal_power_w.get(device_id, 0.0))
        z_score = (power_w - mean_w) / max(std_w, floor)
        if z_score > Z_THRESHOLD:
            anomalies.append(
                {
                    "device_id": device_id,
                    "power_w": power_w,
                    "mean_w": mean_w,
                    "std_w": std_w,
                    "z_score": z_score,
                    "level": anomaly_level(z_score),
                    "samples": len(samples),
                }
            )
    anomalies.sort(key=lambda item: item["z_score"], reverse=True)
    return {
        "anomalies": anomalies,
        "checked": len(current_power_w) - len(insufficient),
        "insufficient_history": insufficient,
    }
