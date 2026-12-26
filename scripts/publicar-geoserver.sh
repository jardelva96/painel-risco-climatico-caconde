#!/usr/bin/env bash
# Publica no GeoServer, pela API REST, as camadas do PostGIS e os GeoTIFF.
# Pode rodar quantas vezes for preciso: o que já existe é atualizado.
set -euo pipefail

GEOSERVER="${GEOSERVER_URL:-http://geoserver:8080/geoserver}"
: "${GEOSERVER_ADMIN_USER:?defina GEOSERVER_ADMIN_USER}" "${GEOSERVER_ADMIN_PASSWORD:?defina GEOSERVER_ADMIN_PASSWORD}"
: "${POSTGRES_USER:?defina POSTGRES_USER}" "${POSTGRES_PASSWORD:?defina POSTGRES_PASSWORD}" "${POSTGRES_DB:?defina POSTGRES_DB}"
PROCESSADOS="${DADOS:-/app/dados}/processados"
ESTILOS="${ESTILOS:-/app/geoserver/estilos}"
AREA=painel
TEMPORARIOS="$(mktemp -d)"
trap 'rm -rf "$TEMPORARIOS"' EXIT

# A senha vai em arquivo para não aparecer na lista de processos.
printf 'user = "%s:%s"\n' "$GEOSERVER_ADMIN_USER" "$GEOSERVER_ADMIN_PASSWORD" > "$TEMPORARIOS/acesso"
chmod 600 "$TEMPORARIOS/acesso"

rest() { # rest <método> <caminho> [opções do curl]
  local metodo="$1" caminho="$2"; shift 2
  curl --silent --show-error --fail-with-body --config "$TEMPORARIOS/acesso" \
       -X "$metodo" "$GEOSERVER/rest/$caminho" "$@"
}
existe() { rest GET "$1.json" -o /dev/null 2>/dev/null; }

esperar_geoserver() {
  local tentativa
  for tentativa in $(seq 1 60); do
    if rest GET about/version.json -o /dev/null 2>/dev/null; then return 0; fi
    sleep 3
  done
  echo "ERRO: o GeoServer não respondeu em 3 minutos." >&2
  return 1
}

publicar_estilo() { # publicar_estilo <nome>
  local nome="$1" base="workspaces/$AREA/styles"
  existe "$base/$nome" || rest POST "$base" -H 'Content-Type: application/json' \
    -d "{\"style\":{\"name\":\"$nome\",\"filename\":\"$nome.sld\"}}" -o /dev/null
  rest PUT "$base/$nome" -H 'Content-Type: application/vnd.ogc.sld+xml' \
    --data-binary "@$ESTILOS/$nome.sld" -o /dev/null
}

associar_estilos() { # associar_estilos <camada> <padrão> [alternativos...]
  local camada="$1" padrao="$2"; shift 2
  jq -n --arg area "$AREA" --arg padrao "$padrao" '
      {layer: {defaultStyle: {name: $padrao, workspace: $area},
               styles: {style: [$ARGS.positional[] | {name: ., workspace: $area}]}}}' \
      --args "$@" > "$TEMPORARIOS/camada.json"
  rest PUT "layers/$AREA:$camada" -H 'Content-Type: application/json' \
    --data-binary "@$TEMPORARIOS/camada.json" -o /dev/null
}

ligar_postgis() {
  jq -n '{dataStore: {name: "postgis", type: "PostGIS", enabled: true, connectionParameters: {entry: [
      {"@key": "dbtype", "$": "postgis"}, {"@key": "host", "$": "banco"}, {"@key": "port", "$": "5432"},
      {"@key": "schema", "$": "public"}, {"@key": "Expose primary keys", "$": "true"},
      {"@key": "database", "$": env.POSTGRES_DB}, {"@key": "user", "$": env.POSTGRES_USER},
      {"@key": "passwd", "$": env.POSTGRES_PASSWORD}]}}}' > "$TEMPORARIOS/postgis.json"
  local base="workspaces/$AREA/datastores"
  if existe "$base/postgis"; then
    rest PUT "$base/postgis" -H 'Content-Type: application/json' --data-binary "@$TEMPORARIOS/postgis.json" -o /dev/null
  else
    rest POST "$base" -H 'Content-Type: application/json' --data-binary "@$TEMPORARIOS/postgis.json" -o /dev/null
  fi
}

publicar_tabela() { # publicar_tabela <tabela> <título>
  local base="workspaces/$AREA/datastores/postgis/featuretypes"
  existe "$base/$1" && return 0
  jq -n --arg nome "$1" --arg titulo "$2" \
    '{featureType: {name: $nome, nativeName: $nome, title: $titulo, srs: "EPSG:4674", projectionPolicy: "FORCE_DECLARED"}}' |
    rest POST "$base" -H 'Content-Type: application/json' --data-binary @- -o /dev/null
}

publicar_geotiff() { # publicar_geotiff <nome>
  rest PUT "workspaces/$AREA/coveragestores/$1/file.geotiff?configure=first&coverageName=$1" \
    -H 'Content-Type: image/tiff' --data-binary "@$PROCESSADOS/$1.tif" -o /dev/null
}

publicar_spi_no_tempo() {
  # ImageMosaic: vários GeoTIFF viram uma camada só, e a data sai do nome do arquivo.
  local pasta="$TEMPORARIOS/spi3" camada="workspaces/$AREA/coveragestores/spi3"
  mkdir "$pasta"
  cp "$PROCESSADOS"/spi3/*.tif "$pasta/"
  printf 'regex=[0-9]{8}\n' > "$pasta/timeregex.properties"
  cat > "$pasta/indexer.properties" <<'FIM'
TimeAttribute=mes
Schema=*the_geom:Polygon,location:String,mes:java.util.Date
PropertyCollectors=TimestampFileNameExtractorSPI[timeregex](mes)
FIM
  (cd "$pasta" && python3 -m zipfile -c ../spi3.zip ./*)
  existe "$camada" && rest DELETE "$camada?recurse=true&purge=all" -o /dev/null
  rest PUT "$camada/file.imagemosaic?configure=first&coverageName=spi3" \
    -H 'Content-Type: application/zip' --data-binary "@$TEMPORARIOS/spi3.zip" -o /dev/null
  rest PUT "$camada/coverages/spi3" -H 'Content-Type: application/json' -o /dev/null -d '{
    "coverage": {"enabled": true, "title": "Índice de seca SPI-3", "metadata": {"entry": [
      {"@key": "time", "dimensionInfo": {"enabled": true, "presentation": "LIST",
        "units": "ISO8601", "defaultValue": {"strategy": "MAXIMUM"}}}]}}}'
}

echo "Esperando o GeoServer em $GEOSERVER"
esperar_geoserver
existe "workspaces/$AREA" || rest POST workspaces -H 'Content-Type: application/json' \
  -d "{\"workspace\":{\"name\":\"$AREA\"}}" -o /dev/null

for arquivo in "$ESTILOS"/*.sld; do publicar_estilo "$(basename "$arquivo" .sld)"; done

ligar_postgis
publicar_tabela limite_caconde "Limite de Caconde"
publicar_tabela municipio "Municípios vizinhos"
publicar_tabela exposicao_setor "Exposição por setor censitário"
publicar_geotiff relevo_sombreado
publicar_geotiff cobertura
publicar_spi_no_tempo

associar_estilos limite_caconde limite_caconde
associar_estilos municipio municipios
associar_estilos exposicao_setor exposicao sem_rede sensiveis propriedades
associar_estilos relevo_sombreado relevo
associar_estilos cobertura cobertura
associar_estilos spi3 spi

echo "Camadas publicadas:"
rest GET "workspaces/$AREA/layers.json" | jq -r '.layers.layer[].name | "  " + .'
