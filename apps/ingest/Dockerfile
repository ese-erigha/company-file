FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml ./
# The server imports pypdf as soon as it starts. The base image does not include it.
RUN pip install --no-cache-dir "pypdf>=5.1.0"
COPY src /app/src
ENV PYTHONPATH=/app/src
EXPOSE 8080
CMD ["python", "-m", "ingest.health"]
