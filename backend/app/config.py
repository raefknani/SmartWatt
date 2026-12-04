import os
from pathlib import Path

from dotenv import load_dotenv

# Charge le .env de la racine du projet (créé par `elevenlabs onboard init`)
# AVANT toute lecture de variable. Les variables déjà définies (Vercel, shell)
# restent prioritaires : override=False.
load_dotenv(Path(__file__).resolve().parents[2] / ".env", override=False)


DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./smartwatt.db")
SEED = int(os.getenv("SEED", "42"))
TICK_SECONDS = int(os.getenv("TICK_SECONDS", "2"))
SIM_MINUTES_PER_TICK = int(os.getenv("SIM_MINUTES_PER_TICK", "5"))
BACKFILL_DAYS = int(os.getenv("BACKFILL_DAYS", "30"))
PV_PEAK_W = int(os.getenv("PV_PEAK_W", "5000"))
PV_SYSTEM_EFFICIENCY = float(os.getenv("PV_SYSTEM_EFFICIENCY", "0.85"))
BATTERY_CAPACITY_WH = int(os.getenv("BATTERY_CAPACITY_WH", "10000"))
BATTERY_MAX_CHARGE_W = int(os.getenv("BATTERY_MAX_CHARGE_W", "3000"))
BATTERY_MAX_DISCHARGE_W = int(os.getenv("BATTERY_MAX_DISCHARGE_W", "3000"))
BATTERY_EFFICIENCY = float(os.getenv("BATTERY_EFFICIENCY", "0.95"))
BATTERY_SOC_MIN = float(os.getenv("BATTERY_SOC_MIN", "0.10"))
BATTERY_SOC_MAX = float(os.getenv("BATTERY_SOC_MAX", "1.0"))
PRICE_IMPORT_PER_KWH = float(os.getenv("PRICE_IMPORT_PER_KWH", "0.20"))
PRICE_EXPORT_PER_KWH = float(os.getenv("PRICE_EXPORT_PER_KWH", "0.08"))
CURRENCY = os.getenv("CURRENCY", "€")
DEFAULT_HOUSE_MAX_POWER_W = int(os.getenv("DEFAULT_HOUSE_MAX_POWER_W", "6000"))
# Valeurs par défaut de GET /api/settings (identiques à l'ancien localStorage du frontend).
DEFAULT_TARIFF_EUR_KWH = float(os.getenv("DEFAULT_TARIFF_EUR_KWH", "0.25"))
DEFAULT_EXPORT_CREDIT_EUR_KWH = float(os.getenv("DEFAULT_EXPORT_CREDIT_EUR_KWH", "0"))
DEFAULT_GRID_CO2_KG_KWH = float(os.getenv("DEFAULT_GRID_CO2_KG_KWH", "0.4"))
# Couche LLM optionnelle du chatbot (désactivée : moteur d'intentions pur Python).
CHAT_LLM_ENABLED = os.getenv("CHAT_LLM_ENABLED", "false").strip().lower() in {"1", "true", "yes"}


def _cors_origins() -> list[str]:
    value = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    )
    origins = [
        origin.strip()
        for origin in value.split(",")
        if origin.strip()
    ]
    origins.append("https://smartwatt-nu.vercel.app")
    return list(dict.fromkeys(origins))


CORS_ORIGINS = _cors_origins()


# --- Voix (ElevenLabs) : la clé ELEVENLABS_API_KEY reste côté serveur ---------
ELEVENLABS_VOICE_ID = os.getenv("ELEVENLABS_VOICE_ID", "JBFqnCBsd6RMkjVDRZzb")  # George (voix prédéfinie)
ELEVENLABS_TTS_MODEL = os.getenv("ELEVENLABS_TTS_MODEL", "eleven_v4")
ELEVENLABS_STT_MODEL = os.getenv("ELEVENLABS_STT_MODEL", "scribe_v3")


def voice_enabled() -> bool:
    return bool(os.getenv("ELEVENLABS_API_KEY"))
