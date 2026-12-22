# This image is the parse container for the API Worker.
FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml ./
# pypdf imports at startup. fonttools decodes CFF Type1 fonts in the annual report.
# The CPU torch wheel is smaller than the default GPU wheel. GLiNER finds the names.
# Torch 2.16 removed torch.jit.script. GLiNER still imports a transformers 4 file that uses it.
RUN pip install --no-cache-dir "torch==2.15.0" --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir "pypdf>=5.1.0" "fonttools>=4.55.0" "gliner>=0.2.16" "tiktoken>=0.8.0" "sentencepiece>=0.2.0" "protobuf>=5.0.0" "transformers>=4.51.3,<5"
COPY src /app/src
ENV PYTHONPATH=/app/src
ENV HF_HOME=/opt/hf
RUN python -c "from ingest.entity_spans import load_model; load_model()"
EXPOSE 8080
CMD ["python", "-m", "ingest.health"]
