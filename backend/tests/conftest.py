import pytest
from django.core.cache import cache


@pytest.fixture(autouse=True)
def _fixture_mode_and_clean_cache(settings):
    """Every test answers from recorded provider files and starts with an empty cache. No test is
    marked for database access, so any query against a database fails the run (plan T4)."""
    settings.PROVIDER_MODE = "fixture"
    settings.TOMTOM_API_KEY = "test-key"
    cache.clear()
    yield
    cache.clear()
