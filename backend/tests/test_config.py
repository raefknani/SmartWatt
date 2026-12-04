from app.config import _cors_origins


def test_cors_origins_always_include_production_frontend(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "https://preview.example")

    assert _cors_origins() == [
        "https://preview.example",
        "https://smartwatt-nu.vercel.app",
    ]


def test_cors_origins_include_local_defaults_when_unset(monkeypatch):
    monkeypatch.delenv("CORS_ORIGINS", raising=False)

    assert _cors_origins() == [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://smartwatt-nu.vercel.app",
    ]
