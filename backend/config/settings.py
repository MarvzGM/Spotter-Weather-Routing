"""Settings read from the environment. The backend is stateless: no DATABASES entry, no auth,
sessions or admin apps, and DRF runs with no authentication (plan T4), so nothing needs a table."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _env_bool(name: str, default: bool = False) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


DEBUG = _env_bool("DJANGO_DEBUG")
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if DEBUG or os.environ.get("PYTEST_VERSION"):
        SECRET_KEY = "local-only-not-secret"
    else:
        raise RuntimeError("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is off")

def allowed_hosts(env) -> list[str]:
    """DJANGO_ALLOWED_HOSTS, plus on Vercel the deployment's own hostnames, which Vercel sets itself (plan T10)."""
    hosts = [h for h in env.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h]
    if env.get("VERCEL") == "1":
        for name in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
            host = env.get(name, "")
            if host and host not in hosts:
                hosts.append(host)
    return hosts


ALLOWED_HOSTS = allowed_hosts(os.environ)

INSTALLED_APPS = [
    "rest_framework",
    "routing",
]

MIDDLEWARE = [
    "routing.api.middleware.RequestIdMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
APPEND_SLASH = False

USE_TZ = True
TIME_ZONE = "UTC"

# --- providers --------------------------------------------------------------------------------
PROVIDER_MODE = os.environ.get("PROVIDER_MODE", "live")  # "fixture" serves recorded answers
TOMTOM_API_KEY = os.environ.get("TOMTOM_API_KEY", "")

# --- cache: Upstash Redis when REDIS_URL is set, local memory otherwise -----------------------
if os.environ.get("REDIS_URL"):
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": os.environ["REDIS_URL"]}}
else:
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

# --- API --------------------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "UNAUTHENTICATED_USER": None,
    "UNAUTHENTICATED_TOKEN": None,
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "EXCEPTION_HANDLER": "routing.api.errors.exception_handler",
}
THROTTLE_PLAN = os.environ.get("THROTTLE_PLAN", "10/min")
THROTTLE_GEOCODE = os.environ.get("THROTTLE_GEOCODE", "60/min")
INCIDENT_DAILY_CAP = int(os.environ.get("INCIDENT_DAILY_CAP", "80"))  # ≈ 2,400 a month, under TomTom's 2,500
TRUSTED_PROXY = os.environ.get("VERCEL") == "1"
DATA_UPLOAD_MAX_MEMORY_SIZE = 16 * 1024  # a trip request is well under 1 KB

# --- security headers (the CSP is set at Vercel, T10) -----------------------------------------
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https") if TRUSTED_PROXY else None
SECURE_HSTS_SECONDS = 0 if DEBUG else 31_536_000
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "WARNING"},
}
