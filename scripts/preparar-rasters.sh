#!/usr/bin/env bash
# Prepara os GeoTIFF que o GeoServer vai servir: relevo sombreado e cobertura do solo.
# Saída em Cloud Optimized GeoTIFF: blocos internos e pirâmides, para o mapa abrir rápido.
set -euo pipefail

DADOS="${DADOS:-$(cd "$(dirname "$0")/.." && pwd)/dados}"
BRUTOS="$DADOS/brutos"
SAIDA="$DADOS/processados"
TEMPORARIOS="$(mktemp -d)"
trap 'rm -rf "$TEMPORARIOS"' EXIT

# O sombreado precisa de metros nos três eixos, por isso a reprojeção para UTM 23S.
gdalwarp -q -overwrite -t_srs EPSG:31983 -tr 30 30 -r bilinear -dstnodata -9999 \
  "$BRUTOS/relevo.tif" "$TEMPORARIOS/relevo_utm.tif"
gdaldem hillshade -q -multidirectional -z 1.5 -compute_edges \
  "$TEMPORARIOS/relevo_utm.tif" "$TEMPORARIOS/sombra.tif"
gdal_translate -q -of COG -co COMPRESS=DEFLATE -co OVERVIEW_RESAMPLING=AVERAGE \
  "$TEMPORARIOS/sombra.tif" "$SAIDA/relevo_sombreado.tif"

# Classe não se mistura: vizinho mais próximo na reprojeção e moda nas pirâmides.
gdalwarp -q -overwrite -t_srs EPSG:31983 -tr 10 10 -r near -dstnodata 0 \
  -cutline "$SAIDA/municipios.gpkg" -cwhere "cod = '3508702'" -crop_to_cutline \
  "$BRUTOS/cobertura.tif" "$TEMPORARIOS/cobertura_caconde.tif"
gdal_translate -q -of COG -co COMPRESS=DEFLATE -co OVERVIEW_RESAMPLING=MODE \
  "$TEMPORARIOS/cobertura_caconde.tif" "$SAIDA/cobertura.tif"

for arquivo in relevo_sombreado cobertura; do
  printf '%s: %s\n' "$arquivo" "$(gdalinfo "$SAIDA/$arquivo.tif" | grep -m1 'Size is')"
done
