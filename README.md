# Painel de seca e calor de Caconde (SP)

Painel que junta dados **ambientais, sociais e econômicos** de Caconde, município de 17 mil habitantes no nordeste paulista, para acompanhar o risco de seca e de calor extremo.

> Projeto independente de estudo, feito só com dados públicos. O tema foi inspirado no Projeto Saber-Pardo (FAPESP 2025/06957-2), mas este repositório não tem vínculo com ele nem com as instituições que o conduzem.

## Situação

| Parte | Estado |
|---|---|
| Coleta e processamento (Bash, GDAL, Python) | pronto, com testes |
| Banco (PostgreSQL + PostGIS) | pronto |
| Mapas (GeoServer, WMS com dimensão de tempo) | pronto, publicado por script |
| API (Node.js + Express) | pronta, com testes |
| Tela (React + Leaflet) | em construção |

## Como os dados andam

1. `scripts/baixar-dados.sh` baixa os dados. Dos arquivos globais lê só o recorte da região, direto da internet (`/vsicurl`).
2. `etl/` (xarray, rasterio, GeoPandas) calcula os índices e grava NetCDF, GeoTIFF, GeoPackage e CSV em `dados/processados`.
3. `scripts/preparar-rasters.sh` gera o relevo sombreado e a cobertura do solo com `gdalwarp` e `gdaldem`.
4. O PostGIS guarda as tabelas, calcula o nível de cada mês e a exposição de cada setor censitário (`banco/`).
5. `scripts/publicar-geoserver.sh` publica camadas e estilos pela API REST do GeoServer.
6. `api/` entrega JSON, GeoJSON e CSV.

## Rodar

Precisa de Docker. Os dados processados já estão no repositório.

```bash
cp .env.example .env    # troque as senhas
docker compose up -d --build banco carga geoserver publicacao api
```

O GeoServer abre em `http://localhost:8086/geoserver`.

Para refazer os dados desde a origem:

```bash
docker compose run --rm carga bash /app/scripts/baixar-dados.sh
docker compose run --rm carga python -m painel_etl preparar
docker compose run --rm carga bash /app/scripts/preparar-rasters.sh
```

## Índices

- **Seca:** SPI (índice padronizado de precipitação) de 1, 3, 6 e 12 meses, com base 1991 a 2020.
- **Calor:** onda de calor = 3 dias seguidos ou mais acima do percentil 90 daquela época do ano.
- **Exposição:** posição de cada setor censitário em três medidas: crianças e idosos, domicílios sem rede de água e propriedades rurais.

Os limiares ficam na tabela `limiar`. Os de seca seguem as classes usuais do SPI. Os de calor são valores de demonstração e precisariam ser definidos com a equipe local.

## Fontes

| Dado | Fonte | Formato |
|---|---|---|
| Chuva mensal desde 1990 | CHIRPS v3.0, UC Santa Barbara | GeoTIFF |
| Temperatura diária | NASA POWER | NetCDF |
| Relevo | Copernicus DEM 30 m | GeoTIFF |
| Cobertura do solo | ESA WorldCover 2021 | GeoTIFF |
| Municípios e setores censitários | IBGE, 2022 | Shapefile |
| População, água, endereços, PIB e café | IBGE | CSV e API |

## Limites

- A temperatura vem de um ponto só, de um modelo com malha de cerca de 50 km. Não substitui estação meteorológica.
- O WorldCover não separa o café: parte dele aparece como árvore.
- O IBGE esconde valores muito pequenos por sigilo. Esses setores ficam sem dado, e não com zero.

## Licença

Código sob licença MIT. Cada fonte de dados tem a própria licença.
