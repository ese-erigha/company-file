# This image is the parse container for the API Worker.
FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml ./
# pypdf imports at startup. fonttools decodes CFF Type1 fonts in the annual report.
RUN pip install --no-cache-dir "pypdf>=5.1.0" "fonttools>=4.55.0"
COPY src /app/src
ENV PYTHONPATH=/app/src
EXPOSE 8080
CMD ["python", "-m", "ingest.health"]
