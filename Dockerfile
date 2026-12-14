FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM ghcr.io/astral-sh/uv:0.10.5 AS uv
FROM python:3.12-slim-bookworm AS python

FROM base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund

FROM dependencies AS build
COPY next.config.ts next-env.d.ts tsconfig.json eslint.config.mjs ./
COPY design_system_mandato360/tokens.css ./design_system_mandato360/
COPY src/ ./src/
COPY tests/ ./tests/
COPY scripts/ ./scripts/
COPY public/ ./public/
RUN npm run check && npm run build

FROM python AS api-build
WORKDIR /opt/mandato360-api
ENV UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never
COPY --from=uv /uv /usr/local/bin/uv
COPY api/pyproject.toml api/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY api/src ./src
RUN uv sync --locked --no-dev --no-editable

FROM python AS production
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_VISUALIZACAO_PREFIX=dep_estaduais \
    HOSTNAME=0.0.0.0 \
    PORT=8501

RUN apt-get update \
    && apt-get install -y --no-install-recommends libatomic1 libstdc++6 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --create-home mandato360

COPY --from=base /usr/local/bin/node /usr/local/bin/node
COPY --from=api-build /opt/mandato360-api/.venv /opt/mandato360-api/.venv
COPY --from=build --chown=mandato360:mandato360 /app/.next/standalone ./
COPY scripts/start-container.mjs scripts/check-container.mjs ./

USER mandato360
EXPOSE 8501

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "check-container.mjs"]

CMD ["node", "start-container.mjs"]
