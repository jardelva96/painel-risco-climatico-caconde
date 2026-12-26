FROM python:3.13-slim-bookworm

# gdal-bin traz gdalwarp, gdal_translate e gdaldem, usados pelos scripts Bash.
RUN apt-get update \
 && apt-get install -y --no-install-recommends gdal-bin curl unzip jq \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app/etl
COPY etl/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY etl/ ./
COPY scripts/ /app/scripts/

ENV PYTHONUNBUFFERED=1 DADOS=/app/dados
CMD ["python", "-m", "painel_etl", "carregar"]
