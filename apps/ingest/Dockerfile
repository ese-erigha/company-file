FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml ./
COPY src /app/src
ENV PYTHONPATH=/app/src
EXPOSE 8080
CMD ["python", "-m", "ingest.health"]
