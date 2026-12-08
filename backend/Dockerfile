# AquaTrace API — production image (Render, or docker-compose.prod.yml)
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    APP_ENV=production \
    FLASK_APP=wsgi.py \
    PORT=8000

WORKDIR /app

# Pillow wheels bundle libjpeg/zlib; curl is only for the container health check.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

RUN useradd --create-home --uid 10001 appuser \
    && mkdir -p /app/uploads \
    && chown -R appuser /app
USER appuser

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT}/api/v1/health" || exit 1

# Apply migrations (RUN_MIGRATIONS=0 skips), optionally seed an empty DB
# (SEED_DEMO_IF_EMPTY=1 — handy on hosts without a shell), then serve.
CMD ["sh", "-c", "if [ \"${RUN_MIGRATIONS:-1}\" = \"1\" ]; then flask db upgrade && flask seed-if-empty; fi && exec gunicorn -c gunicorn.conf.py wsgi:app"]
