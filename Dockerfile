# BriefReady as one container: FastAPI serves the API and the built frontend on one origin.
# Used by the Hugging Face Space (Docker SDK, port 7860). Keys come from the host's secrets as
# environment variables; no .env file is copied into the image.

# --- build the frontend -------------------------------------------------------
FROM node:26-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts
COPY frontend/ ./
RUN npm run build

# --- runtime --------------------------------------------------------------------
FROM python:3.13-slim
RUN useradd --create-home --uid 1000 user
WORKDIR /app/backend
COPY backend/pyproject.toml ./
COPY backend/app ./app
RUN pip install --no-cache-dir .
# Saved, labelled responses for the example request: the demo still works if the free API
# quota runs out (the UI says when saved responses were used).
COPY backend/tests/fixtures/llm_responses /app/fixtures
COPY --from=web /web/dist /app/web

ENV FRONTEND_DIST=/app/web \
    FIXTURE_DIR=/app/fixtures \
    LLM_PROVIDER_ORDER=gemini,groq,fixture \
    CORS_ORIGINS="" \
    PYTHONUNBUFFERED=1
USER user
EXPOSE 7860
# The platform's proxy sets X-Forwarded-For; the overall AI rate cap does not depend on it.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860", \
     "--proxy-headers", "--forwarded-allow-ips", "*"]
