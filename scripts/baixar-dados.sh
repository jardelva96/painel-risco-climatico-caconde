#!/usr/bin/env bash
# Baixa os dados públicos brutos para dados/brutos.
# Dos arquivos grandes (CHIRPS, relevo e cobertura do solo) lê só o recorte da
# região, direto da internet, usando o /vsicurl do GDAL.
# Pode ser interrompido e repetido: o que já foi baixado é pulado.
# Com ATUALIZAR=1, busca de novo o que muda com o tempo (temperatura, PIB e café).
set -euo pipefail

DADOS="${DADOS:-$(cd "$(dirname "$0")/.." && pwd)/dados}"
BRUTOS="$DADOS/brutos"
PRIMEIRO_ANO="${PRIMEIRO_ANO:-1990}"
PARALELOS="${PARALELOS:-8}"

# Janela regional da chuva: oeste norte leste sul (graus, WGS 84).
JANELA_CHUVA="-47.40 -20.80 -45.90 -22.30"
# Janela de Caconde e arredores para relevo e cobertura do solo.
JANELA_LOCAL="-46.95 -21.30 -46.35 -21.80"
# Ponto central do município, usado na série de temperatura.
LAT=-21.58
LON=-46.62

export GDAL_DISABLE_READDIR_ON_OPEN=EMPTY_DIR
export GDAL_HTTP_MAX_RETRY=5 GDAL_HTTP_RETRY_DELAY=3 GDAL_HTTP_TIMEOUT=60

mkdir -p "$BRUTOS/chuva"
avisar() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }

baixar() { # baixar <url> <destino> [de novo, mesmo que já exista]
  local url="$1" destino="$2"
  [[ -s "$destino" && -z "${3:-}" ]] && return 0
  curl --fail --silent --show-error --location --globoff \
       --retry 4 --retry-delay 3 --max-time 900 -o "$destino.parcial" "$url"
  mv "$destino.parcial" "$destino"
}

malhas_e_censo() {
  local malhas="https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais"
  local censo="https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/Agregados_por_Setor_csv"
  baixar "$malhas/malhas_municipais/municipio_2022/UFs/SP/SP_Municipios_2022.zip" "$BRUTOS/SP_Municipios_2022.zip"
  baixar "$malhas/malhas_municipais/municipio_2022/UFs/MG/MG_Municipios_2022.zip" "$BRUTOS/MG_Municipios_2022.zip"
  baixar "$malhas/malhas_de_setores_censitarios__divisoes_intramunicipais/censo_2022/setores/shp/UF/SP_setores_CD2022.zip" "$BRUTOS/SP_setores_CD2022.zip"
  baixar "$censo/Agregados_por_setores_demografia_BR.zip" "$BRUTOS/Agregados_por_setores_demografia_BR.zip"
  baixar "$censo/Agregados_por_setores_caracteristicas_domicilio2_BR_20250417.zip" "$BRUTOS/Agregados_por_setores_caracteristicas_domicilio2_BR_20250417.zip"
  baixar "https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/35_SP/3508702_CACONDE.zip" "$BRUTOS/3508702_CACONDE.zip"
}

tabelas_sidra() {
  local api="https://servicodados.ibge.gov.br/api/v3/agregados" local_="localidades=N6[3508702]"
  baixar "$api/9514/periodos/2022/variaveis/93?$local_&classificacao=2[6794]|287[100362,93070,93095,93096,93097,93098,49108,49109,60040,60041,6653]" "$BRUTOS/populacao_idade.json"
  baixar "$api/9923/periodos/2022/variaveis/93?$local_&classificacao=1[1,2]" "$BRUTOS/populacao_situacao.json"
  baixar "$api/6803/periodos/2022/variaveis/381?$local_&classificacao=1821[72129,72144]" "$BRUTOS/abastecimento_agua.json"
  baixar "$api/5938/periodos/-6/variaveis/37|498|513|517|6575|525?$local_" "$BRUTOS/pib.json" "${ATUALIZAR:-}"
  baixar "$api/1613/periodos/all/variaveis/2313|214|112|215?$local_&classificacao=82[2723]" "$BRUTOS/cafe.json" "${ATUALIZAR:-}"
}

temperatura() {
  local fim; fim="$(date -d '10 days ago' +%Y%m%d)"
  baixar "https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MAX,T2M_MIN,RH2M&community=AG&longitude=$LON&latitude=$LAT&start=${PRIMEIRO_ANO}0101&end=$fim&format=NETCDF" \
         "$BRUTOS/temperatura_diaria.nc" "${ATUALIZAR:-}"
}

relevo_e_cobertura() {
  # shellcheck disable=SC2086  # a janela precisa virar quatro argumentos
  [[ -s "$BRUTOS/relevo.tif" ]] || gdal_translate -q -projwin $JANELA_LOCAL -co COMPRESS=DEFLATE \
    /vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S22_00_W047_00_DEM/Copernicus_DSM_COG_10_S22_00_W047_00_DEM.tif \
    "$BRUTOS/relevo.tif"
  # shellcheck disable=SC2086
  [[ -s "$BRUTOS/cobertura.tif" ]] || gdal_translate -q -projwin $JANELA_LOCAL -co COMPRESS=DEFLATE \
    /vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S24W048_Map.tif \
    "$BRUTOS/cobertura.tif"
}

recortar_mes() { # recortar_mes <AAAA.MM>
  local mes="$1" destino="$BRUTOS/chuva/chirps-v3.0.$1.tif"
  [[ -s "$destino" ]] && return 0
  # shellcheck disable=SC2086
  if gdal_translate -q -of GTiff -projwin $JANELA_CHUVA -co COMPRESS=DEFLATE \
      "/vsicurl/https://data.chc.ucsb.edu/products/CHIRPS/v3.0/monthly/global/cogs/chirps-v3.0.$mes.cog" \
      "$destino.parcial" 2>>"$BRUTOS/chuva/erros.log"; then
    mv "$destino.parcial" "$destino"
  else
    rm -f "$destino.parcial"
  fi
}

meses_faltando() {
  local ano mes agora; agora="$(date +%Y%m)"
  for ano in $(seq "$PRIMEIRO_ANO" "$(date +%Y)"); do
    for mes in $(seq -w 1 12); do
      if [[ "$ano$mes" < "$agora" && ! -s "$BRUTOS/chuva/chirps-v3.0.$ano.$mes.tif" ]]; then
        echo "$ano.$mes"
      fi
    done
  done
}

chuva() {
  export -f recortar_mes
  export BRUTOS JANELA_CHUVA
  : > "$BRUTOS/chuva/erros.log"
  local tentativa faltando
  for tentativa in 1 2 3; do
    faltando="$(meses_faltando)"
    [[ -z "$faltando" ]] && break
    (( tentativa > 1 )) && sleep 10
    # shellcheck disable=SC2016  # quem lê o $1 é o bash de dentro
    xargs -P "$PARALELOS" -I{} bash -c 'recortar_mes "$1"' _ {} <<< "$faltando"
  done
  # O mês mais recente pode ainda não ter sido publicado. Mais de um faltando é falha.
  faltando="$(meses_faltando)"
  if (( $(grep -c . <<< "$faltando") > 1 )); then
    avisar "ERRO: faltam meses de chuva: $(tr '\n' ' ' <<< "$faltando")"
    avisar "Rode de novo para completar. Detalhes em $BRUTOS/chuva/erros.log"
    return 1
  fi
}

avisar "Tabelas do IBGE";                    tabelas_sidra
avisar "Temperatura diária (NASA POWER)";    temperatura
avisar "Relevo e cobertura do solo";         relevo_e_cobertura
avisar "Malhas e Censo 2022 (IBGE)";         malhas_e_censo
avisar "Chuva mensal desde $PRIMEIRO_ANO (CHIRPS v3)"; chuva
avisar "Pronto: $(find "$BRUTOS/chuva" -name '*.tif' | wc -l) meses de chuva em $BRUTOS"
