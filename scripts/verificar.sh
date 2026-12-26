#!/usr/bin/env bash
# Confere o painel no ar: tela, API e cada camada do GeoServer. Sai com erro se algo falhar.
set -uo pipefail

PAINEL="${1:-http://127.0.0.1:${PORTA_PAINEL:-8085}}"
CORPO="$(mktemp)"
trap 'rm -f "$CORPO"' EXIT
falhas=0

conferir() { # conferir <nome> <endereço> <tipo esperado> <texto que precisa aparecer>
  local resposta
  resposta="$(curl -sS --globoff --max-time 60 -o "$CORPO" -w '%{http_code} %{content_type}' "$PAINEL$2" 2>&1)"
  if [[ "$resposta" == "200 $3"* ]] && grep -qa -- "$4" "$CORPO"; then
    echo "ok     $1"
  else
    echo "FALHOU $1: $resposta $(head -c 200 "$CORPO" | tr -d '\0')"
    falhas=$((falhas + 1))
  fi
}

conferir "tela"            /                                         text/html            'Caconde'
conferir "clima"           '/api/clima?inicio=2014-02&fim=2014-02'   application/json     '"nivel_seca":3'
conferir "clima em CSV"    /api/clima.csv                            text/csv             'spi_3'
conferir "ponto no centro" '/api/setores/ponto?lon=-46.644&lat=-21.5285' application/json '"situacao":"Urbana"'
conferir "ponto fora"      '/api/setores/ponto?lon=-48&lat=-20'      application/json     '^null$'
conferir "setores"         /api/setores.geojson                      application/geo+json '"MultiPolygon"'

mapa='/mapas?service=WMS&version=1.1.1&request=GetMap&srs=EPSG:4326&bbox=-46.8,-21.7,-46.45,-21.4&width=300&height=257&format=image/png'
for camada in limite_caconde municipio exposicao_setor cobertura relevo_sombreado spi3; do
  conferir "camada $camada" "$mapa&layers=$camada&styles=" image/png 'PNG'
done
conferir "camada spi3 em junho de 2024" "$mapa&layers=spi3&styles=&time=2024-06-01" image/png 'PNG'

codigo="$(curl -s -o /dev/null -w '%{http_code}' -X POST "$PAINEL/mapas")"
if [[ "$codigo" == 403 ]]; then echo "ok     mapas só aceitam leitura"; else
  echo "FALHOU mapas aceitaram POST: $codigo"; falhas=$((falhas + 1)); fi

if (( falhas > 0 )); then
  echo "$falhas falha(s)."
  exit 1
fi
echo "Tudo certo."
