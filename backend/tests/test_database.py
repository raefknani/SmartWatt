import pytest
from sqlalchemy import create_engine

from app.database import _normalize_database_url


@pytest.mark.parametrize(
    "url",
    [
        "postgres://user:password@host/database",
        "postgresql://user:password@host/database",
    ],
)
def test_postgres_urls_use_psycopg_driver(url):
    normalized = _normalize_database_url(url)
    engine = create_engine(normalized)
    try:
        assert engine.dialect.name == "postgresql"
        assert engine.dialect.driver == "psycopg"
    finally:
        engine.dispose()


def test_sqlite_url_is_unchanged():
    url = "sqlite:///./smartwatt.db"

    assert _normalize_database_url(url) == url
